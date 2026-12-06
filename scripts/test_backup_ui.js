const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const els = {backupRestoreModal: {style: {}}, autoBackupSelect: {value: "", options: [], set innerHTML(x) { this.options = []; }, add(x) { this.options.push(x); }},
  backupIncludeRuntime: {checked: true}, backupRestoreFile: {files: [], addEventListener(name, fn) { this.handler = fn; }}, backupSelectedFile: {}};
const calls = [], alerts = [], revoked = []; let consent = false, refreshed = 0, failFetch = false;
const ctx = vm.createContext({document: {getElementById: id => els[id], createElement: () => ({click() { calls.push("download"); }})},
  window: {wrelayT: x => x}, Option: function(text, value) { this.text = text; this.value = value; }, confirm: () => consent,
  URL: {createObjectURL: () => "blob:test", revokeObjectURL: x => revoked.push(x)}, setTimeout: fn => fn(),
  fetch: async (url, options) => { calls.push({url, options}); if (failFetch) throw Error("network error"); return {ok: true, json: async () => ({ok: true}), blob: async () => ({})}; }});
vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/backup.js"), "utf8"), ctx);
const api = ctx.createBackup({jget: async () => ({backups: [{name: "bad", valid: false}, {name: "good", valid: true}]}),
  jpost: async (url, data) => { calls.push({url, data}); return {ok: true}; }, getMaintenanceEnabled: () => true,
  refreshMaintenance: async () => {}, getWorkspace: () => ({owner: "a", epoch: 1}), setSettings: () => { refreshed++; }, renderSettings: () => {}, renderOverviewCounts: () => {}, showAlert: (...x) => alerts.push(x),
  ensurePanelToken: async () => {}, getPanelToken: () => "test-token"});
(async () => { api.installBackupFileSelection(); els.backupRestoreFile.files = [{name: "example.zip"}]; els.backupRestoreFile.handler.call(els.backupRestoreFile); assert.equal(els.backupSelectedFile.textContent, "已选择：example.zip");
  els.backupRestoreFile.files = []; els.backupRestoreFile.handler.call(els.backupRestoreFile); assert.equal(els.backupSelectedFile.textContent, "尚未选择 ZIP 文件");
  await api.refreshAutomaticBackups(); assert.equal(els.autoBackupSelect.value, "good"); assert.equal(els.autoBackupSelect.options[0].disabled, true);
  await api.restoreBackup(); assert.equal(alerts.at(-1)[1], "请先选择 ZIP 备份文件");
  els.backupRestoreFile.files = ["file"]; await api.restoreBackup(); assert.equal(calls.length, 0, "declining runtime restore performs no request");
  consent = true; await api.restoreBackup(); assert.match(calls[0].url, /confirm_runtime_state=true/); assert.equal(calls[0].options.headers["X-WRelay-Token"], "test-token"); assert.equal(refreshed, 1);
  await api.exportBackup(); assert.match(calls[1].url, /include_runtime_state=true/); assert.deepEqual(revoked, ["blob:test"]);
  const button = {id: "btnAutoBackupToggle", disabled: false}; await api.runMaintenanceAction(button);
  assert.equal(calls.at(-1).data.enabled, false); assert.equal(button.disabled, false);
  for (const id of ["btnMaintenanceBanner", "btnAutoBackupToggle", "btnAutoBackupNow", "btnAutoBackupRestore", "btnBackupExport", "btnBackupRestoreConfirm"]) assert.equal(api.canHandleBackupButton({id}), true);
  assert.equal(api.canHandleBackupButton({id: "unknown"}), false);
  await api.handleBackupButton({id: "btnMaintenanceBanner"}); assert.equal(els.backupRestoreModal.style.display, "flex");
  await api.handleBackupButton({id: "btnAutoBackupNow", disabled: false}); assert.equal(calls.at(-1).url, "/api/maintenance/backup");
  consent = false; const before = calls.length;
  await api.handleBackupButton({id: "btnAutoBackupRestore", disabled: false}); assert.equal(calls.length, before);
  failFetch = true;
  await api.handleBackupButton({id: "btnBackupExport"}); assert.deepEqual(alerts.at(-1), ["导出备份", "network error"]);
  consent = true; await api.handleBackupButton({id: "btnBackupRestoreConfirm"}); assert.deepEqual(alerts.at(-1), ["恢复配置", "network error"]);
  console.log("PASS - backup UI confirmation and requests"); })().catch(e => { console.error(e); process.exitCode = 1; });
