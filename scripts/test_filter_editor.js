const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
function node() {
  return {children: [], events: {}, value: '', appendChild(item) { this.children.push(item); },
    append(...items) { this.children.push(...items); }, setAttribute() {},
    addEventListener(type, cb) { this.events[type] = cb; }, focus() { this.focused = true; },
    select() { this.selected = true; }, closest() { return null; }, set innerHTML(value) { this.children = []; }, get innerHTML() { return ''; }};
}
const els = {};
for (const id of ['filterUsernameList', 'filterKeywordList', 'filterUsernameInput', 'filterKeywordInput', 'filterTypeList', 'filterXPostTypeList', 'filterBilibiliPostTypeList', 'filterUsernameAdd', 'filterKeywordAdd', 'filterTranslationEnabled', 'filterTranslationAppendOriginal', 'filterTranslationShowDatetime', 'filterSave']) els[id] = node();
const context = {document: {getElementById: id => els[id], createElement: node, createTextNode: text => ({text})}, window: {wrelayT: text => text}};
const create = vm.runInNewContext(fs.readFileSync('panel/web/filter-editor.js', 'utf8') + '\ncreateFilterEditor', context);

let confirm;
const editor = create({ filterSupportedTypes: () => ['文本', '图片'], FILTER_X_POST_TYPES: ['原创', '转发'], FILTER_BILIBILI_POST_TYPES: ['视频', '动态'], SVG_ORIGINAL_OFF: 'x', showConfirmDlg: (a, b, cb) => { confirm = cb; }});
editor.setDraft({usernames: [], keywords: [], messageTypes: ['文本'], xPostTypes: ['原创'], bilibiliPostTypes: ['视频'], bilibiliSourceKind: 'up'});
let state = editor.getState();
els.filterUsernameInput.value = ' Alice '; editor.addFilterItem('usernames');
assert.deepStrictEqual(state.filterUsernames, ['Alice']);
els.filterUsernameInput.value = 'alice'; editor.addFilterItem('usernames');
assert.strictEqual(state.filterUsernames.length, 1); assert.strictEqual(els.filterUsernameInput.selected, true);
els.filterUsernameList.children[0].children[1].events.click(); confirm(); assert.strictEqual(state.filterUsernames.length, 0);
editor.renderFilterTypes(); let checkbox = els.filterTypeList.children[1].children[0]; checkbox.checked = true; checkbox.events.change(); assert.deepStrictEqual(state.filterMessageTypes, ['文本', '图片']);
editor.renderFilterXPostTypes(); checkbox = els.filterXPostTypeList.children[0].children[0]; checkbox.checked = false; checkbox.events.change(); assert.strictEqual(checkbox.checked, true); assert.deepStrictEqual(state.filterXPostTypes, ['原创']);
state.filterBilibiliSourceKind = 'other'; editor.renderFilterBilibiliPostTypes(); assert.strictEqual(els.filterBilibiliPostTypeList.children[1].children[0].disabled, true);
editor.setDraft({usernames: [], keywords: ['new'], messageTypes: [], xPostTypes: [], bilibiliPostTypes: [], bilibiliSourceKind: 'up'}); state = editor.getState(); editor.renderFilterList('keywords'); assert.strictEqual(els.filterKeywordList.children[0].children[0].textContent, 'new');

let saves = 0, prevented = 0; editor.initFilterControls(() => saves++);
els.filterKeywordInput.value = 'keyword'; els.filterKeywordAdd.events.click(); assert(state.filterKeywords.includes('keyword'));
els.filterUsernameInput.value = 'Bob'; els.filterUsernameInput.events.keydown({key:'Enter', preventDefault:()=>prevented++}); assert(state.filterUsernames.includes('Bob')); assert.strictEqual(prevented, 1);
els.filterKeywordInput.value = 'ignored'; els.filterKeywordInput.events.keydown({key:'Escape', preventDefault:()=>prevented++}); assert(!state.filterKeywords.includes('ignored'));
els.filterTranslationEnabled.checked = false; els.filterTranslationEnabled.events.change(); assert.strictEqual(els.filterTranslationAppendOriginal.disabled,true);
els.filterTranslationEnabled.checked = true; els.filterTranslationEnabled.events.change(); assert.strictEqual(els.filterTranslationShowDatetime.disabled,false);
els.filterSave.events.click(); assert.strictEqual(saves,1);
