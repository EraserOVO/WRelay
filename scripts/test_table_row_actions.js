const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const context = {window: {wrelayT: text => text}};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../panel/web/table-row-actions.js'), 'utf8'), context);
let settings = {qq_group_openids: [{openid: 'g'}], qq_user_openids: [{openid: 'u', name: 'User'}]};
let epoch = 1, confirmation, saves = 0;
const calls = [];
const actions = context.createTableRowActions({
  getSettings: () => settings, getWorkspaceEpoch: () => epoch,
  openSourceFilterModal: (...args) => calls.push(['filter', ...args]),
  openSourceContentEditor: (...args) => calls.push(['edit', ...args]),
  openUnifiedRelayFilterModal: (...args) => calls.push(['relay', ...args]),
  editGroupDetails: group => calls.push(['group', group.openid]),
  editUserDetails: user => calls.push(['user', user.openid]),
  identityName: () => '', showConfirmDlg: (...args) => { confirmation = args; },
  saveAndReload: async () => { saves++; },
});
const button = (kind, id = 'u', dataId = id) => ({dataset: {kind, id: dataId}, closest: () => ({dataset: {id}})});
(async () => {
  for (const [kind, action, scope] of [
    ['biliSourceFilterEdit', 'filter', 'bsource'], ['biliSourceEdit', 'edit', 'bsource'],
    ['youtubeSourceFilterEdit', 'filter', 'youtubeSource'], ['youtubeSourceEdit', 'edit', 'youtubeSource'],
    ['chanFilter', 'filter', 'channel'], ['chanEdit', 'edit', 'channel'],
    ['xSourceFilter', 'filter', 'xsource'], ['xSourceEdit', 'edit', 'xsource'],
  ]) {
    assert.equal(actions.canHandleTableRowAction(button(kind)), true);
    actions.handleTableRowAction(button(kind, 'source'));
    assert.deepEqual(calls.pop(), [action, scope, 'source']);
  }
  assert.equal(actions.canHandleTableRowAction(button('unrelated')), false);
  actions.handleTableRowAction(button('groupEdit', 'row', 'g'));
  actions.handleTableRowAction(button('manualRelayFilter'));
  actions.handleTableRowAction(button('userEdit'));
  assert.deepEqual(calls, [['group', 'g'], ['relay', 'u'], ['user', 'u']]);
  actions.handleTableRowAction(button('userDel'));
  assert.match(confirmation[1], /User/);
  epoch++;
  await confirmation[2]();
  assert.equal(settings.qq_user_openids.length, 1);
  assert.equal(saves, 0);
  actions.handleTableRowAction(button('xUserDel'));
  settings = {qq_user_openids: [{openid: 'other'}, {openid: 'u'}]};
  await confirmation[2]();
  assert.deepEqual(settings.qq_user_openids.map(item => item.openid), ['other']);
  assert.equal(saves, 1);
  confirmation = null;
  actions.handleTableRowAction(button('userDel', 'missing'));
  assert.equal(confirmation, null);
  console.log('table row actions: ok');
})().catch(error => { console.error(error); process.exitCode = 1; });
