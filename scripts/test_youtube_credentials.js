const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const handlers = {}, modal = {style: {}, querySelector: () => ({focus() {}})}, status = {textContent: ""}, entries = {replaceChildren() { this.cleared = true; }},
  button = {disabled: false, addEventListener: (name, fn) => { handlers[name] = fn; }};
const nodes = {youtubeApiKeyModal: modal, youtubeApiKeyStatus: status, youtubeApiKeyEntries: entries, youtubeApiKeySave: button};
const ctx = vm.createContext({document: {getElementById: id => nodes[id]}, window: {wrelayT: x => x}});
vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/youtube-credentials.js"), "utf8"), ctx);
let result = {ok: true}, restarts = 0, marked = 0, payload, rendered;
const api = ctx.createYoutubeCredentials({jget: async () => ({ok: true, revision: "rev", entries: [{id: "1", key: "hidden", enabled: true}]}),
  jpost: async (_url, body) => { payload = body; return result; }, postBotLifecycle: async () => { restarts++; return {ok: false}; },
  collectCredentialRows: () => [{id: "1", key: "new"}], renderCredentialRows: (_el, rows) => { rendered = rows; },
  markYoutubeApiUnhealthy: () => { marked++; }, renderPageCredentialShortcut() {}});
(async () => { api.openYoutubeApiKeyModal(); await new Promise(resolve => setImmediate(resolve)); assert.equal(modal.style.display, "flex");
  assert.equal(rendered[0].key, "", "server keys are not placed in the draft"); result = {ok: false, msg: "conflict"};
  await handlers.click.call(button); assert.equal(status.textContent, "conflict"); assert.equal(restarts, 0); assert.equal(button.disabled, false);
  result = {ok: true}; await handlers.click.call(button); assert.equal(payload.revision, "rev"); assert.equal(payload.entries[0].key, "new");
  assert.equal(restarts, 1); assert.equal(marked, 1); assert.match(status.textContent, /重启失败/);
  api.closeYoutubeApiKeyModal(); assert.equal(modal.style.display, "none"); assert.equal(entries.cleared, true);
  console.log("PASS - YouTube credential read, save and restart failure"); })().catch(e => { console.error(e); process.exitCode = 1; });
