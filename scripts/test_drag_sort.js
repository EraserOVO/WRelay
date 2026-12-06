const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const handlers = {}, doc = {addEventListener: (name, fn) => (handlers[name] ||= []).push(fn), elementFromPoint: () => under};
let under, saves = 0, order;
const ctx = vm.createContext({document: doc}); vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/drag-sort.js"), "utf8"), ctx);
ctx.initDragSort({applyDndOrder: (id, ids) => { order = [id, ids]; return true; }, saveAndReload: () => { saves++; },
  getSettings: () => ({}), getFgList: () => [], isFgRenameActive: () => false, FG_X: {}, FG_BILIBILI: {}, FG_YOUTUBE: {}, FG_QQ: {}, FG_DISCORD: {}});
const body = {id: "chanBody", rows: [], querySelectorAll: selector => selector === "tr[data-id]" ? body.rows : [],
  insertBefore: (row, target) => { body.rows = body.rows.filter(x => x !== row); const i = target ? body.rows.indexOf(target) : body.rows.length; body.rows.splice(i, 0, row); }};
function row(id) { return {parentElement: body, isConnected: true, classList: {add() {}, remove() {}}, getAttribute: () => id,
  getBoundingClientRect: () => ({top: 0, height: 10}), closest: selector => selector === "tr[data-id]" ? body.rows.find(x => x.getAttribute() === id) : null}; }
const one = row("one"), two = row("two"); body.rows = [one, two];
const handle = {closest: selector => selector === "tr[data-id]" ? one : null};
function fire(name, e) { handlers[name].forEach(fn => fn({preventDefault() {}, clientX: 0, clientY: 0, ...e})); }
fire("mousedown", {target: {closest: selector => selector === ".drag-handle" ? handle : null}});
under = {closest: selector => selector === "tr[data-id]" ? two : null};
fire("mouseup", {clientY: 9}); assert.equal(saves, 1); assert.equal(order[0], "chanBody"); assert.equal(order[1].join(","), "two,one");
fire("mousedown", {target: {closest: selector => selector === ".drag-handle" ? handle : null}});
under = {closest: selector => selector === "tr[data-id]" ? {parentElement: {}} : null};
fire("mouseup", {clientY: 9}); assert.equal(saves, 1, "cross-table drag must not save");
const handlers2 = {}, doc2 = {addEventListener: (name, fn) => (handlers2[name] ||= []).push(fn), elementFromPoint: () => under};
const ctx2 = vm.createContext({document: doc2}); vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/drag-sort.js"), "utf8"), ctx2);
const cfg = {field: "groups"}, settings = {groups: [{id: "a"}, {id: "b"}]}; let renamed = false;
ctx2.initDragSort({applyDndOrder: () => true, saveAndReload: () => { saves++; }, getSettings: () => settings,
  getFgList: () => settings.groups, isFgRenameActive: () => renamed, FG_X: cfg, FG_BILIBILI: cfg, FG_YOUTUBE: cfg, FG_QQ: cfg, FG_DISCORD: cfg});
const list = {items: [], insertBefore(node, target) { this.items = this.items.filter(x => x !== node); this.items.splice(target ? this.items.indexOf(target) : this.items.length, 0, node); }};
const wrap = {id: "xFgTabs", querySelectorAll: selector => selector === ".fgtab" ? list.items : []};
function tab(id) { return {dataset: {kind: "fgTab", id}, isConnected: true, classList: {add() {}, remove() {}},
  closest: selector => selector === ".fgtabs" ? wrap : selector === ".fgtab-list" ? list : null,
  getBoundingClientRect: () => ({left: 0, width: 10})}; }
const a = tab("a"), b = tab("b"); list.items = [a, b];
function fire2(name, e) { handlers2[name].forEach(fn => fn({preventDefault() {}, clientX: 0, clientY: 0, ...e})); }
const target = {closest: selector => selector === ".fgtab" ? a : null};
renamed = true; fire2("mousedown", {target}); under = {closest: selector => selector === ".fgtab" ? b : null}; fire2("mouseup", {clientX: 9});
assert.equal(saves, 1, "renaming prevents a drag"); renamed = false;
fire2("mousedown", {target}); fire2("mouseup", {clientX: 9}); assert.equal(settings.groups.map(x => x.id).join(","), "b,a"); assert.equal(saves, 2);
console.log("PASS - table and group drag sorting guards");
