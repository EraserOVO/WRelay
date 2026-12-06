function createScheduledList({getWorkspaceEpoch, getSavePending, activeScheduledMessageGroup, resolveScheduledMessageTarget, renderScheduledMessageWorkspace, saveScheduledMessageGroups, showScheduledMessageCardPreview, closeScheduledMessageCardPreview, showAlert, openScheduledMessageEditor, scheduledMessageAttachment, showConfirmDlg, saveScheduledMessageRows}) {
function initScheduledList() {
  const messageList = document.getElementById("scheduledGroupMessageList");
  const targetForRow = function (control) {
    const row = control?.closest("tr[data-id]");
    return row && {groupId: messageList.dataset.groupId, messageId: row.dataset.id, epoch: getWorkspaceEpoch()};
  };
  const allEnabled = document.getElementById("scheduledMessageAllEnabled");
  if (allEnabled) allEnabled.addEventListener("change", async function () {
    const group = activeScheduledMessageGroup();
    if (!group) return;
    (group.messages || []).forEach(function (message) { message.enabled = allEnabled.checked; });
    renderScheduledMessageWorkspace();
    await saveScheduledMessageGroups();
  });
  if (messageList) messageList.addEventListener("change", async function (event) {
    const checkbox = event.target.closest(".scheduled-message-enabled");
    const target = resolveScheduledMessageTarget(targetForRow(checkbox));
    if (!target) return;
    target.group.messages[target.index].enabled = checkbox.checked;
    renderScheduledMessageWorkspace();
    await saveScheduledMessageGroups();
  });
  if (messageList) messageList.addEventListener("pointerover", function (event) {
    const button = event.target.closest(".scheduled-group-message-preview");
    const related = event.relatedTarget;
    if (!button || button.disabled || (related && related.nodeType && button.contains(related))) return;
    void showScheduledMessageCardPreview(button);
  });
  if (messageList) messageList.addEventListener("pointerout", function (event) {
    const button = event.target.closest(".scheduled-group-message-preview");
    const related = event.relatedTarget;
    if (!button || (related && related.nodeType && button.contains(related))) return;
    closeScheduledMessageCardPreview();
  });
  if (messageList) messageList.addEventListener("focusin", function (event) {
    const button = event.target.closest(".scheduled-group-message-preview");
    if (button && !button.disabled) void showScheduledMessageCardPreview(button);
  });
  if (messageList) messageList.addEventListener("focusout", function (event) {
    const button = event.target.closest(".scheduled-group-message-preview");
    const related = event.relatedTarget;
    if (!button || (related && related.nodeType && button.contains(related))) return;
    closeScheduledMessageCardPreview();
  });
  if (messageList) messageList.addEventListener("click", function (event) {
    const action = event.target.closest(".scheduled-group-message-edit, .scheduled-group-message-remove");
    if (!action || getSavePending()) return;
    const target = targetForRow(action);
    const resolved = resolveScheduledMessageTarget(target);
    if (!resolved) {
      showAlert(window.wrelayT("定时消息"), window.wrelayT("无法定位这条消息，请刷新后重试。"));
      return;
    }
    if (action.classList.contains("scheduled-group-message-edit")) {
      openScheduledMessageEditor(target);
      return;
    }
    const message = resolved.group.messages[resolved.index];
    const label = String(message.content || scheduledMessageAttachment(message)?.name || "附件消息").trim().slice(0, 60);
    showConfirmDlg(window.wrelayT("删除定时消息"), window.wrelayT("删除「") + label + window.wrelayT("」？保存后生效。"), async function () {
      if (getSavePending()) return;
      const current = resolveScheduledMessageTarget(target);
      if (!current) {
        showAlert("删除失败", "这条消息或消息组已变化，请刷新后重试。");
        return;
      }
      const messages = current.group.messages.slice();
      messages.splice(current.index, 1);
      await saveScheduledMessageRows(current.group, messages);
    }, "删除");
  });
  const targetList = document.getElementById("scheduledGroupTargetList");
  if (targetList) targetList.addEventListener("click", function (event) {
    const remove = event.target.closest(".scheduled-group-target-remove");
    if (!remove) return;
    const group = activeScheduledMessageGroup();
    if (!group || group.target_mode !== "groups") return;
    group.target_groups = (group.target_groups || []).filter(function (id) { return String(id) !== String(remove.dataset.targetOpenid); });
    group.disabled_target_groups = (group.disabled_target_groups || []).map(String).filter(function (id) { return id !== String(remove.dataset.targetOpenid); });
    renderScheduledMessageWorkspace();
    saveScheduledMessageGroups();
  });
}
return {initScheduledList};
}
