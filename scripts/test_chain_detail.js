const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
let placeholder, restored, refreshed = 0; const dialog = {setAttribute() {}}, title = {hidden: false}, body = {replaceChildren(x) { this.child = x; }, append(x) { this.child = x; }};
const card = {style: {display: "none"}, querySelector: x => x === ":scope > h2" ? {textContent: " YouTube "} : null,
  before: x => { placeholder = x; x.parentNode = {}; x.replaceWith = value => { restored = value; }; }};
const overlay = {style: {}, classList: {toggle() {}}, querySelector: x => x === ".chain-detail-modal" ? dialog : null, addEventListener() {}};
const nodes = {youtubeCard: card, chainDetailModal: overlay, chainDetailBody: body, chainDetailTitle: title};
const ctx = vm.createContext({document: {getElementById: id => nodes[id], createComment: () => ({})}, window: {wrelayT: x => x}});
vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/chain-detail.js"), "utf8"), ctx);
let page = "youtube", latest = {running: true, health: {discord: true}}, youtube = {data_api_healthy: true};
const handlers = {}, shortcut = {dataset: {}, setAttribute(k,v) { this[k] = v; }, addEventListener(k,fn) { handlers[k] = fn; }};
const discordCredential = {dataset: {}, setAttribute(k,v) { this[k] = v; }}, youtubeCredential = {dataset: {}, setAttribute(k,v) { this[k] = v; }};
nodes.chainStatusShortcut = shortcut; nodes.discordConfigShortcut = discordCredential; nodes.youtubeApiKeyShortcut = youtubeCredential;
nodes.youtubeBadge = {classList: {contains: state => state === "on"}, textContent: "运行中"}; nodes.youtubeSummary = {textContent: "上次轮询 12:00"};
const detail = ctx.createChainDetail({getActivePage: () => page, getLatestStatus: () => latest, getLatestYoutubeStatus: () => youtube,
  getSettings: () => ({}), enabledTotal: () => ({enabled: 1, total: 1}), mcIcon: () => "icon", refreshSteamStatus() {}, refreshYoutubeStatus: () => { refreshed++; }});
detail.renderChainStatusShortcut(); assert.equal(shortcut.dataset.target, "youtubeCard"); assert.equal(shortcut.dataset.state, "on");
detail.installChainDetailShortcuts(); assert.equal(typeof handlers.click, "function");
handlers.click(); assert.equal(overlay.style.display, "flex"); assert.equal(title.textContent, "YouTube"); assert.equal(body.child, card); assert.equal(refreshed, 1);
assert.equal(youtubeCredential.hidden, false); assert.equal(youtubeCredential.dataset.state, "on");
detail.closeChainDetailModal(); assert.equal(overlay.style.display, "none"); assert.equal(restored, card); assert.equal(card.style.display, "none");
console.log("PASS - chain detail moves and restores cards");
