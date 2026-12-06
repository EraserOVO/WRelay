const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
function body() { return {children: [], innerHTML: "", appendChild(x) { this.children.push(x); }}; }
const nodes = {groupBody: body(), chanBody: body(), userBody: body()}, ctx = vm.createContext({document: {getElementById: id => nodes[id],
  createElement: () => ({setAttribute(k, v) { this[k] = v; }})}, window: {wrelayMarkup: x => x}});
vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/discord-tables.js"), "utf8"), ctx);
const settings = {qq_group_openids: [{openid: "1", owner: true}, {openid: "2", owner: false}], discord_channels: [{id: "a", name: "<channel>", enabled: true}, {id: "b"}], qq_user_openids: [{openid: "u"}]};
const fg = {groups: ["1", "2"], channels: ["a"]}, counts = {};
const view = ctx.createDiscordTables({getSettings: () => settings, getChannelNames: () => ({}), renderFgTabs() {}, getActiveFg: () => fg, FG_DISCORD: {},
  groupInActiveQQBotWorkspace: x => x.owner, identityName: () => "", fgTargetEnabled: () => true, discordChannelUrl: () => "", channelFilterActive: () => false,
  renderIdCell: x => x, syncHeaderAll: (id, rows) => { counts[id] = rows.length; }, escapeHtml: x => String(x).replace(/</g, "&lt;"),
  SVG_GRIP: "", SVG_FUNNEL: "", SVG_PEN: "", SVG_TRASH: ""});
view.renderDiscordTables(); assert.equal(nodes.groupBody.children.length, 1); assert.equal(nodes.chanBody.children.length, 1);
assert.match(nodes.chanBody.children[0].innerHTML, /&lt;channel>/); assert.equal(nodes.userBody.children.length, 1);
assert.equal(counts.groupAllEnabled, 1); assert.equal(counts.chanAllEnabled, 1); console.log("PASS - Discord table rendering and workspace filtering");
