function createAiProfileEditor({getSettings, getWorkspaceEpoch, aiProfilesForDisplay, currentAiProfileId, renderAiModelPriorityList, showConfirmDlg}) {
let aiProfileDraft = null;
function getAiProfileDraft() { return aiProfileDraft; }
function setAiProfileDraft(value) { aiProfileDraft = value; }
function cloneAiProfileDraft() {
  const profiles = aiProfilesForDisplay().map(function (profile) { return Object.assign({}, profile); });
  const active = currentAiProfileId();
  const profileIds = profiles.map(function (profile) { return String(profile.id || ""); });
  let priority = Array.isArray(getSettings() && getSettings().ai_profile_priority)
    ? getSettings().ai_profile_priority.map(String).filter(function (id, index, ids) {
      return profileIds.includes(id) && ids.indexOf(id) === index;
    })
    : [];
  if (!priority.length) {
    if (profileIds.includes(active)) priority.push(active);
    profileIds.forEach(function (id) { if (!priority.includes(id)) priority.push(id); });
  } else {
    profileIds.forEach(function (id) { if (!priority.includes(id)) priority.push(id); });
  }
  const apiKeys = {};
  profiles.forEach(function (profile) {
    // 旧版误把密钥填进 api_key_env 时，迁移到临时密码框并恢复合法变量名；
    // 密钥只在当前页面内存中保留，保存时写入 .env.prod。
    if (profile.api_key_env && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(String(profile.api_key_env))) {
      apiKeys[String(profile.id)] = String(profile.api_key_env);
      profile.api_key_env = "WRELAY_AI_API_KEY";
    }
  });
  return {profiles: profiles, active: active, priority: priority, apiKeys: apiKeys};
}

function activeAiDraftProfile() {
  if (!getAiProfileDraft()) return null;
  return getAiProfileDraft().profiles.find(function (profile) {
    return String(profile.id) === String(getAiProfileDraft().active);
  }) || null;
}

function renderAiProfileEditor() {
  if (!getAiProfileDraft()) return;
  const profile = activeAiDraftProfile();
  const summary = document.getElementById("aiProfileEditorSummary");
  if (!summary || !profile) return;
  summary.textContent = window.wrelayT("配置详情：") + (profile.name || profile.id || window.wrelayT("当前配置")) + (profile.model ? " · " + profile.model : "");
  document.getElementById("aiProfileName").value = profile.name || "";
  document.getElementById("aiBaseUrl").value = profile.base_url || "";
  document.getElementById("aiModel").value = profile.model || "";
  document.getElementById("aiApiKeyEnv").value = profile.api_key_env || "WRELAY_AI_API_KEY";
  document.getElementById("aiApiKey").value = (getAiProfileDraft().apiKeys || {})[String(profile.id)] || "";
  document.getElementById("aiProfileDelete").disabled = getAiProfileDraft().profiles.length <= 1;
  document.getElementById("aiApiTestStatus").textContent = "";
  renderAiModelPriorityList();
}

function captureAiApiKeyDraft() {
  const profile = activeAiDraftProfile();
  const input = document.getElementById("aiApiKey");
  if (!profile || !input || !getAiProfileDraft()) return;
  getAiProfileDraft().apiKeys = getAiProfileDraft().apiKeys || {};
  const id = String(profile.id);
  const previous = getAiProfileDraft().apiKeys[id] || "";
  if (previous !== input.value && profile.last_test) {
    profile.last_test = null;
    profile.last_tested_model = "";
  }
  getAiProfileDraft().apiKeys[id] = input.value;
}

function captureAiProfileEditorFields(profile) {
  if (!profile) return;
  const changed = profile.base_url !== document.getElementById("aiBaseUrl").value.trim() ||
    profile.model !== document.getElementById("aiModel").value.trim() ||
    profile.api_key_env !== document.getElementById("aiApiKeyEnv").value.trim();
  profile.name = document.getElementById("aiProfileName").value.trim();
  profile.base_url = document.getElementById("aiBaseUrl").value.trim();
  profile.model = document.getElementById("aiModel").value.trim();
  profile.api_key_env = document.getElementById("aiApiKeyEnv").value.trim();
  captureAiApiKeyDraft();
  if (changed) {
    profile.last_test = null;
    profile.last_tested_model = "";
  }
  renderAiModelPriorityList();
}

function addAiProfile() {
    if (!getAiProfileDraft()) setAiProfileDraft(cloneAiProfileDraft());
    captureAiProfileEditorFields(activeAiDraftProfile());
    const source = activeAiDraftProfile() || {};
    const id = "ai_" + Date.now();
    getAiProfileDraft().profiles.push({
      id: id,
      name: "新 AI 配置",
      base_url: source.base_url || "",
      model: source.model || "",
      api_key_env: source.api_key_env || "WRELAY_AI_API_KEY",
      timeout_seconds: Number(source.timeout_seconds) > 0 ? source.timeout_seconds : 25,
      max_output_tokens: Number(source.max_output_tokens) > 0 ? source.max_output_tokens : 800,
    });
    getAiProfileDraft().priority.push(id);
    getAiProfileDraft().apiKeys = getAiProfileDraft().apiKeys || {};
    getAiProfileDraft().apiKeys[id] = "";
    getAiProfileDraft().last_batch_test = null;
    getAiProfileDraft().active = id;
    renderAiProfileEditor();
    const editorDetails = document.getElementById("aiProfileEditorDetails");
    if (editorDetails) editorDetails.open = true;
}
function deleteAiProfile() {
    if (!getAiProfileDraft() || getAiProfileDraft().profiles.length <= 1) return;
    const draft = getAiProfileDraft();
    const epoch = getWorkspaceEpoch();
    const targetId = String(draft.active);
    const target = draft.profiles.find(profile => String(profile.id) === targetId);
    if (!target) return;
    showConfirmDlg(window.wrelayT("删除翻译配置"), window.wrelayT("删除当前翻译配置及其密钥草稿？保存后生效。"), function () {
      if (getAiProfileDraft() !== draft || getWorkspaceEpoch() !== epoch || String(draft.active) !== targetId || draft.profiles.length <= 1) return;
      const index = draft.profiles.indexOf(target);
      if (index < 0) return;
      draft.profiles.splice(index, 1);
      getAiProfileDraft().priority = getAiProfileDraft().priority.filter(function (id) {
        return String(id) !== String(getAiProfileDraft().active);
      });
      if (getAiProfileDraft().apiKeys) delete getAiProfileDraft().apiKeys[String(getAiProfileDraft().active)];
      getAiProfileDraft().last_batch_test = null;
      getAiProfileDraft().active = String((getAiProfileDraft().profiles[Math.max(0, index - 1)] || getAiProfileDraft().profiles[0]).id);
      renderAiProfileEditor();
    }, "删除");
}
function canHandleAiProfileButton(button) { return button.id === "aiProfileAdd" || button.id === "aiProfileDelete"; }
function handleAiProfileButton(button) {
  if (button.id === "aiProfileAdd") addAiProfile();
  else if (button.id === "aiProfileDelete") deleteAiProfile();
}
return {getAiProfileDraft, setAiProfileDraft, cloneAiProfileDraft, activeAiDraftProfile, renderAiProfileEditor, captureAiApiKeyDraft, captureAiProfileEditorFields, addAiProfile, deleteAiProfile, canHandleAiProfileButton, handleAiProfileButton};
}
