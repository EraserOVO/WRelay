function createAiTesting({getSettings, setSettings, getAiProfileDraft, getWorkspaceEpoch, jpost, aiProfileTestPayload, recordAiTestResult, activeAiDraftProfile, captureAiProfileEditorFields, renderAiModelPriorityList}) {
function snapshot() { return {draft: getAiProfileDraft(), epoch: getWorkspaceEpoch(), settings: getSettings()}; }
function isCurrent(state) { return state.draft === getAiProfileDraft() && state.epoch === getWorkspaceEpoch() && state.settings === getSettings(); }
async function persistAiTestRecord(profile, state = snapshot()) {
  if (!isCurrent(state)) return false;
  if (!profile || !profile.last_test) return false;
  const draftKey = getAiProfileDraft() && getAiProfileDraft().apiKeys
    ? String(getAiProfileDraft().apiKeys[String(profile.id)] || "").trim()
    : "";
  if (draftKey) return false;
  const savedProfiles = Array.isArray(getSettings() && getSettings().ai_profiles) ? getSettings().ai_profiles : [];
  const savedProfile = savedProfiles.find(function (item) {
    return item && String(item.id || "") === String(profile.id || "");
  });
  const legacyAi = getSettings() && getSettings().ai && typeof getSettings().ai === "object" ? getSettings().ai : {};
  const matchesSavedConfig = savedProfile
    ? String(savedProfile.model || "") === String(profile.model || "") &&
      String(savedProfile.base_url || "") === String(profile.base_url || "") &&
      String(savedProfile.api_key_env || "") === String(profile.api_key_env || "")
    : String(profile.id || "") === "default" && !savedProfiles.length &&
      String(legacyAi.model || "") === String(profile.model || "") &&
      String(legacyAi.base_url || "") === String(profile.base_url || "") &&
      String(legacyAi.api_key_env || "WRELAY_AI_API_KEY") === String(profile.api_key_env || "");
  if (!matchesSavedConfig) return false;
  try {
    const result = await jpost("/api/translation/ai-test-record", {
      profile_id: String(profile.id || ""),
      record: profile.last_test,
    });
    if (!isCurrent(state) || !result || !result.ok) return false;

    // 检测记录单独保存后，同步当前页面的 getSettings()。否则关闭弹窗再打开时，
    // cloneAiProfileDraft() 会从保存前的旧内存快照复制，误显示为“尚未检测”。
    setSettings(getSettings() || {});
    if (!Array.isArray(getSettings().ai_profiles)) getSettings().ai_profiles = [];
    let updatedProfile = getSettings().ai_profiles.find(function (item) {
      return item && String(item.id || "") === String(profile.id || "");
    });
    if (!updatedProfile && String(profile.id || "") === "default" && !getSettings().ai_profiles.length) {
      updatedProfile = Object.assign({}, profile);
      getSettings().ai_profiles.push(updatedProfile);
      getSettings().ai_active_profile = getSettings().ai_active_profile || "default";
    }
    if (updatedProfile) {
      updatedProfile.last_test = Object.assign({}, profile.last_test);
      if (profile.last_test.ok) updatedProfile.last_tested_model = profile.last_test.model || "";
    }
    return true;
  } catch (err) {
    return false;
  }
}

async function testAiProfile(profile, state = snapshot()) {
  try {
    const result = await jpost("/api/translation/ai-test", aiProfileTestPayload(profile));
    if (!isCurrent(state)) return {result, stale: true};
    const message = recordAiTestResult(profile, result, "检测失败");
    const persisted = await persistAiTestRecord(profile, state);
    return {result: result, message: message, persisted: persisted};
  } catch (err) {
    const result = {ok: false, msg: "检测请求失败"};
    if (!isCurrent(state)) return {result, stale: true};
    const message = recordAiTestResult(profile, result, "检测请求失败");
    const persisted = await persistAiTestRecord(profile, state);
    return {result: result, message: message, persisted: persisted};
  }
}

async function testAiApi() {
  const button = document.getElementById("aiApiTest");
  const allButton = document.getElementById("aiApiTestAll");
  const status = document.getElementById("aiApiTestStatus");
  const profile = activeAiDraftProfile();
  const state = snapshot();
  if (!button || !status || !profile) return;
  captureAiProfileEditorFields(profile);
  button.disabled = true;
  if (allButton) allButton.disabled = true;
  status.textContent = window.wrelayT("检测中…");
  const result = await testAiProfile(profile, state);
  if (isCurrent(state)) status.textContent = result.message;
  button.disabled = false;
  if (allButton) allButton.disabled = false;
}

async function testAllAiApis() {
  const button = document.getElementById("aiApiTestAll");
  const currentButton = document.getElementById("aiApiTest");
  const status = document.getElementById("aiApiTestStatus");
  if (!button || !status || !getAiProfileDraft()) return;
  const state = snapshot();
  captureAiProfileEditorFields(activeAiDraftProfile());
  button.disabled = true;
  if (currentButton) currentButton.disabled = true;
  const profilesById = new Map(getAiProfileDraft().profiles.map(function (profile) {
    return [String(profile.id), profile];
  }));
  const profiles = getAiProfileDraft().priority.map(function (id) { return profilesById.get(String(id)); })
    .filter(Boolean);
  let successCount = 0;
  for (let i = 0; i < profiles.length; i += 1) {
    status.textContent = window.wrelayT("正在检测全部 API（") + (i + 1) + "/" + profiles.length + "）…";
    const result = await testAiProfile(profiles[i], state);
    if (!isCurrent(state)) { button.disabled = false; if (currentButton) currentButton.disabled = false; return; }
    if (result.result && result.result.ok) successCount += 1;
  }
  getAiProfileDraft().last_batch_test = {
    success: successCount,
    total: profiles.length,
    at: Date.now(),
  };
  renderAiModelPriorityList();
  status.textContent = "";
  button.disabled = false;
  if (currentButton) currentButton.disabled = false;
}

function canHandleAiTestButton(button) { return button.id === "aiApiTest" || button.id === "aiApiTestAll"; }
async function handleAiTestButton(button) {
  if (button.id === "aiApiTest") await testAiApi();
  else if (button.id === "aiApiTestAll") await testAllAiApis();
}
return {persistAiTestRecord, testAiProfile, testAiApi, testAllAiApis, canHandleAiTestButton, handleAiTestButton};
}
