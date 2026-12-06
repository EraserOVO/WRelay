const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../panel/web/maintenance-banner.js"), "utf8");
function fixture(saved = null, storageUnavailable = false) {
  const windowHandlers = {}, handleHandlers = {}, classes = new Set(), writes = [];
  const handle = {addEventListener: (name, fn) => { handleHandlers[name] = fn; }, setPointerCapture() {}};
  const banner = {
    style: {display: "none"},
    classList: {add: name => classes.add(name), remove: name => classes.delete(name)},
    querySelector: selector => selector === "h2" ? handle : null,
    getBoundingClientRect() { return {left: parseFloat(this.style.left) || 260, top: parseFloat(this.style.top) || 40,
      width: parseFloat(this.style.width) || 300, height: 100}; },
  };
  const sidebar = {getBoundingClientRect: () => ({right: 200}), style: {display: ""}};
  const doc = {getElementById: id => id === "maintenanceBanner" ? banner : null,
    querySelector: selector => selector === ".desktop-sidebar" ? sidebar : null,
    documentElement: {clientHeight: 600, getBoundingClientRect: () => ({right: 1000})}};
  const window = {innerWidth: 1000, innerHeight: 600, addEventListener: (name, fn) => { windowHandlers[name] = fn; }};
  const ctx = vm.createContext({document: doc, window,
    localStorage: {getItem: () => { if (storageUnavailable) throw Error("unavailable"); return saved; },
      setItem: (key, value) => { if (storageUnavailable) throw Error("unavailable"); writes.push({key, value: JSON.parse(value)}); }},
    getComputedStyle: element => ({display: element.style.display}), requestAnimationFrame: fn => fn(),
  });
  vm.runInContext(source, ctx);
  return {api: ctx.createMaintenanceBanner(), banner, windowHandlers, handleHandlers, classes, writes, doc, window};
}

const f = fixture(JSON.stringify({left: 5000, top: -10}));
f.api.restoreMaintenanceBannerPosition();
assert.equal(f.banner.style.left, undefined, "hidden banner is not positioned or marked restored");
f.banner.style.display = "";
f.api.restoreMaintenanceBannerPosition();
assert.equal(f.banner.style.left, "692px");
assert.equal(f.banner.style.top, "8px");
f.api.restoreMaintenanceBannerPosition();
assert.equal(f.writes.length, 0, "restoration does not overwrite storage");

const down = {pointerType: "mouse", button: 0, pointerId: 4, clientX: 700, clientY: 20,
  preventDefault() { this.prevented = true; }};
f.handleHandlers.pointerdown(down);
assert.equal(down.prevented, true);
assert(f.classes.has("is-dragging"));
f.windowHandlers.pointermove({pointerId: 99, clientX: 400, clientY: 120});
assert.equal(f.banner.style.left, "692px", "other pointers cannot move the banner");
f.windowHandlers.pointermove({pointerId: 4, clientX: 0, clientY: 500});
assert.equal(f.banner.style.left, "208px", "drag stays to the right of the sidebar");
assert.equal(f.banner.style.top, "488px");
f.windowHandlers.pointerup({pointerId: 4});
assert(!f.classes.has("is-dragging"));
assert.equal(f.writes.at(-1).key, "wrelay.maintenance-banner-position.v1");
assert.deepEqual(f.writes.at(-1).value, {left: 208, top: 488});

f.window.innerWidth = 480;
f.doc.documentElement.clientHeight = 300;
f.windowHandlers.resize();
assert.equal(f.banner.style.width, "264px");
assert.equal(f.banner.style.top, "192px");
assert.deepEqual(f.writes.at(-1).value, {left: 208, top: 192});

const invalid = fixture("not-json");
invalid.banner.style.display = "";
invalid.api.restoreMaintenanceBannerPosition();
assert.equal(invalid.banner.style.left, "260px", "invalid saved position falls back to the current position");
const secondary = {pointerType: "mouse", button: 2, pointerId: 1};
invalid.handleHandlers.pointerdown(secondary);
assert(!invalid.classes.has("is-dragging"));
const unavailable = fixture(null, true);
unavailable.banner.style.display = "";
unavailable.api.restoreMaintenanceBannerPosition();
unavailable.handleHandlers.pointerdown({pointerType: "touch", pointerId: 2, clientX: 260, clientY: 40, preventDefault() {}});
unavailable.windowHandlers.pointercancel({pointerId: 2});
assert(!unavailable.classes.has("is-dragging"), "cancel ends dragging even when storage is unavailable");
unavailable.handleHandlers.pointerdown({pointerType: "touch", pointerId: 3, clientX: 260, clientY: 40, preventDefault() {}});
unavailable.windowHandlers.blur();
assert(!unavailable.classes.has("is-dragging"), "window blur ends dragging");
console.log("PASS - maintenance banner restore, drag and viewport constraints");
