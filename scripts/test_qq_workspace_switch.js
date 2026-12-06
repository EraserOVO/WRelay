const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
let handler;
const select = {addEventListener: (name, fn) => { handler = fn; }};
const body = {classList: {add() {}, remove() {}}};
const nodes = {qqBotWorkspace: select, badge: {}, xrssSummary: {classList: {remove() {}}, dataset: {}}};
const context = vm.createContext({document: {body, getElementById: id => nodes[id] || null}, window: {wrelayT: text => text}, localStorage: {setItem() {}}, Promise});
for (const file of ['qq-workspace-presentation.js', 'qq-workspace-switch.js']) vm.runInContext(fs.readFileSync('panel/web/' + file, 'utf8'), context);
(async () => {
  let settings = {_profile_bot: 'a'}, active = 'a', epoch = 0, fail = false, alerts = 0, renders = 0, refreshes = 0, namesCleared = 0, namesRefreshed = 0, desktopCalls = [], draftEvents = [];
  context.window.pywebview = {api: {set_last_qq_bot: async id => { desktopCalls.push(id); return {ok: false, msg: 'persist failed'}; }}};
  const noop = () => {};
  const presentation = context.createQQWorkspacePresentation({setSelectedBotStatusState: noop, renderStatusSheenToggle: noop, isStatusSheenEnabled: () => true,
    beginPanelLoading: noop, endPanelLoading: noop, clearLatestStatus: noop, clearLatestChainStatuses: noop, clearChannelNames: () => namesCleared++, renderMessageTrace: noop,
    setStatusCardAmbient: noop, setOverviewRouteStatus: noop, renderSettings: () => renders++, renderOverviewCounts: noop, renderQQBotWorkspace: noop,
    refreshStatus: async () => refreshes++, refreshXStatus: noop, refreshBilibiliStatus: noop, refreshYoutubeStatus: noop, refreshSteamStatus: noop, refreshMessageTrace: noop, refreshChannelNames: () => namesRefreshed++,
    pauseSteamDraft: () => draftEvents.push('pause'), resumeSteamDraft: () => draftEvents.push('resume')});
  const controller = context.createQQWorkspaceSwitch({getSettings: () => settings, setSettings: x => { settings = x; }, getActiveQQBotId: () => active,
    setActiveQQBotId: x => { active = x; }, getWorkspaceEpoch: () => epoch, incrementWorkspaceEpoch: () => epoch++,
    getChannelNameState: () => ({names: {}, guildIds: {}}), setChannelNameState: noop, jget: async () => fail ? {ok: false, msg: 'bad'} : {_profile_bot: active},
    resetFgRename: noop, QQ_BOT_WORKSPACE_KEY: 'key', IS_DESKTOP_HOST: true, showAlert: () => alerts++, renderSettings: () => renders++, presentation});
  presentation.bind(controller.switchWorkspace);
  await handler({target: {value: 'b'}});
  assert.strictEqual(active, 'b'); assert.strictEqual(settings._profile_bot, 'b'); assert.strictEqual(epoch, 1);
  assert.deepStrictEqual(draftEvents, ['pause', 'resume']);
  assert.strictEqual(renders, 1); assert.strictEqual(namesCleared, 1); assert.strictEqual(namesRefreshed, 1);
  assert.strictEqual(nodes.badge.textContent, '等待状态'); assert.strictEqual(nodes.xrssSummary.dataset.state, 'neutral');
  fail = true; await handler({target: {value: 'c'}});
  assert.strictEqual(active, 'b'); assert.strictEqual(settings._profile_bot, 'b'); assert.strictEqual(epoch, 3);
  assert.deepStrictEqual(draftEvents, ['pause', 'resume', 'pause', 'resume']);
  assert.strictEqual(alerts, 1); assert.strictEqual(refreshes, 2); assert.strictEqual(namesCleared, 1);
  await new Promise(resolve => setImmediate(resolve)); assert.deepStrictEqual(desktopCalls, ['b']); assert.strictEqual(alerts, 1);
  fail = false; await handler({target: {value: 'd'}}); await new Promise(resolve => setImmediate(resolve));
  assert.deepStrictEqual(desktopCalls, ['b', 'd']); assert.strictEqual(alerts, 2); assert.strictEqual(active, 'd');
  for (const oldFails of [false, true]) {
    let current = 'a', revision = 0, config = {_profile_bot: 'a'}, finished = 0, refreshed = 0, errors = 0;
    const requests = [];
    const view = {pause: noop, prepare: noop, begin: noop, clearPreviousStatus: noop, showLoadedWorkspace: noop,
      finish: () => finished++, refresh: () => refreshed++};
    const concurrent = context.createQQWorkspaceSwitch({getSettings: () => config, setSettings: x => {config = x;},
      getActiveQQBotId: () => current, setActiveQQBotId: x => {current = x;}, getWorkspaceEpoch: () => revision,
      incrementWorkspaceEpoch: () => revision++, getChannelNameState: () => ({}), setChannelNameState: noop,
      jget: () => new Promise((resolve, reject) => requests.push({resolve, reject})), resetFgRename: noop,
      QQ_BOT_WORKSPACE_KEY: 'key', IS_DESKTOP_HOST: false, showAlert: () => errors++, renderSettings: noop, presentation: view});
    const first = concurrent.switchWorkspace('b');
    const second = concurrent.switchWorkspace('c');
    if (oldFails) requests[0].reject(Error('old failure')); else requests[0].resolve({_profile_bot: 'b'});
    await first;
    assert.strictEqual(current, 'c'); assert.strictEqual(config._profile_bot, 'a');
    assert.strictEqual(finished, 0); assert.strictEqual(refreshed, 0); assert.strictEqual(errors, 0);
    requests[1].resolve({_profile_bot: 'c'}); await second;
    assert.strictEqual(current, 'c'); assert.strictEqual(config._profile_bot, 'c');
    assert.strictEqual(finished, 1); assert.strictEqual(refreshed, 1); assert.strictEqual(errors, 0);
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
