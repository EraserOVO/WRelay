const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const body = {children: [], innerHTML: "", appendChild(x) { this.children.push(x); }};
const ctx = vm.createContext({document: {getElementById: () => body, createElement: () => ({setAttribute(k, v) { this[k] = v; }})}, window: {wrelayMarkup: x => x}});
vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/qq-page.js"), "utf8"), ctx);
const group = {groups: ["1", "2"]}, settings = {qq_group_openids: [{openid: "1", owner: true, name: "<Group>"}, {openid: "2", owner: false}, {openid: "3", owner: true}]};
const view = ctx.createQQPage({getSettings: () => settings, renderFgTabs() {}, getActiveFg: () => group, FG_QQ: {},
  groupInActiveQQBotWorkspace: x => x.owner, identityName: () => "", fgTargetEnabled: () => true, renderIdCell: x => x,
  syncHeaderAll() {}, escapeHtml: x => String(x).replace(/</g, "&lt;"), SVG_GRIP: "", SVG_PEN: "", SVG_TRASH: ""});
view.renderQQPage(); assert.equal(body.children.length, 1); assert.equal(body.children[0]["data-id"], "1"); assert.match(body.children[0].innerHTML, /&lt;Group>/);
console.log("PASS - QQ page group and workspace selection");
