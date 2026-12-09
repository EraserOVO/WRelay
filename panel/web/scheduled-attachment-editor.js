function createScheduledAttachmentEditor({getUploadPending, setUploadPending, getDraft, setDraft, getEditorTarget, readScheduledMessageEditor, resolveScheduledMessageTarget, scheduledAttachmentBytesExcept, uploadScheduledMessageAttachment, renderScheduledMessageEditor, showAlert, updateScheduledWeekdayPickerDisplay, updateScheduledMessageEntryVisibility}) {
async function handleScheduledEntryChange(event) {
    const entry = event.target.closest(".scheduled-message-entry");
    if (entry && event.target.dataset.field === "media_file_input") {
      if (getUploadPending()) {
        event.target.value = "";
        return;
      }
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      const extension = String(file.name || "").split(".").pop().toLowerCase();
      const allowedExtensions = ["png", "jpg", "jpeg", "gif", "webp", "mp4", "webm", "mp3", "wav", "ogg", "m4a"];
      if (!allowedExtensions.includes(extension)) {
        showAlert(window.wrelayT("定时消息"), window.wrelayT("支持 PNG、JPEG、GIF、WebP 图片，MP4、WebM 视频，以及 MP3、WAV、OGG、M4A 音频"));
        event.target.value = "";
        return;
      }
      if (file.size <= 0 || file.size > 30 * 1024 * 1024) {
        showAlert(window.wrelayT("定时消息"), window.wrelayT("单个媒体文件大小必须大于 0 且不超过 30 MiB"));
        event.target.value = "";
        return;
      }
      setDraft(readScheduledMessageEditor());
      const index = Number(entry.dataset.index);
      const target = getEditorTarget();
      const resolved = resolveScheduledMessageTarget(target);
      if (!resolved) {
        showAlert(window.wrelayT("定时消息"), window.wrelayT("这条消息或消息组已变化，请重新打开编辑窗口。"));
        event.target.value = "";
        return;
      }
      const usedByOthers = scheduledAttachmentBytesExcept(target.copy ? {group: resolved.group, index: -1} : resolved);
      if (usedByOthers + file.size > 30 * 1024 * 1024) {
        showAlert(window.wrelayT("定时消息"), window.wrelayT("所有定时消息附件合计不能超过 30 MiB"));
        event.target.value = "";
        return;
      }
      setUploadPending(true);
      try {
        const response = await uploadScheduledMessageAttachment(file);
        if (getEditorTarget() !== target || !resolveScheduledMessageTarget(target)) return;
        setDraft(readScheduledMessageEditor());
        const latest = getDraft()[index];
        Object.assign(latest, response.attachment, {image_data: "", image_name: ""});
        renderScheduledMessageEditor();
      } catch (error) {
        if (getEditorTarget() === target && resolveScheduledMessageTarget(target)) {
          setDraft(readScheduledMessageEditor());
          showAlert(window.wrelayT("定时消息"), error && error.message ? error.message : window.wrelayT("附件上传失败，请重新选择"));
        }
      } finally {
        setUploadPending(false);
        event.target.value = "";
      }
      return;
    }
    if (entry && event.target.dataset.field === "weekday") {
      updateScheduledWeekdayPickerDisplay(entry.querySelector(".scheduled-message-weekday-picker"));
    }
    if (entry && (event.target.dataset.field === "schedule_type" || event.target.dataset.field === "calendar_type")) {
      updateScheduledMessageEntryVisibility(entry);
    }
  }
return {handleScheduledEntryChange};
}
