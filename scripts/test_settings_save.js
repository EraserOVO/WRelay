const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const ctx = vm.createContext({window: {wrelayT: x => x}}); vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/settings-save.js"), "utf8"), ctx);
const calls = [], mark = name => (...args) => calls.push([name, ...args]);
let renderConfig = {failure_notification: {enabled: true}, scheduled_message: {id: 'scheduled'}};
const renderer = ctx.createSettingsRenderer({getSettings: () => renderConfig, renderSteamPage: mark('steam'), renderAIControls: mark('ai'), renderQQBotWorkspace: mark('workspace'), renderDiscordTables: mark('discord'), renderFailureNotificationToggle: mark('failure'), renderImageCardSettings: mark('image'), renderStatusSheenToggle: mark('sheen'), isStatusSheenEnabled: () => false, renderScheduledMessage: mark('scheduled'), renderUnifiedRelayFilter: mark('filter'), renderXPage: mark('x'), renderBilibiliPage: mark('bilibili'), renderYoutubePage: mark('youtube'), renderQQPage: mark('qq')});
renderer.renderSettings(); assert.deepEqual(calls, [['steam'],['ai'],['workspace'],['discord'],['failure',true],['image'],['sheen',false],['scheduled',renderConfig.scheduled_message],['filter'],['x'],['bilibili'],['youtube'],['qq']]);
calls.length = 0; renderConfig = {}; renderer.renderSettings(); assert.deepEqual(calls[4], ['failure',false]); assert.deepEqual(calls[7], ['scheduled',undefined]);
let settings = {_profile_bot: "a", image_card_enabled: true}, epoch = 1, post, get = async () => ({_profile_bot: "a", loaded: true}), alerts = [], renders = 0;
const api = ctx.createSettingsSave({getSettings: () => settings, setSettings: x => { settings = x; }, getWorkspaceEpoch: () => epoch, currentQQBotId: () => "a",
  jget: (...args) => get(...args), jpost: (...x) => post(...x), renderSettings: () => { renders++; },
  renderImageCardSettings() {}, renderScheduledMessageWorkspace() {}, refreshChannelNames: async () => {}, refreshStatus: async () => {}, showAlert: (...x) => alerts.push(x)});
(async () => { post = async () => ({ok: false, msg: "error"}); assert.equal(await api.saveAndReloadWithImageCard({image_card_enabled: false}), false);
  assert.equal(settings.image_card_enabled, true); assert.equal(alerts.at(-1)[1], "error");
  post = async () => ({ok: false, conflict: true, settings: {_profile_bot: "a", remote: true}}); assert.equal(await api.saveAndReload(), false);
  assert.equal(settings.remote, true); assert.equal(renders, 1);
  let resolve; post = () => new Promise(done => { resolve = done; }); const pending = api.saveAndReload(); epoch++; resolve({ok: true});
  assert.equal(await pending, false); assert.equal(settings.remote, true);
  post = async () => ({ok: true}); assert.equal(await api.saveAndReload(), true); assert.equal(settings.loaded, true);
  let resolveLoad; get = () => new Promise(done => { resolveLoad = done; });
  const pendingImage = api.saveAndReloadWithImageCard({image_card_enabled: false});
  await new Promise(done => setImmediate(done));
  assert.equal(typeof resolveLoad, "function");
  epoch++; const current = {_profile_bot: "b", current: true}; settings = current;
  resolveLoad({_profile_bot: "a", stale: true});
  assert.equal(await pendingImage, false); assert.equal(settings, current);
  console.log("PASS - settings save conflict, rollback and workspace guard"); })().catch(e => { console.error(e); process.exitCode = 1; });
