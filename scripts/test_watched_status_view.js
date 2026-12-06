const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const nodes = {}; for (const id of ["youtubeBadge", "youtubeSummary", "overviewYoutube", "steamBadge", "steamStatus", "overviewSteam"]) nodes[id] = {dataset: {}, classList: {toggle() {}}, removeAttribute() {}};
const ctx = vm.createContext({document: {getElementById: id => nodes[id]}, window: {wrelayT: x => x, wrelayMarkup: x => x}});
vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/watched-status-view.js"), "utf8"), ctx);
let yt, steam, route;
const view = ctx.createWatchedStatusView({getSettings: () => ({}), setLatestYoutubeStatus: x => { yt = x; }, setLatestSteamStatus: x => { steam = x; },
  xrssFmtTime: () => "time", routedEnabledTotal: () => ({enabled: 1, total: 1}), youtubeSourceId: x => x,
  conciseChainStatusError: () => "错误", setStatusCardAmbient() {}, setOverviewRouteStatus: (_el, label, detail, state) => { route = {label, detail, state}; },
  escapeHtml: x => String(x).replace(/</g, "&lt;"), renderChainStatusShortcut() {}, renderPageCredentialShortcut() {}});
view.renderYoutubeStatus({bot_running: true, running: true, qq_connected: true, last_poll_ts: 1, sources_enabled: 1, sources_total: 1, last_result: "ok"});
assert.equal(nodes.youtubeBadge.textContent, "运行中"); assert.equal(yt.running, true);
view.renderYoutubeStatus({bot_running: true, running: true, qq_connected: true, poll_progress: {total: 2, completed: [{name: "<x>", result: "fetch_failed"}]}});
assert.equal(nodes.youtubeBadge.textContent, "正在检查频道"); assert.match(nodes.youtubeSummary.innerHTML, /&lt;x>/);
view.renderSteamStatus({bot_running: true, running: true, qq_connected: true, source_health: [{error: "x"}, {}]});
assert.equal(nodes.steamBadge.textContent, "部分来源失败"); assert.equal(route.state, "off"); assert.equal(steam.running, true);
view.renderSteamStatus({bot_running: true, running: true, qq_connected: true, scanning: true, scan_total: 3, scanned: 1});
assert.equal(nodes.steamBadge.textContent, "正在首次检查"); assert.match(route.detail, /1\/3/);
console.log("PASS - YouTube and Steam status rendering");
