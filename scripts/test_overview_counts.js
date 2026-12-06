const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const nodes = {}, ctx = vm.createContext({document: {getElementById: id => nodes[id] ||= {}}, window: {wrelayT: x => x}});
vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/overview-counts.js"), "utf8"), ctx);
const settings = {qq_group_openids: [{openid: "1", owner: true}, {openid: "2", owner: false}, {openid: "3", owner: true, enabled: false}],
  qq_user_openids: [{enabled: true}, {enabled: false}], x_rss_sources: [{source: "a", enabled: true}, {source: "b", enabled: false}, {source: "c"}],
  x_forwarding_groups: [{groups: ["1"], sources: ["a", "b"]}, {groups: ["2"], sources: ["c"]}, {groups: ["3"], sources: ["c"]}]};
const api = ctx.createOverviewCounts({getSettings: () => settings, groupInActiveQQBotWorkspace: x => x.owner,
  xSourceKey: x => x, bilibiliSourceId: (k, v) => k + ":" + v, youtubeSourceId: x => x});
const counts = api.routedEnabledTotal("x_rss_sources", "x_forwarding_groups", "sources", x => x.source);
assert.equal(counts.enabled, 1); assert.equal(counts.total, 2); api.renderOverviewCounts();
assert.match(nodes.overviewXMeta.textContent, /1\/2/); assert.match(nodes.overviewQQMeta.textContent, /1\/2/);
settings.x_forwarding_groups[0].enabled = false; assert.equal(api.routedEnabledTotal("x_rss_sources", "x_forwarding_groups", "sources", x => x.source).total, 0);
console.log("PASS - overview counts respect active routes and workspace");
