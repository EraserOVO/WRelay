function createScheduledInteractions({getUploadPending, setDraft, getWorkspaceEpoch, activeScheduledMessageGroup, openScheduledMessageEditor,
  initScheduledGroups, initScheduledList, openScheduledWeekdayPicker, openScheduledDatePicker, readScheduledMessageEditor,
  openScheduledTargetPicker, renderScheduledMessageEditor, openScheduledImagePreview, closeScheduledImagePreview,
  closeAllScheduledDatePickers, closeScheduledDatePicker, closeScheduledWeekdayPicker, updateScheduledMessageTargetVisibility,
  handleScheduledEntryChange, confirmScheduledMessageEditor, SCHEDULED_TARGET_MODES}) {
function initScheduledPickers() {
  const editButton = document.getElementById("btnScheduledMessageEdit");
  if (editButton) {
    editButton.addEventListener("click", function () {
      const group = activeScheduledMessageGroup();
      if (group) openScheduledMessageEditor({groupId: String(group.id), messageId: null, epoch: getWorkspaceEpoch()});
    });
  }
  initScheduledGroups();
  initScheduledList();
  document.getElementById("scheduledMessageEntries").addEventListener("click", function (event) {
    if (getUploadPending()) return;
    const weekdayTrigger = event.target.closest(".scheduled-message-weekday-trigger");
    if (weekdayTrigger) {
      event.preventDefault();
      event.stopPropagation();
      openScheduledWeekdayPicker(weekdayTrigger.closest(".scheduled-message-weekday-picker"));
      return;
    }
    const pickerTrigger = event.target.closest(".scheduled-date-picker-trigger");
    if (pickerTrigger) {
      event.preventDefault();
      event.stopPropagation();
      openScheduledDatePicker(pickerTrigger.closest(".scheduled-date-picker"));
      return;
    }
    const manage = event.target.closest(".scheduled-message-target-manage");
    if (manage) {
      const entry = manage.closest(".scheduled-message-entry");
      const index = entry ? Number(entry.dataset.index) : -1;
      if (index < 0) return;
      const draft = readScheduledMessageEditor();
      setDraft(draft);
      openScheduledTargetPicker(index);
      return;
    }
    const imagePick = event.target.closest(".scheduled-message-image-pick");
    if (imagePick) {
      const entry = imagePick.closest(".scheduled-message-entry");
      const input = entry && entry.querySelector('[data-field="media_file_input"]');
      if (input) input.click();
      return;
    }
    const imageRemove = event.target.closest(".scheduled-message-image-remove");
    if (imageRemove) {
      const entry = imageRemove.closest(".scheduled-message-entry");
      if (!entry) return;
      const draft = readScheduledMessageEditor();
      setDraft(draft);
      const message = draft[Number(entry.dataset.index)];
      if (message) {
        message.image_data = "";
        message.image_name = "";
        message.attachment_id = "";
        message.attachment_type = "";
        message.attachment_mime = "";
        message.attachment_name = "";
        message.attachment_size = 0;
        renderScheduledMessageEditor();
      }
      return;
    }
  });
  const scheduledEntries = document.getElementById("scheduledMessageEntries");
  scheduledEntries.addEventListener("pointerover", function (event) {
    const name = event.target.closest(".scheduled-message-image-name.has-image");
    if (!name || name.contains(event.relatedTarget)) return;
    openScheduledImagePreview(name);
  });
  scheduledEntries.addEventListener("pointerout", function (event) {
    const name = event.target.closest(".scheduled-message-image-name.has-image");
    if (!name || name.contains(event.relatedTarget)) return;
    const preview = document.querySelector(".scheduled-message-image-preview");
    if (!preview || !preview.contains(event.relatedTarget)) closeScheduledImagePreview();
  });
  scheduledEntries.addEventListener("focusin", function (event) {
    const name = event.target.closest(".scheduled-message-image-name.has-image");
    if (name) openScheduledImagePreview(name);
  });
  scheduledEntries.addEventListener("focusout", function (event) {
    const name = event.target.closest(".scheduled-message-image-name.has-image");
    if (name && !name.contains(event.relatedTarget)) closeScheduledImagePreview();
  });
  document.addEventListener("pointerdown", function (event) {
    if (event.target.closest(".scheduled-date-picker-trigger, .scheduled-date-picker-popover, .scheduled-message-weekday-trigger, .scheduled-message-weekday-popover")) return;
    closeAllScheduledDatePickers();
    closeScheduledImagePreview();
  });
  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    const picker = document.querySelector(".scheduled-date-picker.is-open, .scheduled-message-weekday-picker.is-open");
    if (!picker) {
      closeScheduledImagePreview();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (picker.matches(".scheduled-date-picker")) {
      closeScheduledDatePicker(picker);
      picker.querySelector(".scheduled-date-picker-trigger")?.focus();
    } else {
      closeScheduledWeekdayPicker(picker);
      picker.querySelector(".scheduled-message-weekday-trigger")?.focus();
    }
  });
  window.addEventListener("resize", function () {
    closeAllScheduledDatePickers();
    closeScheduledImagePreview();
  });
  document.getElementById("scheduledMessageEntries").addEventListener("change", function (event) {
    if (event.target.dataset.field !== "target_mode") return;
    const entry = event.target.closest(".scheduled-message-entry");
    if (!entry) return;
    const draft = readScheduledMessageEditor();
    setDraft(draft);
    const message = draft[Number(entry.dataset.index)];
    if (message) {
      message.target_mode = SCHEDULED_TARGET_MODES.includes(event.target.value)
        ? event.target.value : "groups";
      updateScheduledMessageTargetVisibility(entry, message);
    }
  });
  document.getElementById("scheduledMessageEntries").addEventListener("change", handleScheduledEntryChange);
  document.getElementById("scheduledMessageContentConfirm").addEventListener("click", confirmScheduledMessageEditor);
}

return {initScheduledPickers};
}
