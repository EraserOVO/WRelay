const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const select = {}, writes = [], ctx = vm.createContext({document: {getElementById: () => select}, localStorage: {setItem: (...x) => writes.push(x)}, window: {wrelayMarkup: x => x}});
vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/qq-workspace-view.js"), "utf8"), ctx);
ctx.localStorage.getItem = () => "restored";
const storedState = ctx.createQQWorkspaceState("key"), independentState = ctx.createQQWorkspaceState("key");
assert.equal(storedState.activeQQBotId, "restored"); assert.equal(storedState.workspaceEpoch, 0);
storedState.qqBotIds.push("a"); assert.equal(independentState.qqBotIds.length, 0);
ctx.localStorage.getItem = () => { throw Error("unavailable"); }; assert.equal(ctx.createQQWorkspaceState("key").activeQQBotId, "");
const state = {qqBotIds: ["a", "personal:3"], activeQQBotId: "invalid", qqBotAccounts: [{appid: "a", name: "<name>"}], personalQQConnections: [{uin: "3", enabled: false}],
  qqBotStatusKnown: true, qqAggregateStatusKnown: true, qqAggregateConnected: true, connectedQQBotIds: ["a"]};
const view = ctx.createQQWorkspaceView({getState: () => state, setActiveQQBotId: x => { state.activeQQBotId = x; }, QQ_BOT_WORKSPACE_KEY: "key", escapeHtml: x => String(x).replace(/</g, "&lt;")});
assert.equal(view.currentQQBotId(), "a"); assert.equal(writes[0][1], "a"); assert.equal(view.groupInActiveQQBotWorkspace({openid: "1"}), true);
view.renderQQBotWorkspace(); assert.match(select.innerHTML, /&lt;name>/); assert.match(select.innerHTML, /已连接/); assert.match(select.innerHTML, /已停用/); assert.equal(select.disabled, false);
state.activeQQBotId = "personal:3"; assert.equal(view.groupInActiveQQBotWorkspace({openid: "1"}), false); assert.equal(view.groupInActiveQQBotWorkspace({openid: "1", bot_id: "personal:3"}), true);
state.qqBotIds = []; view.renderQQBotWorkspace(); assert.equal(select.disabled, true);
let ids = ['a', 'personal:old'], connections = [], active = 'a', epoch = 0, settings = {version: 1};
const shared = ctx.createQQWorkspaceShared({getSettings: () => settings, setSettings: value => {settings = value;}, getBotIds: () => ids, setBotIds: value => { ids = value; }, getPersonalConnections: () => connections,
  setPersonalConnections: value => { connections = value; }, getActiveBotId: () => active, setActiveBotId: value => { active = value; }, getEpoch: () => epoch, incrementEpoch: () => epoch++, storageKey: 'key'});
shared.setSettings({version: 2}); assert.equal(shared.getSettings().version, 2); shared.updatePersonalConnections([{uin:'3',enabled:true}]); assert.deepEqual(Array.from(ids), ['a','personal:3']); assert.equal(shared.getPersonalConnections()[0].uin,'3');
const snapshot = shared.snapshot(); assert(shared.isCurrent(snapshot)); shared.activateForGuide('a'); assert.equal(epoch,0); shared.activateForGuide('b'); assert.equal(active,'b'); assert.equal(epoch,1); assert.equal(shared.isCurrent(snapshot),false);
shared.persistActiveBot(); assert.equal(writes.at(-1)[1],'b'); shared.setBotIds(['b']); assert.deepEqual(ids,['b']);
console.log("PASS - QQ workspace selection and legacy ownership");
