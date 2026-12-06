const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const handlers = {}, doc = {nodeType: 9, body: {}, querySelectorAll: () => [], addEventListener: (name, fn) => { handlers[name] = fn; }};
const ctx = vm.createContext({document: doc, Node: {ELEMENT_NODE: 1}, window: {wrelayT: x => x}, mcIcon: name => name,
  MutationObserver: class { observe() {} }});
vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/credential-controls.js"), "utf8"), ctx);
const api = ctx.createCredentialControls({escapeHtml: x => String(x).replace(/</g, "&lt;"), showConfirmDlg() {}});
const container = {querySelectorAll: () => [{dataset: {id: "a"}, querySelector: selector => selector.includes("checkbox") ? {checked: false} : {value: "secret"}}]};
const entries = api.collectCredentialRows(container, "key"); assert.equal(entries[0].key, "secret"); assert.equal(entries[0].enabled, false);
api.renderCredentialRows(container, [{id: "<id>", enabled: false, key: "<secret>"}], "key", "API Key");
assert.match(container.innerHTML, /&lt;secret>/); assert.match(container.innerHTML, /&lt;id>/); assert(!container.innerHTML.includes(" checked"));
const input = {type: "password", closest: () => null}, attrs = {}, toggle = {closest: () => ({querySelector: () => input}), setAttribute: (k, v) => { attrs[k] = v; }};
handlers.click({target: {closest: () => toggle}}); assert.equal(input.type, "text"); assert.equal(attrs["aria-pressed"], "true");
handlers.click({target: {closest: () => toggle}}); assert.equal(input.type, "password"); assert.equal(attrs["aria-pressed"], "false");
console.log("PASS - credential controls and visibility");
