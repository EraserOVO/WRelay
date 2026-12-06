const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
function node() { return {children: [], innerHTML: "", setAttribute(k, v) { this[k] = v; }, appendChild(x) { this.children.push(x); }}; }
const nodes = Object.fromEntries(["xSourceBody", "xXGroupBody", "xUserBody", "xRsshubBase", "xPollInterval"].map(id => [id, node()]));
const document = {getElementById: id => nodes[id] || null, createElement: () => node(), activeElement: nodes.xRsshubBase};
const c = vm.createContext({document, window: {wrelayMarkup: x => x}}); vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/x-page.js"), "utf8"), c);
const settings = {x_rss_sources: [{source: "alice", name: "<Alice>", enabled: true}], qq_group_openids: [{openid: "1", owner: true}, {openid: "2", owner: false}],
  qq_user_openids: [], x_rsshub_base: "new", x_rss_poll_interval: 42};
const group = {sources: ["alice"], groups: ["1", "2"]}; nodes.xRsshubBase.value = "editing";
const view = c.createXPage({getSettings: () => settings, renderFgTabs() {}, getActiveFg: () => group, FG_X: {},
  orderedForwardingGroupItems: (ids, items, id, include) => ids.map(x => items.find(item => id(item) === x)).filter(x => x && (!include || include(x))),
  xSourceKey: x => x, xSourceProfileUrl: x => "https://x.com/" + x, xSourceFilterActive: () => false, syncHeaderAll() {},
  groupInActiveQQBotWorkspace: x => x.owner, identityName: () => "", fgTargetEnabled: () => true, renderIdCell: x => x,
  escapeHtml: x => String(x).replace(/</g, "&lt;"), SVG_GRIP: "", SVG_FUNNEL: "", SVG_PEN: "", SVG_TRASH: ""});
view.renderXPage(); assert.equal(nodes.xSourceBody.children.length, 1); assert.match(nodes.xSourceBody.children[0].innerHTML, /&lt;Alice>/);
assert.equal(nodes.xXGroupBody.children.length, 1); assert.equal(nodes.xXGroupBody.children[0]["data-id"], "1");
assert.equal(nodes.xRsshubBase.value, "editing"); assert.equal(nodes.xPollInterval.value, 42);
console.log("PASS - X page sources, workspace groups and focused input");
