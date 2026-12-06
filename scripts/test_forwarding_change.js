const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const context = vm.createContext({});
for (const file of ['source-addresses.js', 'forward-groups.js', 'forwarding-change.js']) vm.runInContext(fs.readFileSync('panel/web/' + file, 'utf8'), context);
(async () => {
  const fg = {sources: ['x'], groups: ['g'], disabled_groups: []};
  const configs = {field: 'groups', activeId: 'one', storageKey: 'fg'};
  fg.id = 'one';
  const settings = {groups: [fg], x_rss_sources: [{source: 'x', enabled: false}, {source: 'other', enabled: false}],
    bilibili_sources: [{id: 'up:1', enabled: false}], youtube_sources: [], discord_channels: [{id: 'c', enabled: false}],
    qq_user_openids: [{enabled: false}], qq_group_openids: [{openid: 'g'}]};
  let saves = 0, scheduledSaves = 0;
  const groups = context.createForwardGroups({getSettings: () => settings, getWorkspaceEpoch: () => 1, renderSettings() {}, showConfirmDlg() {}, saveAndReload: async () => {}});
  const service = context.createForwardingChange({getSettings: () => settings, FG_X: configs, FG_BILIBILI: configs, FG_YOUTUBE: configs, FG_QQ: configs, FG_DISCORD: configs, FG_CTX: {x: configs},
    setSourceMembersEnabled: groups.setSourceMembersEnabled, xSourceKey: context.xSourceKey, bilibiliSourceId: context.bilibiliSourceId, youtubeSourceId: context.youtubeSourceId,
    updateSourcePollingSetting: context.updateSourcePollingSetting, getActiveFg: groups.getActiveFg,
    memberIdSet: values => Object.fromEntries((values || []).map(id => [String(id), true])), setFgTargetEnabled: groups.setFgTargetEnabled,
    activeScheduledMessageGroup: () => fg, groupInActiveQQBotWorkspace: () => true, scheduledMessageGroupTargetSelection: () => ({ids: ['g']}),
    setScheduledTargetEnabled: (group, id, enabled) => { group.scheduled = [id, enabled]; }, saveAndReload: async () => saves++, saveScheduledMessageGroups: async () => scheduledSaves++});
  const event = (id, checked, kind, extra = {}) => ({id, checked, dataset: {kind, ...extra}, value: ''});
  assert.strictEqual(service.canHandleForwardingChange(event('unknown', true)), false);
  await service.handleForwardingChange(event('xSourceAllEnabled', true));
  assert.strictEqual(settings.x_rss_sources[0].enabled, true); assert.strictEqual(settings.x_rss_sources[1].enabled, false);
  await service.handleForwardingChange(event('', true, 'biliSource', {i: '0'})); assert.strictEqual(settings.bilibili_sources[0].enabled, true);
  await service.handleForwardingChange(event('xGroupAllEnabled', false)); assert.deepStrictEqual(Array.from(fg.disabled_groups), ['g']);
  await service.handleForwardingChange(event('', true, 'forwardGroupTarget', {fg: 'x', openid: 'g'})); assert.strictEqual(fg.disabled_groups.length, 0);
  const interval = event('youtubePollInterval'); interval.value = '2'; await service.handleForwardingChange(interval); assert.strictEqual(settings.youtube_poll_interval, 30);
  const limit = event('bilibiliHourlyLimit'); limit.value = '99999'; await service.handleForwardingChange(limit); assert.strictEqual(settings.bilibili_protection.hourly_limit, 10000);
  await service.handleForwardingChange(event('scheduledGroupTargetsAllEnabled', true)); assert.deepStrictEqual(fg.scheduled, ['g', true]);
  assert.strictEqual(saves, 6); assert.strictEqual(scheduledSaves, 1);
})().catch(error => { console.error(error); process.exitCode = 1; });
