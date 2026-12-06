const assert = require("assert");
const fs = require("fs");
const vm = require("vm");
const elements = {};
function element() { return {style: {}, children: [], appendChild(child) { this.children.push(child); }, focus() { this.focused = true; }}; }
for (const id of ["confirmTitle", "confirmBody", "confirmModal"]) elements[id] = element();
const context = {document: {getElementById: id => elements[id], createElement: element}, window: {wrelayT: text => text}};
const create = vm.runInNewContext(fs.readFileSync("panel/web/qq-details.js", "utf8") + "\ncreateQQDetails", context);
(async () => {
  let epoch = 1, action, alerts = 0, saves = 0;
  const group = {openid: "g", name: "旧", qq_id: "1"};
  const settings = {qq_group_openids: [group]};
  const service = create({getWorkspaceEpoch: () => epoch, getSettings: () => settings,
    setConfirmButtons: () => {}, setConfirmAction: value => { action = value; },
    showAlert: () => alerts++, saveAndReload: async () => { saves++; }});
  service.editQQDetails(group, true);
  let [name, account] = elements.confirmBody.children.map(label => label.children[0]);
  name.value = " 新群 "; account.value = "abc";
  await action();
  assert.strictEqual(alerts, 1); assert.strictEqual(saves, 0);
  account.value = " 123 "; await action();
  assert.strictEqual(group.name, "新群"); assert.strictEqual(group.qq_id, "123"); assert.strictEqual(saves, 1);
  epoch++; account.value = "456"; await action();
  assert.strictEqual(group.qq_id, "123"); assert.strictEqual(saves, 1);
  elements.confirmBody.children = [];
  service.editQQDetails(group, true); settings.qq_group_openids = [];
  await action(); assert.strictEqual(alerts, 2); assert.strictEqual(saves, 1);
})().catch(err => { console.error(err); process.exitCode = 1; });
