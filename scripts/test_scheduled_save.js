const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
let owner = "a", epoch = 1, settings = {_profile_bot: "a", _revision: "rev", scheduled_message: {}}, groups = [{id: "g", messages: [{id: "m", image_name: "stray"}]}], result = {ok: true, _revision: "next"}, sent, alerts = [], resolve;
const ctx = vm.createContext({window: {wrelayT: x => x}, fetch: async (_url, options) => { sent = JSON.parse(options.body); return {json: async () => result}; }});
vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/scheduled-save.js"), "utf8"), ctx);
let auth = async () => {};
const api = ctx.createScheduledSave({getSettings: () => settings, setSettings: x => { settings = x; }, getGroups: () => groups, getActiveGroupId: () => "g", updateGroups: x => { groups = x; },
  currentQQBotId: () => owner, getActiveQQBotId: () => owner, getWorkspaceEpoch: () => epoch, ensurePanelToken: () => auth(), getPanelToken: () => "token", withActiveQQBot: x => x,
  jget: async () => ({_profile_bot: "a", scheduled_message: {message_groups: [{id: "g", messages: []}]}}), preserveScheduledMessageAttachments: x => x,
  normalizeScheduledMessageGroups: x => x.message_groups, renderScheduledMessageWorkspace() {}, showAlert: (...x) => alerts.push(x)});
(async () => { assert.equal(await api.saveScheduledMessageGroups(), true); assert.equal(sent._revision, "rev"); assert.equal(sent.message_groups[0].messages[0].image_name, ""); assert.equal(settings._revision, "next");
  result = {ok: false, conflict: true}; assert.equal(await api.saveScheduledMessageGroups(), false); assert.equal(alerts.at(-1)[0], "配置已刷新");
  auth = () => new Promise(done => { resolve = done; }); const pending = api.saveScheduledMessageGroups(); owner = "b"; epoch++; resolve(); assert.equal(await pending, false);
  console.log("PASS - scheduled save revision, conflict and workspace guard"); })().catch(e => { console.error(e); process.exitCode = 1; });
