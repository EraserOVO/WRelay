const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
function node() { return {children: [], innerHTML: "", setAttribute(k, v) { this[k] = v; }, appendChild(x) { this.children.push(x); }}; }
const ids = ["bilibiliSourceBody", "bilibiliGroupBody", "bilibiliPollInterval", "youtubeSourceBody", "youtubeGroupBody", "youtubePollInterval"];
const nodes = Object.fromEntries(ids.map(id => [id, node()])), document = {getElementById: id => nodes[id] || null, createElement: () => node(), activeElement: nodes.bilibiliPollInterval};
const c = vm.createContext({document, window: {wrelayMarkup: x => x}}); vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/source-pages.js"), "utf8"), c);
const settings = {bilibili_sources: [{kind: "up", value: "123", name: "<B>", enabled: true}], youtube_sources: [{value: "@yt", enabled: true}],
  qq_group_openids: [{openid: "1", owner: true}, {openid: "2", owner: false}], youtube_poll_interval: 120};
const bili = {sources: ["up:123"], groups: ["1", "2"]}, yt = {sources: ["channel:@yt"], groups: ["1", "2"]}; nodes.bilibiliPollInterval.value = "editing";
const view = c.createSourcePages({getSettings: () => settings, renderFgTabs() {}, getActiveFg: x => x, FG_BILIBILI: bili, FG_YOUTUBE: yt,
  orderedForwardingGroupItems: (ids, items, id, include) => ids.map(x => items.find(item => id(item) === x)).filter(x => x && (!include || include(x))),
  bilibiliSourceId: (k, v) => k + ":" + v, bilibiliSourceUrl: () => "url", bilibiliKindText: () => "UP", bilibiliSourceFilterActive: () => false,
  youtubeSourceId: x => "channel:" + x, youtubeChannelUrl: () => "url", youtubeSourceFilterActive: () => false, syncHeaderAll() {},
  groupInActiveQQBotWorkspace: x => x.owner, identityName: () => "", fgTargetEnabled: () => true, renderIdCell: x => x, renderDiscordForwardReaction() {},
  escapeHtml: x => String(x).replace(/</g, "&lt;"), SVG_GRIP: "", SVG_FUNNEL: "", SVG_PEN: "", SVG_TRASH: ""});
view.renderBilibiliPage(); view.renderYoutubePage(); assert.match(nodes.bilibiliSourceBody.children[0].innerHTML, /&lt;B>/);
assert.equal(nodes.youtubeSourceBody.children.length, 1); assert.equal(nodes.bilibiliGroupBody.children.length, 1); assert.equal(nodes.youtubeGroupBody.children.length, 1);
assert.equal(nodes.bilibiliPollInterval.value, "editing"); assert.equal(nodes.youtubePollInterval.value, 120);
console.log("PASS - Bilibili and YouTube source pages");
