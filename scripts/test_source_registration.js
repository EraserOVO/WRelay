const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
function node(tag = "div") { return {tag, children: [], style: {}, value: tag === "select" ? "up" : "", handlers: {},
  appendChild(x) { this.children.push(x); }, addEventListener(k, fn) { this.handlers[k] = fn; }, focus() {}, set innerHTML(x) { this.children = []; }}; }
const names = ["confirmTitle", "confirmBody", "confirmModal", "bilibiliSourceModalBody", "bilibiliSourceModalTitle", "bilibiliSourceSave", "bilibiliSourceModal", "youtubeSourceModalBody", "youtubeSourceModalTitle", "youtubeSourceModalContext", "youtubeSourceSave", "youtubeSourceModal"];
const nodes = Object.fromEntries(names.map(n => [n, node()])), ctx = vm.createContext({URL, document: {getElementById: id => nodes[id], createElement: tag => node(tag)}, window: {wrelayT: x => x, wrelayMarkup: x => x}});
for (const file of ["source-addresses.js", "source-registration.js"]) vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web", file), "utf8"), ctx);
let settings = {x_rss_sources: [{source: "alice"}]}, action, alerts = [], saves = 0, review = [], epoch = 1;
const api = ctx.createSourceRegistration({getSettings: () => settings, getWorkspaceEpoch: () => epoch, setConfirmAction: fn => { action = fn; }, setConfirmButtons() {}, showAlert: (...args) => alerts.push(args), saveAndReload: async () => { saves++; },
  xSourceKey: ctx.xSourceKey, bilibiliSourceId: ctx.bilibiliSourceId, normalizeYoutubeChannelValue: ctx.normalizeYoutubeChannelValue, youtubeSourceId: ctx.youtubeSourceId, openRegistrationReview: async kind => review.push(kind)});
(async () => { api.openXSourceRegister(); const x = nodes.confirmBody.children[0].children[1]; x.value = "@ALICE"; await action(); assert.match(alerts.at(-1)[1], /已在源列表/); assert.equal(saves, 0);
  x.value = "@bob"; epoch++; await action(); assert.equal(settings.x_rss_sources.length, 1); epoch--; await action(); assert.equal(settings.x_rss_sources[1].source, "bob");
  api.openBilibiliSourceRegister(); const bili = nodes.bilibiliSourceModalBody.children[0].children[1].children[1]; bili.value = "bad"; await nodes.bilibiliSourceSave.onclick(); assert.match(alerts.at(-1)[1], /数字 UID/);
  bili.value = "123"; await nodes.bilibiliSourceSave.onclick(); assert.equal(settings.bilibili_sources[0].id, "up:123");
  api.openYoutubeSourceRegister(); const yt = nodes.youtubeSourceModalBody.children[0].children[0].children[1]; yt.value = "@example"; await nodes.youtubeSourceSave.onclick();
  assert.equal(settings.youtube_sources[0].id, "channel:@example"); assert.equal(saves, 3);
  assert.equal(api.canHandleRegistrationButton("btnSyncQQGroups"), true); assert.equal(api.canHandleRegistrationButton("unrelated"), false);
  await api.handleRegistrationButton({id:"btnSyncQQGroups"}); await api.handleRegistrationButton({id:"btnSyncXUsers"}); assert.deepEqual(review, ["groups", "users"]); console.log("PASS - source registration validation and defaults");
})().catch(e => { console.error(e); process.exitCode = 1; });
