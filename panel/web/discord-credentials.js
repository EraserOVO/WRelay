function createDiscordCredentials({jget, jpost, postBotLifecycle, collectCredentialRows, renderCredentialRows, showAlert, refreshStatus, markDiscordDisconnected}) {
let discordBotDraft = [], discordBotRevision = "";
function closeDiscordConfigModal() {
  document.getElementById("discordConfigModal").style.display = "none";
  discordBotDraft = []; document.getElementById("discordConfigEntries").replaceChildren();
}
async function openDiscordConfigModal() {
  discordBotDraft = [];
  document.getElementById("discordConfigModal").style.display = "flex";
  let r;
  try {
    r = await jget("/api/bot/discord-config");
  } catch (e) { r = null; }
  if (!r || !r.ok) {
    showAlert(window.wrelayT("读取配置失败"), (r && r.msg) || window.wrelayT("无法读取当前 Discord Bot 配置"));
  } else {
    discordBotRevision = r.revision; discordBotDraft = (r.entries || []).map(item => ({...item, token: ""}));
    if (!discordBotDraft.length) discordBotDraft.push({id: "", enabled: true, token: ""});
    renderCredentialRows(document.getElementById("discordConfigEntries"), discordBotDraft, "token", "Token");
  }
}
async function saveDiscordConfig() {
  discordBotDraft = collectCredentialRows(document.getElementById("discordConfigEntries"), "token");
  const saveBtn = document.getElementById("discordConfigSave");
  saveBtn.disabled = true;
  let r;
  try {
    r = await jpost("/api/bot/discord-config", {entries: discordBotDraft, revision: discordBotRevision});
  } catch (e) { r = { ok: false, msg: "保存失败，请重试" }; }
  if (!r || !r.ok) {
    saveBtn.disabled = false;
    showAlert(window.wrelayT("保存失败"), (r && r.msg) || window.wrelayT("保存 Discord Bot 配置失败"));
    return;
  }
  markDiscordDisconnected();
  // 保存成功后再重启，使新配置生效；重启失败不回滚配置
  let rr;
  try {
    rr = await postBotLifecycle("/api/bot/restart");
  } catch (e) { rr = { ok: false }; }
  if (!rr || !rr.ok) {
    saveBtn.disabled = false;
    await refreshStatus();
    showAlert(window.wrelayT("配置已保存"), window.wrelayT("配置已保存，但机器人重启失败，请稍后手动重启"));
    return;
  }
  closeDiscordConfigModal();
  await refreshStatus();
}

return {openDiscordConfigModal, closeDiscordConfigModal, saveDiscordConfig};
}
