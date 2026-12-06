const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const elements = new Map();
function element(id) {
  if (!elements.has(id)) elements.set(id, {
    textContent: "", innerHTML: "", className: "", title: "", style: {},
    replaceChildren(...children) { this.children = children; },
  });
  return elements.get(id);
}
let settings = {x_rss_sources: [{source: "@alice", name: "Alice"}], qq_group_openids: [{openid: "g", name: "Group"}]};
let page = "overview";
let workspace = {owner: "a", epoch: 1};
let resolveRequest;
let failRequest = false;
const requests = [];
const context = vm.createContext({
  URL,
  document: {getElementById: element, createElement: () => ({})},
  window: {wrelayT: value => value, wrelayMarkup: value => value},
});
vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/message-trace.js"), "utf8"), context);
const trace = context.createMessageTrace({
  getSettings: () => settings, getChannelNames: () => ({"123": "Discord channel"}),
  getActivePage: () => page, getWorkspace: () => workspace,
  xSourceKey: value => value.replace(/^@/, ""), youtubeSourceId: value => value,
  identityName: () => "Identity", localizeUserError: (message, fallback) => message || fallback,
  escapeHtml: value => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"),
  jget: url => { requests.push(url); return failRequest ? Promise.reject(new Error("offline")) : new Promise(resolve => { resolveRequest = resolve; }); },
});

async function run() {
  const entry = {source_kind: "x_rss", source_id: "alice", preview: 'hello <script> https://www.example.com/a!',
    result: "partial", delivered_count: 1, target_count: 2, attempts: 2,
    groups: [{id: "g", ok: true}, {id: 'bad"<', ok: false}], last_at: 1};
  trace.renderMessageTrace({ok: true, entries: [entry]});
  assert.match(element("messageTraceBody").innerHTML, /Alice/);
  assert.match(element("messageTraceBody").innerHTML, /&lt;script>/);
  assert.match(element("messageTraceBody").innerHTML, /bad&quot;&lt;/);
  assert.match(element("messageTraceBody").innerHTML, /重试 1 次/);
  assert.equal(element("recentMessageResult").className, "badge warn");
  assert.equal(element("recentMessageText").children[2].textContent, "hello <script> 链接 · example.com!");
  for (const [kind, source, expected] of [
    ["discord", "123", "Discord channel"], ["bilibili", "up:42", "up:42"],
    ["youtube", "channel", "channel"], ["steam", "", "自动投递"],
    ["other", "", "手动或定时发送"],
  ]) {
    trace.renderMessageTrace({ok: true, entries: [{...entry, source_kind: kind, source_id: source}]});
    assert.match(element("messageTraceBody").innerHTML, new RegExp(expected));
  }
  trace.renderMessageTrace({ok: true, entries: [entry]});
  page = "x";
  settings = {...settings, x_rss_sources: [{source: "@alice", name: "Renamed"}]};
  trace.renderLatestRecentMessage();
  assert.match(element("recentMessageText").textContent, /^X RSS ·/);
  trace.renderMessageTrace({ok: false, msg: "Unavailable"});
  assert.equal(element("messageTraceSummary").textContent, "Unavailable");
  assert.equal(element("recentMessageResult").className, "badge neutral");
  const pending = trace.openMessageTrace();
  assert.equal(element("messageTraceModal").style.display, "flex");
  assert.equal(requests[0], "/api/message-trace?limit=50");
  workspace = {owner: "b", epoch: 2};
  resolveRequest({ok: true, entries: [entry]});
  await pending;
  assert.equal(element("messageTraceSummary").textContent, "Unavailable", "stale account response must be ignored");
  const sameAccount = trace.refreshMessageTrace();
  workspace = {owner: "b", epoch: 3};
  resolveRequest({ok: true, entries: [entry]});
  await sameAccount;
  assert.equal(element("messageTraceSummary").textContent, "Unavailable", "an old epoch must be ignored even for the same account");
  const next = trace.refreshMessageTrace();
  resolveRequest({ok: true, entries: [entry]});
  await next;
  assert.match(element("messageTraceBody").innerHTML, /Renamed/);
  failRequest = true;
  await trace.refreshMessageTrace();
  assert.match(element("messageTraceBody").innerHTML, /Renamed/, "network failure retains the last result");
  failRequest = false;
  const button = {id: "btnOpenMessageTrace", disabled: false};
  assert.equal(trace.canHandleMessageTraceButton(button), true);
  assert.equal(trace.canHandleMessageTraceButton({id: "unknown"}), false);
  const opening = trace.handleMessageTraceButton(button);
  assert.equal(button.disabled, true);
  resolveRequest({ok: true, entries: [entry]}); await opening;
  assert.equal(button.disabled, false);
  const refreshButton = {id: "btnMessageTraceRefresh", disabled: false};
  const refreshing = trace.handleMessageTraceButton(refreshButton);
  assert.equal(refreshButton.disabled, true);
  resolveRequest({ok: true, entries: []}); await refreshing;
  assert.equal(refreshButton.disabled, false);
  trace.closeMessageTraceModal();
  assert.equal(element("messageTraceModal").style.display, "none");
  trace.renderMessageTrace({ok: true, entries: []});
  assert.equal(element("messageTraceSummary").textContent, "暂无投递记录");
  console.log("PASS - message trace rendering and workspace isolation");
}
run().catch(error => { console.error(error); process.exitCode = 1; });
