const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const events = [], intervals = [], classes = new Set();
const context = vm.createContext({
  document: {body: {classList: {add: value => classes.add(value), remove: value => classes.delete(value)}}},
  window: {wrelayT: value => value, pywebview: {api: {get_desktop_preferences: async () => ({last_qq_bot: 'personal:123'})}}},
  setInterval: (fn, ms) => { intervals.push(ms); },
});
vm.runInContext(fs.readFileSync('panel/web/panel-startup.js', 'utf8'), context);
function create(isDesktopHost, failSettings = false) {
  let settings = 'unset';
  const workspace = {qqBotIds: [], qqBotAccounts: [], personalQQConnections: [], activeQQBotId: ''};
  const mark = name => () => { events.push(name); };
  const startup = context.createPanelStartup({
    isDesktopHost, updatePollIntervalMs: 21600000, qqWorkspaceState: workspace, pageCoordinator: {getActivePage: () => 'overview'},
    setActivePage: mark('page'), beginPanelLoading: mark('loading'), endPanelLoading: mark('loaded'),
    jget: async url => { events.push(url); if (url === '/api/bot/qq-config') return {ok: true, bot_ids: [42], bots: [{appid:'42', name:'Bot'}]}; if (url === '/api/personal-qq/config') return {ok:true, connections:[{uin:'123'}]}; return failSettings ? {ok:false, msg:'bad'} : {ok:true, _profile_warnings:['notice']}; },
    setSettings: value => { settings = value; }, currentQQBotId: mark('select'), renderQQBotWorkspace: mark('workspace'), renderSettings: mark('settings'), renderOverviewCounts: mark('counts'), showAlert: (title, message) => events.push([title,message]),
    refreshWatchedChainStatuses: mark('watched'), refreshYoutubeStatus: mark('youtube'), refreshSteamStatus: mark('steam'), loadAppInfo: mark('info'),
    resumeUpdateProgressIfRunning: () => { events.push('resume'); return Promise.resolve(); }, checkForUpdates: mark('updates'),
    refreshChannelNames: mark('channels'), refreshStatus: mark('status'), refreshIdentities: mark('identities'), refreshXStatus: mark('x'), refreshBilibiliStatus: mark('bilibili'), refreshMaintenance: mark('maintenance'), refreshMessageTrace: mark('trace'),
  });
  return {startup, workspace, getSettings: () => settings};
}
(async () => {
  const desktop = create(true); const first = desktop.startup.init(); await desktop.startup.init(); await first;
  assert.equal(desktop.workspace.activeQQBotId, 'personal:123'); assert.equal(desktop.workspace.qqBotIds.join(','), '42,personal:123');
  assert.equal(desktop.getSettings().ok, true); assert.equal(classes.has('panel-initializing'), false);
  assert.deepEqual(intervals, [10000,10000,21600000,3000,30000,10000,10000,10000,10000]);
  assert.equal(events.filter(value => value === '/api/settings').length, 1);
  assert(events.indexOf('loaded') < events.indexOf('watched')); assert(events.indexOf('channels') < events.indexOf('status'));
  assert(events.some(value => Array.isArray(value) && value[0] === '配置迁移提示'));
  events.length = 0; intervals.length = 0;
  const web = create(false, true); await web.startup.init();
  assert.equal(web.workspace.activeQQBotId, ''); assert.equal(web.getSettings(), null);
  assert(events.some(value => Array.isArray(value) && value[0] === '配置读取失败' && value[1] === 'bad'));
  assert(events.includes('status')); assert(!events.includes('resume')); assert(!intervals.includes(21600000));
  assert.equal(classes.has('panel-initializing'), false);
  console.log('PASS - panel startup and polling coordination');
})().catch(error => { console.error(error); process.exitCode = 1; });
