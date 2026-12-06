function createScheduledForm({getScheduledMessageDraft, mcIcon, SVG_TRASH, scheduledDatePickerMarkup, scheduledWeekdayPickerMarkup, closeScheduledWeekdayPicker, closeAllScheduledDatePickers, closeScheduledImagePreview, scheduledMessageAttachment, refreshScheduledDatePickerDisplays, updateScheduledWeekdayPickerDisplay}) {
function scheduledOptionMarkup(message, index) {
  const dayOptions = Array.from({length: 31}, function (_, index) { return index + 1; });
  return '<div class="scheduled-message-entry" data-index="' + index + '">' +
    '<div class="scheduled-message-entry-body">' +
    window.wrelayMarkup('<label class="scheduled-message-entry-title-label">消息标题') +
    '<input type="text" class="scheduled-message-entry-title" data-field="title" maxlength="200" autocomplete="off"></label>' +
    window.wrelayMarkup('<label class="scheduled-message-entry-label">消息正文') +
    '<textarea class="scheduled-message-entry-content" data-field="content" maxlength="20000"></textarea></label>' +
    '<div class="scheduled-message-image-row">' +
    '<input type="file" data-field="media_file_input" accept=".png,.jpg,.jpeg,.gif,.webp,.mp4,.webm,.mp3,.wav,.ogg,.m4a,image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm,audio/mpeg,audio/wav,audio/ogg,audio/mp4" hidden>' +
    window.wrelayMarkup('<button type="button" class="sec rowicon scheduled-message-image-pick" title="上传附件" aria-label="上传附件">') + mcIcon("upload", 16) + '</button>' +
    window.wrelayMarkup('<button type="button" class="sec rowicon scheduled-message-image-remove" title="移除附件" aria-label="移除附件" hidden>') + SVG_TRASH + '</button>' +
    '<span class="scheduled-message-image-name" data-message-index="' + index + '" tabindex="0"></span>' +
    '</div>' +
    '<div class="scheduled-message-timing-row">' +
    '<div class="scheduled-message-timing-mode">' +
    window.wrelayMarkup('<label>发送方式<select class="scheduled-message-entry-select" data-field="schedule_type">') +
    window.wrelayMarkup('<option value="interval">按间隔发送</option><option value="calendar">按日历发送</option><option value="once">按时点发送</option></select></label>') +
    '</div>' +
    '<div class="scheduled-message-interval-fields">' +
    window.wrelayMarkup('<label>基准日期时间') + scheduledDatePickerMarkup("anchor_at", "datetime", "选择基准日期和时间") + '</label>' +
    window.wrelayMarkup('<div class="scheduled-message-interval-row"><span>每隔</span>') +
    window.wrelayMarkup('<label><input type="number" data-field="interval_days" min="0" max="3650" step="1"> 日</label>') +
    window.wrelayMarkup('<label><input type="number" data-field="interval_hours" min="0" max="23" step="1"> 时</label>') +
    window.wrelayMarkup('<label><input type="number" data-field="interval_minutes" min="0" max="59" step="1"> 分</label></div>') +
    '</div>' +
    '<div class="scheduled-message-calendar-fields">' +
    window.wrelayMarkup('<label>日历周期<select class="scheduled-message-entry-select" data-field="calendar_type">') +
    window.wrelayMarkup('<option value="weekly">每周</option><option value="monthly">每月</option><option value="yearly">每年</option></select></label>') +
    window.wrelayMarkup('<div class="scheduled-message-calendar-panel scheduled-message-weekday-panel" data-calendar-type="weekly"><label>星期</label>') + scheduledWeekdayPickerMarkup() + '</div>' +
    '<div class="scheduled-message-calendar-panel" data-calendar-type="monthly">' +
    window.wrelayMarkup('<label>每月日期<select data-field="day_of_month">') + dayOptions.map(function (day) { return '<option value="' + day + '">' + day + window.wrelayMarkup(' 号</option>'); }).join("") + '</select></label></div>' +
    '<div class="scheduled-message-calendar-panel" data-calendar-type="yearly">' +
    window.wrelayMarkup('<label>月份<select data-field="month">') + Array.from({length: 12}, function (_, month) {
      return '<option value="' + (month + 1) + '">' + (month + 1) + window.wrelayMarkup(' 月</option>');
    }).join("") + '</select></label>' +
    window.wrelayMarkup('<label>日期<select data-field="day">') + dayOptions.map(function (day) { return '<option value="' + day + '">' + day + window.wrelayMarkup(' 日</option>'); }).join("") + '</select></label></div>' +
    window.wrelayMarkup('<label>发送时间') + scheduledDatePickerMarkup("send_time", "time", "选择发送时间") + '</label>' +
    '</div>' +
    window.wrelayMarkup('<div class="scheduled-message-once-fields"><label>发送日期时间') + scheduledDatePickerMarkup("once_at", "datetime", "选择发送日期和时间") + '</label></div>' +
    '</div>' +
    '</div></div>';
}

function updateScheduledMessageEntryVisibility(entry) {
  const type = entry.querySelector('[data-field="schedule_type"]');
  const interval = entry.querySelector(".scheduled-message-interval-fields");
  const calendar = entry.querySelector(".scheduled-message-calendar-fields");
  const isCalendar = type && type.value === "calendar";
  const isOnce = type && type.value === "once";
  if (interval) interval.style.display = !isCalendar && !isOnce ? "grid" : "none";
  if (calendar) calendar.style.display = isCalendar ? "grid" : "none";
  const once = entry.querySelector(".scheduled-message-once-fields");
  if (once) once.style.display = isOnce ? "flex" : "none";
  const calendarType = entry.querySelector('[data-field="calendar_type"]');
  entry.querySelectorAll(".scheduled-message-calendar-panel").forEach(function (panel) {
    panel.style.display = isCalendar && calendarType && panel.dataset.calendarType === calendarType.value ? "flex" : "none";
  });
  const weekdayPicker = entry.querySelector(".scheduled-message-weekday-picker");
  if (weekdayPicker && (!isCalendar || !calendarType || calendarType.value !== "weekly")) closeScheduledWeekdayPicker(weekdayPicker);
}

function renderScheduledMessageEditor() {
  const container = document.getElementById("scheduledMessageEntries");
  if (!container) return;
  closeAllScheduledDatePickers();
  closeScheduledImagePreview();
  const messages = getScheduledMessageDraft() || [];
  container.innerHTML = messages.length ? messages.map(scheduledOptionMarkup).join("")
    : window.wrelayMarkup('<p class="compact-empty-state">暂无定时消息；请返回主面板点「＋ 新增」添加。</p>');
  container.querySelectorAll(".scheduled-message-entry").forEach(function (entry, index) {
    const message = messages[index];
    entry.querySelector('[data-field="title"]').value = message.title || "";
    entry.querySelector('[data-field="content"]').value = message.content || "";
    const attachment = scheduledMessageAttachment(message);
    const imageName = entry.querySelector(".scheduled-message-image-name");
    if (imageName) {
      const kindLabel = attachment ? ({image:"图片", video:"视频", audio:"音频"}[attachment.type] || "附件") : "附件";
      imageName.textContent = attachment ? (attachment.name || window.wrelayT("已附加") + kindLabel) : window.wrelayT("未附加") + kindLabel;
      const canPreview = !!attachment && (attachment.type === "image" || attachment.type === "video");
      imageName.classList.toggle("has-image", canPreview);
      imageName.removeAttribute("title");
      imageName.tabIndex = canPreview ? 0 : -1;
      imageName.setAttribute("aria-label", canPreview ? window.wrelayT("悬停或聚焦预览") + kindLabel + "：" + attachment.name : (attachment ? window.wrelayT("已附加") + kindLabel + "：" + attachment.name : window.wrelayT("未附加附件")));
    }
    const imageRemove = entry.querySelector(".scheduled-message-image-remove");
    if (imageRemove) imageRemove.hidden = !attachment;
    const imagePick = entry.querySelector(".scheduled-message-image-pick");
    if (imagePick) {
      const label = attachment ? "更换附件" : "上传附件";
      imagePick.title = label;
      imagePick.setAttribute("aria-label", label);
    }
    entry.querySelector('[data-field="schedule_type"]').value = message.schedule_type;
    ["anchor_at", "once_at", "interval_days", "interval_hours", "interval_minutes", "day_of_month", "month", "day", "send_time", "calendar_type"].forEach(function (key) {
      const field = entry.querySelector('[data-field="' + key + '"]');
      if (field && message[key] !== undefined && message[key] !== null) field.value = message[key];
    });
    refreshScheduledDatePickerDisplays(entry);
    entry.querySelectorAll('[data-field="weekday"]').forEach(function (field) {
      field.checked = message.weekdays.includes(Number(field.value));
    });
    updateScheduledWeekdayPickerDisplay(entry.querySelector(".scheduled-message-weekday-picker"));
    updateScheduledMessageEntryVisibility(entry);
  });
}

function readScheduledMessageEditor() {
  const container = document.getElementById("scheduledMessageEntries");
  if (!container) return [];
  return Array.from(container.querySelectorAll(".scheduled-message-entry")).map(function (entry, index) {
    const get = function (key) { return entry.querySelector('[data-field="' + key + '"]'); };
    const weekdayPicker = entry.querySelector(".scheduled-message-weekday-picker");
    const weekdayPopover = weekdayPicker && (weekdayPicker._scheduledWeekdayPopover || weekdayPicker.querySelector(".scheduled-message-weekday-popover"));
    const type = get("schedule_type").value;
    const message = {
      id: (getScheduledMessageDraft()[index] && getScheduledMessageDraft()[index].id) || ("message-" + (index + 1)),
      enabled: !(getScheduledMessageDraft()[index] && getScheduledMessageDraft()[index].enabled === false),
      title: String(get("title").value || "").replace(/[\r\n]/g, "").slice(0, 200),
      content: get("content").value,
      image_data: (getScheduledMessageDraft()[index] && getScheduledMessageDraft()[index].image_data) || "",
      image_name: (getScheduledMessageDraft()[index] && getScheduledMessageDraft()[index].image_name) || "",
      attachment_id: (getScheduledMessageDraft()[index] && getScheduledMessageDraft()[index].attachment_id) || "",
      attachment_type: (getScheduledMessageDraft()[index] && getScheduledMessageDraft()[index].attachment_type) || "",
      attachment_mime: (getScheduledMessageDraft()[index] && getScheduledMessageDraft()[index].attachment_mime) || "",
      attachment_name: (getScheduledMessageDraft()[index] && getScheduledMessageDraft()[index].attachment_name) || "",
      attachment_size: Number(getScheduledMessageDraft()[index] && getScheduledMessageDraft()[index].attachment_size) || 0,
      schedule_type: type,
      once_at: get("once_at").value,
      completed_at: "",
      execution_status: "",
      interval_days: Number(get("interval_days").value) || 0,
      interval_hours: Number(get("interval_hours").value) || 0,
      interval_minutes: Number(get("interval_minutes").value) || 0,
      anchor_at: get("anchor_at").value,
      calendar_type: get("calendar_type").value,
      weekdays: Array.from(weekdayPopover ? weekdayPopover.querySelectorAll('[data-field="weekday"]:checked') : []).map(function (field) { return Number(field.value); }),
      day_of_month: Number(get("day_of_month").value) || 1,
      month: Number(get("month").value) || 1,
      day: Number(get("day").value) || 1,
      send_time: get("send_time").value || "09:00",
    };
    const previous = getScheduledMessageDraft()[index] || {};
    if (!message.image_data) message.image_name = "";
    if (type === "once" && previous.schedule_type === "once" && message.once_at === previous.once_at) {
      message.completed_at = previous.completed_at || "";
      message.execution_status = previous.execution_status || "";
    }
    return message;
  });
}

return {renderScheduledMessageEditor, readScheduledMessageEditor, updateScheduledMessageEntryVisibility};
}
