const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const nodes = {}; for (const id of ["xrssBadge", "xrssSummary", "overviewX", "bilibiliBadge", "bilibiliSummary", "overviewBilibili"]) nodes[id] = {dataset: {}, classList: {toggle() {}}, removeAttribute() {}};
const ctx = vm.createContext({document: {getElementById: id => nodes[id]}, window: {wrelayT: x => x, wrelayMarkup: x => x}});
vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/rss-status-view.js"), "utf8"), ctx);
let workspace = {owner: "a", epoch: 1}, resolve, latestX, latestB, pendingRequests = [];
const view = ctx.createRssStatusView({getSettings: () => ({}), getWorkspace: () => workspace, setLatestXStatus: x => { latestX = x; }, setLatestBilibiliStatus: x => { latestB = x; },
  jget: () => new Promise(done => { resolve = done; pendingRequests.push(done); }), xrssFmtTime: () => "time", routedEnabledTotal: () => ({enabled: 1, total: 1}),
  xSourceKey: x => x, bilibiliSourceId: (kind, value) => kind + ":" + value, conciseChainStatusError: () => "error",
  setStatusCardAmbient() {}, setOverviewRouteStatus() {}, escapeHtml: x => String(x), renderChainStatusShortcut() {}});
(async () => { view.renderXStatus({bot_running: true, running: true, qq_connected: true, last_poll_ts: 1, last_result: "ok"});
  assert.equal(nodes.xrssBadge.textContent, "运行中"); assert.equal(latestX.running, true);
  view.renderBilibiliStatus({bot_running: true, running: true, qq_connected: true, last_result: "fetch_failed"});
  assert.equal(nodes.bilibiliBadge.textContent, "RSSHub 请求失败"); assert.equal(latestB.last_result, "fetch_failed");
  const pending = view.refreshXStatus(); workspace = {owner: "b", epoch: 2}; resolve({bot_running: false}); await pending;
  assert.equal(nodes.xrssBadge.textContent, "运行中", "old workspace response ignored");
  let first = view.refreshXStatus(), second = view.refreshXStatus();
  pendingRequests[2]({bot_running: false, marker: "new"}); await second;
  pendingRequests[1]({bot_running: true, marker: "old"}); await first; assert.equal(latestX.marker, "new");
  first = view.refreshBilibiliStatus(); second = view.refreshBilibiliStatus();
  pendingRequests[4]({bot_running: false, marker: "new-b"}); await second;
  pendingRequests[3]({bot_running: true, marker: "old-b"}); await first; assert.equal(latestB.marker, "new-b");
  first = view.refreshXStatus(); second = view.refreshBilibiliStatus();
  pendingRequests[5]({bot_running: false, marker: "x-independent"}); await first;
  pendingRequests[6]({bot_running: false, marker: "b-independent"}); await second;
  assert.equal(latestX.marker, "x-independent"); assert.equal(latestB.marker, "b-independent");
  first = view.refreshXStatus(); second = view.refreshXStatus();
  pendingRequests[7]({bot_running: false, marker: "first-complete"}); await first; assert.equal(latestX.marker, "first-complete");
  pendingRequests[8]({bot_running: false, marker: "second-complete"}); await second; assert.equal(latestX.marker, "second-complete");
  console.log("PASS - X and Bilibili status rendering and workspace isolation"); })().catch(e => { console.error(e); process.exitCode = 1; });
