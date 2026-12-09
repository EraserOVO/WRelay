function createScheduledEditor({getEditorTarget, setEditorTarget, setDraft, getSavePending, setSavePending, getUploadPending, getWorkspaceEpoch, getSettings, resolveScheduledMessageTarget, newScheduledMessage, renderScheduledMessageEditor, readScheduledMessageEditor, closeScheduledImagePreview, saveScheduledMessageGroups, renderScheduledMessageWorkspace, showAlert, scheduledMessageAttachment, scheduledAttachmentBytesExcept, scheduledMessageAttachmentBytes}) {
function openScheduledMessageEditor(target) {
  const modal = document.getElementById("scheduledMessageContentModal");
  const resolved = resolveScheduledMessageTarget(target);
  if (!modal || !resolved || getSavePending()) return;
  setEditorTarget(target);
  const source = resolved.index < 0 ? newScheduledMessage() : {...resolved.group.messages[resolved.index]};
  if (target.copy) Object.assign(source, {id: newScheduledMessage().id, enabled: false, completed_at: "", execution_status: ""});
  setDraft([source]);
  const heading = document.querySelector("#scheduledMessageContentTitle span");
  if (heading) heading.textContent = window.wrelayT(target.copy ? "复制定时消息" : "编辑定时消息");
  renderScheduledMessageEditor();
  modal.style.display = "flex";
  const first = document.querySelector(".scheduled-message-entry-content");
  if (first) first.focus();
}

function closeScheduledMessageEditor() {
  setEditorTarget(null);
  setDraft(null);
  closeScheduledImagePreview();
  document.getElementById("scheduledMessageContentModal").style.display = "none";
}

async function saveScheduledMessageRows(group, updatedMessages) {
  const epoch = getWorkspaceEpoch();
  const originalMessages = group.messages;
  const originalSettings = getSettings();
  const originalConfig = getSettings().scheduled_message;
  group.messages = updatedMessages;
  setSavePending(true);
  let saved = false;
  try {
    saved = await saveScheduledMessageGroups();
    return saved;
  } finally {
    if (!saved) {
      group.messages = originalMessages;
      if (getSettings() === originalSettings) getSettings().scheduled_message = originalConfig;
      if (epoch === getWorkspaceEpoch()) renderScheduledMessageWorkspace();
    }
    setSavePending(false);
  }
}

async function confirmScheduledMessageEditor() {
  if (getSavePending()) return;
  if (getUploadPending()) {
    showAlert(window.wrelayT("定时消息"), window.wrelayT("请等待附件上传完成后再保存"));
    return;
  }
  const target = getEditorTarget();
  const resolved = resolveScheduledMessageTarget(target);
  if (!resolved) {
    showAlert(window.wrelayT("保存失败"), window.wrelayT("这条消息或消息组已变化，请重新打开编辑窗口。"));
    return;
  }
  const [message] = readScheduledMessageEditor();
  if (!message) return;
  const group = resolved.group;
  const targetIndex = target.copy ? -1 : resolved.index;
  const previous = group.messages?.[targetIndex];
  if (previous) {
    message.enabled = previous.enabled !== false;
    if (previous.schedule_type === "once" && message.schedule_type === "once" && previous.once_at === message.once_at) {
      message.completed_at = previous.completed_at || "";
      message.execution_status = previous.execution_status || "";
    }
  }
  if (!message.content.trim() && !scheduledMessageAttachment(message)) {
    showAlert(window.wrelayT("定时消息"), window.wrelayT("请填写正文或添加附件"));
    return;
  }
  if (scheduledAttachmentBytesExcept({group, index: targetIndex}) + scheduledMessageAttachmentBytes(message) > 30 * 1024 * 1024) {
    showAlert(window.wrelayT("定时消息"), window.wrelayT("所有定时消息附件合计不能超过 30 MiB"));
    return;
  }
  if (message.schedule_type === "interval" && !message.interval_days && !message.interval_hours && !message.interval_minutes) {
    showAlert(window.wrelayT("定时消息"), window.wrelayT("发送间隔至少需要 1 分钟"));
    return;
  }
  if (message.schedule_type === "once") {
    const selectedAt = new Date(message.once_at);
    if (!message.once_at || Number.isNaN(selectedAt.getTime())) {
      showAlert(window.wrelayT("定时消息"), window.wrelayT("请选择有效的发送时间"));
      return;
    }
    if (!message.completed_at && selectedAt <= new Date()) {
      showAlert(window.wrelayT("定时消息"), window.wrelayT("发送时间必须晚于当前时间"));
      return;
    }
  }
  if (message.schedule_type === "calendar" && message.calendar_type === "weekly" && !message.weekdays.length) {
    showAlert(window.wrelayT("定时消息"), window.wrelayT("至少选择一个星期"));
    return;
  }
  if (message.schedule_type === "calendar" && message.calendar_type === "yearly" &&
      message.day > new Date(2000, message.month, 0).getDate()) {
    showAlert(window.wrelayT("定时消息"), window.wrelayT("年度日期不存在，请选择该月的有效日期"));
    return;
  }
  const updatedMessages = (group.messages || []).slice();
  if (message.enabled !== false && hasEnabledScheduledDuplicate(updatedMessages, message, targetIndex)) {
    showAlert(window.wrelayT("定时消息"), window.wrelayT("内容和发送计划相同的定时消息不能同时启用。"));
    return;
  }
  if (targetIndex < 0) updatedMessages.push(message);
  else updatedMessages[targetIndex] = message;
  const saved = await saveScheduledMessageRows(group, updatedMessages);
  if (saved && getEditorTarget() === target) closeScheduledMessageEditor();
}

return {openScheduledMessageEditor, closeScheduledMessageEditor, saveScheduledMessageRows, confirmScheduledMessageEditor};
}
