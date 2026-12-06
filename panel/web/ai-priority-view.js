function createTranslationRuntime({currentQQBotId, onChange}) {
  let latest = {};
  function update(status) {
    const health = (status && status.health) || {};
    const runtime = currentQQBotId() ? ((health.translation_by_bot || {})[currentQQBotId()] || {}) : (health.translation || {});
    const next = runtime && typeof runtime === "object" ? Object.assign({}, runtime) : {};
    const key = value => [value.provider, value.profile, value.model, value.at].join("|");
    const changed = key(latest) !== key(next);
    latest = next;
    if (changed) onChange();
  }
  return {get: () => latest, update};
}

function createAiPriorityView({getAiProfileDraft, getTranslationRuntime, renderAiTestDiagnostic, escapeHtml, SVG_GRIP, captureAiProfileEditorFields, activeAiDraftProfile, renderAiProfileEditor}) {
function renderAiModelPriorityList() {
  const summary = document.querySelector("#aiModelPriorityMenu > summary");
  const list = document.getElementById("aiModelPriorityList");
  if (!summary || !list || !getAiProfileDraft()) return;
  const profilesById = new Map(getAiProfileDraft().profiles.map(function (profile) {
    return [String(profile.id), profile];
  }));
  const profileIds = getAiProfileDraft().profiles.map(function (profile) { return String(profile.id); });
  const priority = Array.isArray(getAiProfileDraft().priority) ? getAiProfileDraft().priority : [];
  const orderedIds = priority.filter(function (id, index) {
    return profilesById.has(String(id)) && priority.indexOf(id) === index;
  }).map(String);
  profileIds.forEach(function (id) { if (!orderedIds.includes(id)) orderedIds.push(id); });
  getAiProfileDraft().priority = orderedIds;

  let successCount = 0;
  let failureCount = 0;
  getAiProfileDraft().profiles.forEach(function (profile) {
    const test = profile.last_test;
    if (test && test.ok === true) successCount += 1;
    else if (test && test.ok === false) failureCount += 1;
    else if (!test && profile.last_tested_model && profile.last_tested_model === profile.model) successCount += 1;
  });
  summary.textContent = window.wrelayT("模型优先级（可用 ") + successCount + window.wrelayT(" · 失败 ") + failureCount + window.wrelayT(" · 共 ") + profileIds.length + "）";
  if (!orderedIds.length) {
    list.innerHTML = window.wrelayMarkup('<div class="ai-model-priority-empty">尚未添加 AI 模型配置。</div>');
    return;
  }

  list.innerHTML = orderedIds.map(function (id, index) {
    const profile = profilesById.get(id);
    if (!profile) return "";
    const legacyTest = profile.last_tested_model && profile.last_tested_model === profile.model
      ? {ok: true, model: profile.last_tested_model, message: "历史检测成功"}
      : null;
    const test = profile.last_test || legacyTest;
    const state = test && test.ok === true ? "ok" : (test && test.ok === false ? "failed" : "unknown");
    const isWorking = getTranslationRuntime().provider === "ai" &&
      String(getTranslationRuntime().model || "") === String(profile.model || "") &&
      (!getTranslationRuntime().profile || String(getTranslationRuntime().profile) === String(profile.name || ""));
    const displayState = isWorking ? "working" : state;
    const statusText = isWorking ? "工作中" : (state === "ok" ? "可用" : (state === "failed" ? "不可用" : "未检测"));
    const statusDetail = isWorking ? "最近一次真实翻译成功使用此模型" : (test ? renderAiTestDiagnostic(profile, test) : "检测后显示此模型状态");
    const orderLabel = index === 0 ? "首选" : "备用 " + index;
    const selected = String(id) === String(getAiProfileDraft().active);
    return '<div class="ai-model-priority-row' + (selected ? ' selected' : '') + '" data-profile-id="' + escapeHtml(id) + '" role="listitem" tabindex="0" aria-current="' + (selected ? 'true' : 'false') + '" title="点击选择并编辑此配置">' +
      window.wrelayMarkup('<button class="ai-model-priority-handle" type="button" draggable="true" title="拖动调整模型优先级" aria-label="拖动调整模型优先级">') + SVG_GRIP + '</button>' +
      '<span class="ai-model-priority-rank">' + orderLabel + '</span>' +
      '<div class="ai-model-priority-copy"><strong>' + escapeHtml(String(profile.model || "未填写模型")) + '</strong>' +
        '<small>' + escapeHtml(String(profile.name || profile.id)) + '</small></div>' +
      '<span class="ai-model-priority-status ' + displayState + '" title="' + escapeHtml(statusDetail) + '">' +
        '<span class="ai-model-priority-status-line"><i aria-hidden="true"></i><span>' + statusText + '</span></span>' +
        '<small>' + statusDetail + '</small></span></div>';
  }).join("");

  if (list.dataset.dragHandlersAttached === "1") return;
  list.dataset.dragHandlersAttached = "1";
  function selectProfileRow(row) {
    if (!row || !getAiProfileDraft()) return;
    const profileId = String(row.dataset.profileId || "");
    if (!getAiProfileDraft().profiles.some(function (profile) { return String(profile.id) === profileId; })) return;
    captureAiProfileEditorFields(activeAiDraftProfile());
    getAiProfileDraft().active = profileId;
    const editorDetails = document.getElementById("aiProfileEditorDetails");
    if (editorDetails) editorDetails.open = true;
    renderAiProfileEditor();
  }
  list.addEventListener("click", function (event) {
    if (event.target.closest(".ai-model-priority-handle")) return;
    if (Date.now() <= Number(list.dataset.suppressRowClickUntil || 0)) return;
    selectProfileRow(event.target.closest(".ai-model-priority-row"));
  });
  list.addEventListener("keydown", function (event) {
    if (event.target.closest(".ai-model-priority-handle")) return;
    if (event.key !== "Enter" && event.key !== " ") return;
    const row = event.target.closest(".ai-model-priority-row");
    if (!row) return;
    event.preventDefault();
    selectProfileRow(row);
  });
  list.addEventListener("dragstart", function (event) {
    const handle = event.target.closest(".ai-model-priority-handle");
    const row = handle && handle.closest(".ai-model-priority-row");
    if (!row) { event.preventDefault(); return; }
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", row.dataset.profileId || "");
    row.classList.add("dragging");
  });
  list.addEventListener("dragover", function (event) {
    const row = event.target.closest(".ai-model-priority-row");
    if (!row) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    list.querySelectorAll(".ai-model-priority-row").forEach(function (item) {
      item.classList.remove("drop-before", "drop-after");
    });
    const rect = row.getBoundingClientRect();
    row.classList.add(event.clientY < rect.top + rect.height / 2 ? "drop-before" : "drop-after");
  });
  list.addEventListener("drop", function (event) {
    const row = event.target.closest(".ai-model-priority-row");
    const fromId = event.dataTransfer.getData("text/plain");
    if (!row || !fromId || !getAiProfileDraft()) return;
    event.preventDefault();
    const targetId = row.dataset.profileId || "";
    const fromIndex = getAiProfileDraft().priority.indexOf(fromId);
    if (fromIndex < 0 || fromId === targetId) return;
    const rect = row.getBoundingClientRect();
    const insertBefore = event.clientY < rect.top + rect.height / 2;
    const reordered = getAiProfileDraft().priority.slice();
    reordered.splice(fromIndex, 1);
    let targetIndex = reordered.indexOf(targetId);
    if (!insertBefore) targetIndex += 1;
    reordered.splice(targetIndex, 0, fromId);
    getAiProfileDraft().priority = reordered;
    renderAiModelPriorityList();
  });
  list.addEventListener("dragend", function () {
    list.querySelectorAll(".ai-model-priority-row").forEach(function (item) {
      item.classList.remove("dragging", "drop-before", "drop-after");
    });
    list.dataset.suppressRowClickUntil = String(Date.now() + 500);
  });
}

return {renderAiModelPriorityList};
}
