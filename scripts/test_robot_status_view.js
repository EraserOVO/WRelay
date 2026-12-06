const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const nodes = new Map(); function el(id) { if (!nodes.has(id)) nodes.set(id, {dataset: {}, classList: {contains: () => false}, scrollHeight: 100}); return nodes.get(id); }
const ctx = vm.createContext({document: {getElementById: el, body: {classList: {contains: () => false}}}, window: {wrelayT: x => x}});
vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/robot-status-view.js"), "utf8"), ctx);
let state, selected, page = "overview", route = [];
const view = ctx.createRobotStatusView({updateQQStatus: x => { state = x; }, setSelectedBotStatusState: x => { selected = x; }, getActivePage: () => page, shouldFollowLog: () => true,
  renderQQBotWorkspace() {}, currentQQBotId: () => "a", setStatusCardAmbient() {}, renderStatusSheenToggle() {}, isStatusSheenEnabled: () => true,
  renderTranslationRuntimeStatus() {}, renderAutostart() {}, setOverviewRouteStatus: (_el, label, detail, status) => route.push({label, detail, status}), renderPageCredentialShortcut() {}, renderChainStatusShortcut() {}});
view.renderStatus({running: true, managed: true, health: {discord: true, qq: true, qq_bots: ["a"]}, stats: {today_forwarded: 3}, log: "test"});
assert.equal(el("badge").className, "badge on"); assert.equal(selected, "on"); assert.equal(state.qqBotStatusKnown, true); assert.equal(el("statsToday").textContent, "3"); assert.equal(el("log").scrollTop, 100);
view.renderStatus({running: true, managed: true, health: {discord: false, qq: false, qq_bots: []}}); assert.equal(selected, "off"); assert.equal(el("badge").className, "badge warn");
view.renderStatus({running: false}); assert.equal(el("btnStart").disabled, false); assert.equal(selected, "neutral"); assert.equal(route.at(-1).status, "neutral");
const classSet = () => { const values = new Set(); return {toggle(name, on) { if (on) values.add(name); else values.delete(name); }, contains: name => values.has(name)}; };
const card = {classList: classSet()}, row = {classList: classSet()};
const badge = {id: 'badge', classList: classSet(), closest: () => card};
const button = {dataset: {}, closest: () => row, setAttribute(name, value) { this[name] = value; }};
nodes.set('badge', badge); nodes.set('btnStatusSheenToggle', button);
const appearance = ctx.createStatusAppearance();
appearance.setStatusCardAmbient(badge, true, false, false);
assert(card.classList.contains('status-ambient-active'));
appearance.toggleFailurePreview(); assert(card.classList.contains('status-failure-active')); assert(!card.classList.contains('status-ambient-active'));
appearance.clearFailurePreview(); assert(card.classList.contains('status-ambient-active')); assert(!card.classList.contains('status-failure-active'));
appearance.setStatusCardAmbient(badge, false, false, true); assert(card.classList.contains('status-warning-active'));
appearance.setSelectedBotStatusState('off'); appearance.renderStatusSheenToggle(true); assert(row.classList.contains('status-failure-active')); assert.equal(button['aria-checked'], 'true');
appearance.setSelectedBotStatusState('warn'); appearance.renderStatusSheenToggle(true); assert(row.classList.contains('status-warning-active')); assert(!row.classList.contains('status-failure-active'));
appearance.renderStatusSheenToggle(false); assert(!row.classList.contains('status-warning-active')); assert.equal(button['aria-checked'], 'false');
const independent = ctx.createStatusAppearance(); independent.renderStatusSheenToggle(true); assert(!row.classList.contains('status-warning-active'));
console.log("PASS - robot status rendering and connection state");
