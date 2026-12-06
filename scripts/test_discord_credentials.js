const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const nodes = {discordConfigModal: {style: {}}, discordConfigEntries: {replaceChildren() { this.cleared = true; }}, discordConfigSave: {disabled: false}};
const ctx = vm.createContext({document: {getElementById: id => nodes[id]}, window: {wrelayT: x => x}});
vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/discord-credentials.js"), "utf8"), ctx);
let result = {ok: false, msg: "conflict"}, restart = false, alerts = [], payload, rendered, refreshes = 0, marks = 0;
const api = ctx.createDiscordCredentials({jget: async () => ({ok: true, revision: "rev", entries: [{id: "1", token: "hidden"}]}),
  jpost: async (_url, value) => { payload = value; return result; }, postBotLifecycle: async () => ({ok: restart}),
  collectCredentialRows: () => [{id: "1", token: ""}], renderCredentialRows: (_node, rows) => { rendered = rows; },
  showAlert: (...args) => alerts.push(args), refreshStatus: async () => { refreshes++; }, markDiscordDisconnected: () => { marks++; }});
(async () => { await api.openDiscordConfigModal(); assert.equal(nodes.discordConfigModal.style.display, "flex"); assert.equal(rendered[0].token, "");
  await api.saveDiscordConfig(); assert.equal(payload.revision, "rev"); assert.equal(payload.entries[0].token, ""); assert.equal(alerts.at(-1)[1], "conflict"); assert.equal(marks, 0);
  result = {ok: true}; await api.saveDiscordConfig(); assert.equal(marks, 1); assert.match(alerts.at(-1)[1], /重启失败/); assert.equal(refreshes, 1);
  restart = true; await api.saveDiscordConfig(); assert.equal(nodes.discordConfigModal.style.display, "none"); assert.equal(nodes.discordConfigEntries.cleared, true); assert.equal(refreshes, 2);
  console.log("PASS - Discord credentials, conflict and restart"); })().catch(e => { console.error(e); process.exitCode = 1; });
