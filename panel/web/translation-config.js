function createTranslationConfig({getSettings, getAiProfileDraft, setAiProfileDraft, getWorkspaceEpoch, renderAIControls, cloneAiProfileDraft, renderAiProfileEditor, activeAiDraftProfile, captureAiProfileEditorFields, captureAiApiKeyDraft, localizeUserError, showAlert, jget, jpost, syncLegacyAiConfig, saveAndReload, postBotLifecycle, refreshStatus}) {
function closeTranslationConfigModal() {
  document.getElementById("translationConfigModal").style.display = "none";
}
function closeTranslationCredentialsModal() {
  document.getElementById("translationCredentialsModal").style.display = "none";
  setAiProfileDraft(null);
  document.getElementById("translationConfigModal").style.display = "flex";
  requestAnimationFrame(() => {
    if (document.getElementById("translationConfigModal").style.display === "flex") document.getElementById("btnTranslationCredentials").focus();
  });
}
function openTranslationConfigModal() {
  renderAIControls();
  document.getElementById("translationConfigModal").style.display = "flex";
}
async function openTranslationCredentialsModal() {
  setAiProfileDraft(cloneAiProfileDraft());
  const draft = getAiProfileDraft(), epoch = getWorkspaceEpoch();
  renderAiProfileEditor();
  document.getElementById("tencentSecretId").value = "";
  document.getElementById("tencentSecretKey").value = "";
  document.getElementById("tencentConfigStatus").textContent = window.wrelayT("TMT 配置状态读取中……");
  document.getElementById("translationConfigModal").style.display = "none";
  document.getElementById("translationCredentialsModal").style.display = "flex";
  let r;
  try { r = await jget("/api/translation/env"); } catch (e) { r = null; }
  if (epoch !== getWorkspaceEpoch() || draft !== getAiProfileDraft()) return;
  const configured = r && r.ok ? (r.configured || {}) : {};
  const idReady = !!configured.WRELAY_TENCENT_SECRET_ID;
  const keyReady = !!configured.WRELAY_TENCENT_SECRET_KEY;
  const status = document.getElementById("tencentConfigStatus");
  if (!r || !r.ok) {
    status.textContent = localizeUserError((r && r.msg), window.wrelayT("无法读取 TMT 配置状态"));
  } else if (idReady && keyReady) {
    status.textContent = window.wrelayT("TMT SecretId / SecretKey 已配置。");
  } else {
    status.textContent = window.wrelayT("TMT 密钥尚未完整配置，请填写 SecretId 和 SecretKey。");
  }
}
async function saveTranslationConfig() {
  const draft = getAiProfileDraft(), epoch = getWorkspaceEpoch(), settings = getSettings();
  const current = () => epoch === getWorkspaceEpoch() && draft === getAiProfileDraft();
  const profile = activeAiDraftProfile();
  if (!profile) { showAlert(window.wrelayT("保存失败"), window.wrelayT("请先新增或选择一个 AI 配置")); return; }
  captureAiProfileEditorFields(profile);
  captureAiApiKeyDraft();
  if (!profile.name) { showAlert(window.wrelayT("保存失败"), window.wrelayT("配置名称不能为空")); return; }
  if (!profile.api_key_env) { showAlert(window.wrelayT("保存失败"), window.wrelayT("API 密钥环境变量名不能为空")); return; }
  const aiEnvUpdates = new Map();
  for (const item of getAiProfileDraft().profiles) {
    const envName = String(item.api_key_env || "").trim();
    const draftKey = String((getAiProfileDraft().apiKeys || {})[String(item.id)] || "").trim();
    if (!draftKey) continue;
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(envName)) {
      showAlert(window.wrelayT("保存失败"), window.wrelayT("配置「") + String(item.name || item.id) + window.wrelayT("」的 API 密钥环境变量名格式不正确"));
      return;
    }
    if (aiEnvUpdates.has(envName) && aiEnvUpdates.get(envName) !== draftKey) {
      showAlert(window.wrelayT("保存失败"), window.wrelayT("多个配置使用了同一密钥环境变量，但填写了不同密钥；请为它们设置不同的环境变量名"));
      return;
    }
    aiEnvUpdates.set(envName, draftKey);
  }
  getSettings().tencent_tmt = getSettings().tencent_tmt || {};
  const saveBtn = document.getElementById("translationConfigSave");
  const cancelBtn = document.getElementById("translationConfigCancel");
  saveBtn.disabled = true;
  cancelBtn.disabled = true;
  let envResult;
  try {
    envResult = await jpost("/api/translation/env", {
      secret_id: document.getElementById("tencentSecretId").value,
      secret_key: document.getElementById("tencentSecretKey").value,
    });
  } catch (e) { envResult = {ok: false, msg: "保存失败，请重试"}; }
  if (!current() || settings !== getSettings()) { saveBtn.disabled = false; cancelBtn.disabled = false; return; }
  if (!envResult || !envResult.ok) {
    saveBtn.disabled = false;
    cancelBtn.disabled = false;
    showAlert(window.wrelayT("保存失败"), (envResult && envResult.msg) || window.wrelayT("保存腾讯 TMT 密钥失败"));
    return;
  }
  for (const [envName, keyValue] of aiEnvUpdates.entries()) {
    let aiEnvResult;
    try {
      aiEnvResult = await jpost("/api/translation/ai-env", {
        env_name: envName,
        api_key: keyValue,
      });
    } catch (e) { aiEnvResult = {ok: false, msg: "保存失败，请重试"}; }
    if (!current() || settings !== getSettings()) { saveBtn.disabled = false; cancelBtn.disabled = false; return; }
    if (!aiEnvResult || !aiEnvResult.ok) {
      saveBtn.disabled = false;
      cancelBtn.disabled = false;
      showAlert(window.wrelayT("保存失败"), (aiEnvResult && aiEnvResult.msg) || window.wrelayT("保存 AI API 密钥失败"));
      return;
    }
  }
  getSettings().ai_profiles = getAiProfileDraft().profiles;
  getSettings().ai_profile_priority = getAiProfileDraft().priority.slice();
  const primary = getAiProfileDraft().profiles.find(function (item) {
    return String(item.id) === String(getAiProfileDraft().priority[0] || "");
  }) || profile;
  getSettings().ai_active_profile = String(primary.id || "");
  syncLegacyAiConfig(primary);
  let saved = false;
  try { saved = await saveAndReload(); }
  catch (error) {
    saveBtn.disabled = false;
    cancelBtn.disabled = false;
    if (current()) showAlert(window.wrelayT("保存失败"), window.wrelayT("配置保存失败"));
    return;
  }
  if (!saved || !current()) {
    saveBtn.disabled = false;
    cancelBtn.disabled = false;
    return;
  }
  // .env.prod 中的密钥需要新 Bot 进程重新加载；失败时不回滚已保存配置。
  let restartResult;
  try { restartResult = await postBotLifecycle("/api/bot/restart"); } catch (e) { restartResult = {ok: false}; }
  saveBtn.disabled = false;
  cancelBtn.disabled = false;
  if (!current()) return;
  if (!restartResult || !restartResult.ok) {
    showAlert(window.wrelayT("配置已保存"), window.wrelayT("翻译配置已保存，但机器人重启失败，请稍后手动重启"));
    return;
  }
  closeTranslationCredentialsModal();
  await refreshStatus();
}

return {openTranslationConfigModal, closeTranslationConfigModal, openTranslationCredentialsModal, closeTranslationCredentialsModal, saveTranslationConfig};
}
