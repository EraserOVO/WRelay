const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
function element() { return {children: [], style: {}, appendChild(x) { this.children.push(x); }, append(...xs) { this.children.push(...xs); }, replaceChildren() { this.children = []; }, focus() {}}; }
const elements = Object.fromEntries(['confirmBody', 'confirmTitle', 'confirmModal'].map(id => [id, element()]));
const ctx = {document: {getElementById: id => elements[id], createElement: element}, window: {wrelayT: x => x}, URL};
const create = vm.runInNewContext(fs.readFileSync('panel/web/source-content-editor.js', 'utf8') + '\ncreateSourceContentEditor', ctx);
(async () => {
  let epoch = 1, action, alerts = 0, saves = 0;
  const settings = {discord_channels: [{id: '123456789012345', name: 'old'}], forwarding_groups: [{channels: ['123456789012345']}],
    x_rss_sources: [{source: 'alice'}, {source: 'bob'}], x_forwarding_groups: [{sources: ['alice']}],
    bilibili_sources: [{id: 'up:12', kind: 'up', value: '12'}], bilibili_forwarding_groups: [{sources: ['up:12']}],
    youtube_sources: [{value: '@old'}], youtube_forwarding_groups: [{sources: ['yt:@old']}]};
  const service = create({getSettings: () => settings, getWorkspaceEpoch: () => epoch, xSourceKey: x => x.replace(/^@/, '').toLowerCase(), bilibiliSourceId: (kind, x) => kind + ':' + x, youtubeSourceId: x => 'yt:' + x, normalizeYoutubeChannelValue: x => x.startsWith('@') ? x : '', setConfirmButtons() {}, setConfirmAction: cb => { action = cb; }, showAlert: () => { alerts++; }, saveAndReload: async () => { saves++; }});
  function open(scope, id) { service.openSourceContentEditor(scope, id); const form = elements.confirmBody.children[0]; return form.children.map(label => label.children[1]); }
  let [name, address] = open('channel', '123456789012345'); name.value = ' new '; address.value = 'https://discord.com/channels/111/987654321098765'; await action();
  assert.strictEqual(settings.discord_channels[0].id, '987654321098765'); assert.strictEqual(settings.forwarding_groups[0].channels[0], '987654321098765'); assert.strictEqual(settings.discord_channels[0].name, 'new');
  [, address] = open('xsource', 'alice'); address.value = '@BOB'; await action(); assert.strictEqual(alerts, 1); assert.strictEqual(saves, 1);
  address.value = '@carol'; await action(); assert.strictEqual(settings.x_forwarding_groups[0].sources[0], 'carol');
  [, address] = open('bsource', 'up:12'); address.value = 'bad'; await action(); assert.strictEqual(alerts, 2); address.value = '34'; await action(); assert.strictEqual(settings.bilibili_forwarding_groups[0].sources[0], 'up:34');
  [, address] = open('youtubeSource', 'yt:@old'); address.value = '@new'; await action(); assert.strictEqual(settings.youtube_forwarding_groups[0].sources[0], 'yt:@new');
  [, address] = open('youtubeSource', 'yt:@new'); address.value = '@later'; epoch++; await action(); assert.strictEqual(settings.youtube_sources[0].value, '@new');
  open('xsource', 'carol'); settings.x_rss_sources = []; await action(); assert.strictEqual(alerts, 3); assert.strictEqual(saves, 4);
})().catch(error => { console.error(error); process.exitCode = 1; });
