const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const nodes = {};
function node() { return {children: [], style: {}, appendChild(child) { this.children.push(child); }, set innerHTML(v) { this.children = []; },
  set id(value) { this._id = value; nodes[value] = this; }, get id() { return this._id; }}; }
nodes.confirmBody = node(); nodes.confirmTitle = node(); nodes.confirmModal = node();
const ctx = vm.createContext({document: {getElementById: id => nodes[id], createElement: () => node()}, window: {wrelayT: x => x}});
vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/forward-protection.js"), "utf8"), ctx);
let settings = {}, action, saves = 0, epoch = 1;
const api = ctx.createForwardProtection({getSettings: () => settings, getWorkspaceEpoch: () => epoch, setConfirmAction: fn => { action = fn; },
  setConfirmButtons: (label, visible) => { assert.equal(label, "保存"); assert.equal(visible, true); }, saveAndReload: async () => { saves++; }});
(async () => { for (const [method, prefix, field, defaults] of [
  ["btnBilibiliProtection", "bilibili", "bilibili_protection", [60, 10, 10]],
  ["btnYoutubeProtection", "youtube", "youtube_protection", [60, 10, 10]],
  ["btnXProtection", "x", "x_protection", [5, 300, 100]],
]) { assert.equal(api.canHandleProtectionButton({id: method}), true); api.handleProtectionButton({id: method}); assert.equal(nodes.confirmModal.style.display, "flex");
  assert.equal(Number(nodes[prefix + "ProtectionMinSendInterval"].value), defaults[0]);
  nodes[prefix + "ProtectionMinSendInterval"].value = "90000"; nodes[prefix + "ProtectionHourlyLimit"].value = "0";
  nodes[prefix + "ProtectionBacklogLimit"].value = "5000"; nodes[prefix + "ProtectionOverflowPolicy"].value = "oldest";
  await action(); assert.equal(settings[field].min_send_interval, 86400); assert.equal(settings[field].hourly_limit, defaults[1]);
  assert.equal(settings[field].backlog_limit, 1000); assert.equal(settings[field].overflow_policy, "oldest"); }
  assert.equal(saves, 3); assert.equal(api.canHandleProtectionButton({id: "other"}), false);
  for (const id of ["btnBilibiliProtection", "btnYoutubeProtection", "btnXProtection"]) {
    api.handleProtectionButton({id}); const before = settings; settings = {}; epoch++;
    await action(); assert.deepEqual(settings, {}); assert.equal(saves, 3); settings = before;
  }
  console.log("PASS - forwarding protection defaults and limits"); })().catch(e => { console.error(e); process.exitCode = 1; });
