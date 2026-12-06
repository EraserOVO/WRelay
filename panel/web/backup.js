function createBackup({jget, jpost, getMaintenanceEnabled, refreshMaintenance, getWorkspace, setSettings, renderSettings, renderOverviewCounts, showAlert, ensurePanelToken, getPanelToken}) {
async function refreshSettingsAfterBackup() {
  const {owner, epoch} = getWorkspace();
  const loaded = await jget("/api/settings");
  const current = getWorkspace();
  if (owner !== current.owner || epoch !== current.epoch) return;
  if (!loaded || loaded.ok === false) throw new Error((loaded && loaded.msg) || window.wrelayT("配置读取失败"));
  if (loaded._profile_bot && loaded._profile_bot !== owner) throw new Error(window.wrelayT("账号配置已变化，请重新打开设置。"));
  setSettings(loaded);
  renderSettings();
  renderOverviewCounts();
}
function installBackupFileSelection() {
  document.getElementById("backupRestoreFile").addEventListener("change", function () {
    document.getElementById("backupSelectedFile").textContent = this.files[0] ? window.wrelayT("已选择：") + this.files[0].name : window.wrelayT("尚未选择 ZIP 文件");
  });
}
function openBackupRestore() {
  document.getElementById("backupRestoreModal").style.display = "flex";
  refreshAutomaticBackups();
  refreshMaintenance();
}
async function refreshAutomaticBackups() {
  const select = document.getElementById("autoBackupSelect");
  try {
    const st = await jget("/api/maintenance/backups");
    select.innerHTML = "";
    const entries = st.backups || [];
    if (!entries.length) select.add(new Option("暂无自动备份", ""));
    entries.forEach(function (entry) {
      const option = new Option(new Date(entry.timestamp * 1000).toLocaleString() + (entry.valid ? " · 已校验" : " · 无效"), entry.name);
      option.disabled = !entry.valid;
      select.add(option);
    });
    const valid = entries.find(function (entry) { return entry.valid; });
    if (valid) select.value = valid.name;
  } catch (error) {
    select.innerHTML = "";
    select.add(new Option("无法读取备份，请稍后重试", ""));
  }
}
async function runMaintenanceAction(button) {
  button.disabled = true;
  try {
    let result;
    if (button.id === "btnAutoBackupToggle") {
      result = await jpost("/api/maintenance/settings", {enabled: !getMaintenanceEnabled()});
    } else if (button.id === "btnAutoBackupNow") {
      result = await jpost("/api/maintenance/backup");
    } else {
      const name = document.getElementById("autoBackupSelect").value;
      if (!name) throw new Error(window.wrelayT("请选择有效的自动备份"));
      if (!confirm(window.wrelayT("恢复会将配置和运行状态退回所选时间，可能造成重复投递或漏发。程序会先校验备份、停止机器人，并保存恢复前副本。恢复成功后会恢复原来的运行状态。确定继续吗？"))) return;
      result = await jpost("/api/maintenance/restore", {name: name, confirmed: true});
    }
    if (!result.ok) throw new Error(result.msg || window.wrelayT("维护操作失败"));
    if (button.id === "btnAutoBackupRestore") {
      await refreshSettingsAfterBackup();
      showAlert(window.wrelayT("恢复备份"), result.msg || window.wrelayT("恢复完成"));
    }
    await refreshMaintenance();
    await refreshAutomaticBackups();
  } catch (error) {
    showAlert(window.wrelayT("维护与备份"), error.message || window.wrelayT("操作失败，原有备份已保留"));
  } finally { button.disabled = false; }
}

function closeBackupRestore() {
  document.getElementById("backupRestoreModal").style.display = "none";
}
async function exportBackup() {
  await ensurePanelToken();
  const runtime = document.getElementById("backupIncludeRuntime").checked;
  const r = await fetch("/api/backup/export?include_runtime_state=" + (runtime ? "true" : "false"), {
    headers: {"X-WRelay-Token": getPanelToken()},
  });
  if (!r.ok) {
    let data = {};
    try { data = await r.json(); } catch (e) {}
    throw new Error(data.msg || window.wrelayT("导出失败"));
  }
  const url = URL.createObjectURL(await r.blob());
  const a = document.createElement("a");
  a.href = url; a.download = "wrelay-backup.zip"; a.click();
  setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
}
async function restoreBackup() {
  const file = document.getElementById("backupRestoreFile").files[0];
  if (!file) { showAlert(window.wrelayT("恢复配置"), window.wrelayT("请先选择 ZIP 备份文件")); return; }
  const runtime = document.getElementById("backupIncludeRuntime").checked;
  if (runtime && !confirm(window.wrelayT("请先停止机器人，再恢复游标或重试队列；运行中的重试队列会覆盖恢复文件。恢复运行状态仍可能造成重复投递、漏发或改变待补发状态。确定继续吗？"))) return;
  await ensurePanelToken();
  const r = await fetch("/api/backup/restore?include_runtime_state=" + (runtime ? "true" : "false") + "&confirm_runtime_state=" + (runtime ? "true" : "false"), {
    method: "POST", headers: {"Content-Type": "application/zip", "X-WRelay-Token": getPanelToken()}, body: file,
  });
  const data = await r.json();
  if (!r.ok || !data.ok) throw new Error(data.msg || window.wrelayT("恢复失败"));
  closeBackupRestore();
  await refreshSettingsAfterBackup();
  showAlert(window.wrelayT("恢复配置"), data.msg || window.wrelayT("恢复完成"));
}

function canHandleBackupButton(button) {
  return ["btnMaintenanceBanner", "btnAutoBackupToggle", "btnAutoBackupNow", "btnAutoBackupRestore", "btnBackupExport", "btnBackupRestoreConfirm"].includes(button.id);
}
async function handleBackupButton(button) {
  if (button.id === "btnMaintenanceBanner") { openBackupRestore(); return; }
  if (["btnAutoBackupToggle", "btnAutoBackupNow", "btnAutoBackupRestore"].includes(button.id)) {
    await runMaintenanceAction(button);
    return;
  }
  if (button.id === "btnBackupExport") {
    try { await exportBackup(); } catch (err) { showAlert(window.wrelayT("导出备份"), err.message || window.wrelayT("导出失败")); }
  } else if (button.id === "btnBackupRestoreConfirm") {
    try { await restoreBackup(); } catch (err) { showAlert(window.wrelayT("恢复配置"), err.message || window.wrelayT("恢复失败")); }
  }
}
return {openBackupRestore, closeBackupRestore, refreshAutomaticBackups, runMaintenanceAction, exportBackup, restoreBackup, canHandleBackupButton, handleBackupButton, refreshSettingsAfterBackup, installBackupFileSelection};
}
