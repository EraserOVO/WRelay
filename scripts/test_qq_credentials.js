const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const values = {name: {value: " Name "}, appid: {value: ""}, secret: {value: "secret"}, enabled: {checked: true}}, alerts = [];
const nodes = {qqConfigModal: {style: {}}, qqConfigBots: {innerHTML: "", querySelectorAll: () => []}, qqConfigAddBot: {addEventListener() {}}, qqConfigSave: {disabled: false}};
const ctx = vm.createContext({document: {getElementById: id => nodes[id], querySelector: selector => values[selector.match(/qq-bot-(\w+)/)[1]]},
  window: {wrelayT: x => x, wrelayMarkup: x => x}, mcIcon: () => "icon"});
vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/qq-credentials.js"), "utf8"), ctx);
let accounts, ids, saved, restarts = 0, renders = 0;
const api = ctx.createQQCredentials({getPersonalQQConnections: () => [{uin: "3", enabled: true}], setQQBotAccounts: x => { accounts = x; }, setQQBotIds: x => { ids = x; },
  jget: async () => ({ok: true, bots: [{appid: "1", name: "Old"}]}), jpost: async (_url, body) => { saved = body; return {ok: true, bot_ids: ["1"], restart_required: false}; },
  postBotLifecycle: async () => { restarts++; return {ok: true}; }, renderSettings: () => { renders++; }, refreshStatus: async () => {},
  showAlert: (...x) => alerts.push(x), showConfirmDlg() {}, escapeHtml: x => x});
(async () => { await api.openQQConfigModal(); assert.equal(accounts[0].appid, "1"); assert.match(nodes.qqConfigBots.innerHTML, /AppSecret/);
  await api.saveQQConfig(); assert.equal(alerts.at(-1)[1], "AppID 不能为空"); assert.equal(saved, undefined);
  values.appid.value = " 1 "; await api.saveQQConfig(); assert.equal(saved.bots[0].appid, "1"); assert.equal(saved.bots[0].name, "Name");
  assert.equal(restarts, 0); assert.equal(ids.join(","), "1,personal:3"); assert.equal(renders, 1); assert.equal(nodes.qqConfigModal.style.display, "none");
  console.log("PASS - QQ credentials validation and save"); })().catch(e => { console.error(e); process.exitCode = 1; });
