const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../panel/web/appearance.js"), "utf8");
function run(initial, unavailable = false) {
  const values = {...initial}, classes = new Set(), theme = {}, doc = {documentElement: {dataset: {}}, body: {classList: {toggle: (x, on) => on ? classes.add(x) : classes.delete(x)}}, getElementById: () => theme};
  const c = vm.createContext({document: doc, localStorage: {getItem: key => { if (unavailable) throw Error(); return values[key]; }, setItem: (key, value) => { if (unavailable) throw Error(); values[key] = value; }}});
  vm.runInContext(source, c); return {c, values, classes, theme, doc};
}
let state = run({}); assert.equal(state.doc.documentElement.dataset.startupTheme, "dark"); assert.equal(state.classes.has("theme-light"), false);
state = run({wrelay_theme: "light", wrelay_status_sheen: "0"}); assert.equal(state.theme.value, "light"); assert(state.classes.has("theme-light")); assert(state.classes.has("status-sheen-disabled"));
vm.runInContext('applyTheme("dark"); applyStatusSheenPreference(true)', state.c); assert.equal(state.values.wrelay_theme, "dark"); assert(!state.classes.has("status-sheen-disabled"));
state = run({wrelay_theme: "invalid"}); assert.equal(state.theme.value, "dark"); state = run({}, true); assert.equal(state.theme.value, "dark");
let rendered = []; const actions = state.c.createAppearanceActions({renderStatusSheenToggle: on => rendered.push(on)});
const button = {id: "btnStatusSheenToggle", dataset: {on: "1"}};
assert(actions.canHandleButton(button)); assert(!actions.canHandleButton({id: "other"}));
actions.handleButton(button); assert(state.classes.has("status-sheen-disabled")); assert.deepEqual(rendered, [false]);
button.dataset.on = "0"; actions.handleButton(button); assert(!state.classes.has("status-sheen-disabled")); assert.deepEqual(rendered, [false, true]);
assert(actions.canHandleChange({id: "themeMode"})); assert(!actions.canHandleChange({id: "other"}));
actions.handleChange({value: "light"}); assert.equal(state.theme.value, "light");
actions.handleChange({value: "invalid"}); assert.equal(state.theme.value, "dark");
console.log("PASS - appearance preferences and storage fallback");
