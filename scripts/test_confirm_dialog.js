const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
function node() { return {style: {}, dataset: {}, children: [], classList: {toggle() {}}, set innerHTML(x) { this.children = []; },
  appendChild(x) { this.children.push(x); }, setAttribute() {}, addEventListener() {}, focus() { this.focused = true; }}; }
const nodes = Object.fromEntries(["confirmOk", "confirmCancel", "confirmTitle", "confirmBody", "confirmModal"].map(x => [x, node()]));
const ctx = vm.createContext({document: {getElementById: x => nodes[x], createElement: () => node()}, window: {wrelayT: x => x, wrelayExact: x => x}, getComputedStyle: () => ({display: "none"})});
vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/confirm-dialog.js"), "utf8"), ctx);
let cleared = 0; const dialog = ctx.createConfirmDialog({clearScheduledPicker: () => { cleared++; }, localizeUserError: x => x, SVG_PEN: "", SVG_ORIGINAL_OFF: ""});
(async () => {
  let called = 0;
  dialog.setConfirmAction(() => called++);
  dialog.showAlert("错误", "失败"); assert.equal(nodes.confirmTitle.textContent, "错误"); assert.equal(nodes.confirmBody.children[0].textContent, "失败");
  await dialog.acceptConfirm(); assert.equal(called, 0, "alert replaces previous callback");
  dialog.showConfirmDlg("删除", "确认", () => { assert.equal(nodes.confirmModal.style.display, "none"); called++; }, "删除");
  await dialog.acceptConfirm(); assert.equal(called, 1);
  let selected; dialog.showConfirmSelect("选择", ["a", "b"], x => x, x => { selected = x; }, {defaultChecked: x => x === "b"});
  await dialog.acceptConfirm(); assert.equal(selected.length, 1); assert.equal(selected[0], "b");
  dialog.setConfirmAction(() => called++); dialog.hideConfirm(); await dialog.acceptConfirm(); assert.equal(called, 1);
  dialog.setConfirmAction(() => { dialog.showConfirmDlg("新确认", "继续", () => called++); });
  await dialog.acceptConfirm(); assert.equal(nodes.confirmModal.style.display, "flex"); await dialog.acceptConfirm(); assert.equal(called, 2);
  assert(cleared >= 4); console.log("PASS - confirm dialog callbacks and selection");
})().catch(error => { console.error(error); process.exitCode = 1; });
