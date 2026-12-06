const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const saved = [], handlers = {}, input = {value: "", focus() {}, select() {}, addEventListener: (name, fn) => { handlers[name] = fn; }};
const tab = {dataset: {id: "id1"}, replaceWith() {}}, wrap = {querySelectorAll: () => [tab]};
const ctx = vm.createContext({document: {getElementById: () => wrap}, localStorage: {setItem: (...x) => saved.push(x)}, window: {wrelayT: x => x}, mcIcon: () => ""});
vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/forward-tabs.js"), "utf8"), ctx);
let epoch = 1, saves = 0, renders = 0; const groups = [{id: "id1", name: "转发组1", groups: []}], config = {key: "x", idPrefix: "x_", emptyMembers: ["groups", "sources"], storageKey: "x", tabsId: "tabs"};
const api = ctx.createForwardTabs({getFgList: () => groups, getActiveFg: () => groups[0], MAX_FG: 30, isDesktopHost: true,
  getWorkspaceEpoch: () => epoch, showAlert() {}, saveAndReload: async () => { saves++; }, renderSettings: () => { renders++; },
  createGroupRenameInput: (_tab, value) => { input.value = value; return input; }, SVG_PAUSE: "", SVG_PLAY: "", SVG_PEN: "", SVG_TRASH: ""});
(async () => { await api.addForwardingGroup(config); assert.equal(groups[1].name, "转发组2"); assert.equal(groups[1].groups.length, 0); assert.equal(saved.at(-1)[1], groups[1].id);
  api.startFgRename(config, "id1"); assert(api.isFgRenameActive()); input.value = "changed"; epoch++; handlers.blur(); assert.equal(groups[0].name, "转发组1");
  api.startFgRename(config, "id1"); input.value = "new"; handlers.blur(); assert.equal(groups[0].name, "new"); assert.equal(saves, 2);
  api.startFgRename(config, "id1"); api.resetFgRename(); assert.equal(api.isFgRenameActive(), false); console.log("PASS - forwarding tabs create and rename guard"); })().catch(e => { console.error(e); process.exitCode = 1; });
