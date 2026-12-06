/* Scheduled message date and weekday pickers. */
function scheduledLocalDateTimeValue() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  return new Date(now.getTime() - offset * 60000).toISOString().slice(0, 16);
}

function scheduledPickerPad(value) { return String(value).padStart(2, "0"); }

function scheduledPickerDateKey(date) {
  return date.getFullYear() + "-" + scheduledPickerPad(date.getMonth() + 1) + "-" + scheduledPickerPad(date.getDate());
}

function scheduledPickerParts(kind, value) {
  const now = new Date();
  const parts = {year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate(), hour: 9, minute: 0};
  const match = kind === "time"
    ? /^(\d{2}):(\d{2})$/.exec(value || "")
    : /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value || "");
  if (!match) return parts;
  if (kind === "time") {
    parts.hour = Number(match[1]);
    parts.minute = Number(match[2]);
  } else {
    parts.year = Number(match[1]);
    parts.month = Number(match[2]);
    parts.day = Number(match[3]);
    parts.hour = Number(match[4]);
    parts.minute = Number(match[5]);
  }
  return parts;
}

function formatScheduledDateTime(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value || "");
  if (match) return match[1] + "/" + match[2] + "/" + match[3] + " " + match[4] + ":" + match[5];
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
  return dateOnly ? dateOnly[1] + "/" + dateOnly[2] + "/" + dateOnly[3] : "未设置时间";
}

function scheduledDatePickerMarkup(fieldName, kind, accessibleName) {
  const icon = kind === "time" ? SVG_SCHEDULE_CLOCK : SVG_SCHEDULE_CALENDAR;
  return '<div class="scheduled-date-picker" data-picker-kind="' + kind + '">' +
    '<input type="hidden" data-field="' + fieldName + '">' +
    '<button type="button" class="sec scheduled-date-picker-trigger" aria-label="' + accessibleName + '" aria-haspopup="dialog" aria-expanded="false"><span class="scheduled-date-picker-value"></span>' + icon + '</button>' +
    '<div class="scheduled-date-picker-popover" data-picker-kind="' + kind + '" role="dialog" aria-label="' + accessibleName + '" hidden></div>' +
    '</div>';
}

function updateScheduledDatePickerDisplay(picker) {
  const field = picker.querySelector('input[data-field]');
  const value = picker.querySelector(".scheduled-date-picker-value");
  if (!field || !value) return;
  value.textContent = picker.dataset.pickerKind === "time"
    ? (field.value || window.wrelayT("选择时间"))
    : formatScheduledDateTime(field.value).replace(window.wrelayT("未设置时间"), window.wrelayT("选择日期和时间"));
}

function renderScheduledDatePicker(picker, focusSelector) {
  const popover = picker._scheduledDatePickerPopover || picker.querySelector(".scheduled-date-picker-popover");
  const field = picker.querySelector('input[data-field]');
  if (!popover || !field) return;
  const kind = picker.dataset.pickerKind;
  const value = field.value || "";
  const parts = scheduledPickerParts(kind, value);
  const year = picker.dataset.viewYear !== undefined ? Number(picker.dataset.viewYear) : parts.year;
  const month = picker.dataset.viewMonth !== undefined ? Number(picker.dataset.viewMonth) : parts.month - 1;
  picker.dataset.viewYear = String(year);
  picker.dataset.viewMonth = String(month);
  const selectedDateKey = kind === "datetime" && value ? value.slice(0, 10) : "";
  const todayKey = scheduledPickerDateKey(new Date());
  const monthStart = new Date(year, month, 1);
  const firstCell = new Date(year, month, 1 - ((monthStart.getDay() + 6) % 7));
  const weekdays = ["一", "二", "三", "四", "五", "六", "日"];
  const calendar = kind === "datetime"
    ? '<div class="scheduled-date-picker-calendar">' +
      window.wrelayMarkup('<div class="scheduled-date-picker-month"><button type="button" class="sec" data-picker-action="previous-month" aria-label="上个月">') + mcIcon("right", 14) + '</button>' +
      '<strong>' + year + "年" + (month + 1) + window.wrelayMarkup('月</strong>') +
      window.wrelayMarkup('<button type="button" class="sec" data-picker-action="next-month" aria-label="下个月">') + mcIcon("right", 14) + '</button></div>' +
      '<div class="scheduled-date-picker-weekdays">' + weekdays.map(function (day) { return "<span>" + day + "</span>"; }).join("") + '</div>' +
      '<div class="scheduled-date-picker-days">' + Array.from({length: 42}, function (_, index) {
        const date = new Date(firstCell.getFullYear(), firstCell.getMonth(), firstCell.getDate() + index);
        const dateKey = scheduledPickerDateKey(date);
        const classes = ["scheduled-date-picker-day"];
        if (date.getMonth() !== month) classes.push("outside-month");
        if (dateKey === todayKey) classes.push("is-today");
        if (dateKey === selectedDateKey) classes.push("is-selected");
        return '<button type="button" class="' + classes.join(" ") + '" data-picker-date="' + dateKey + '" aria-label="' + date.getFullYear() + "年" + (date.getMonth() + 1) + "月" + date.getDate() + '日" aria-pressed="' + String(dateKey === selectedDateKey) + '">' + date.getDate() + '</button>';
      }).join("") + window.wrelayMarkup('</div><div class="scheduled-date-picker-calendar-actions"><button type="button" class="sec" data-picker-action="clear-date">清除</button><button type="button" class="sec" data-picker-action="today">今天</button></div></div>')
    : '';
  const renderTimeColumn = function (part, count, selected) {
    return '<div class="scheduled-date-picker-time-column"><span>' + (part === "hour" ? "时" : "分") + '</span><div class="scheduled-date-picker-time-list" data-time-list="' + part + '">' +
      Array.from({length: count}, function (_, index) {
        const valueText = scheduledPickerPad(index);
        const active = index === selected;
        return '<button type="button" data-picker-part="' + part + '" data-picker-value="' + valueText + '" aria-pressed="' + String(active) + '"' + (active ? ' class="is-selected"' : '') + '>' + valueText + '</button>';
      }).join("") + '</div></div>';
  };
  popover.innerHTML = (kind === "time" ? window.wrelayMarkup('<div class="scheduled-date-picker-time-title">选择发送时间</div>') : '') +
    '<div class="scheduled-date-picker-popover-content">' + calendar +
    '<div class="scheduled-date-picker-time">' + renderTimeColumn("hour", 24, parts.hour) + renderTimeColumn("minute", 60, parts.minute) + '</div></div>';
  popover.querySelectorAll(".scheduled-date-picker-time-list").forEach(function (list) {
    const selected = list.querySelector(".is-selected");
    if (selected) list.scrollTop = Math.max(0, selected.offsetTop - (list.clientHeight - selected.offsetHeight) / 2);
  });
  if (focusSelector) {
    const target = popover.querySelector(focusSelector);
    if (target) target.focus({preventScroll: true});
  }
}

function placeScheduledDatePicker(picker) {
  const popover = picker && picker._scheduledDatePickerPopover;
  const trigger = picker && picker.querySelector(".scheduled-date-picker-trigger");
  if (!popover || !trigger) return;
  const rect = trigger.getBoundingClientRect();
  const gap = 6;
  const edge = 12;
  const width = popover.offsetWidth;
  const height = popover.offsetHeight;
  const left = Math.max(edge, Math.min(rect.left, window.innerWidth - width - edge));
  let top = rect.bottom + gap;
  if (top + height > window.innerHeight - edge) top = Math.max(edge, rect.top - height - gap);
  popover.style.left = left + "px";
  popover.style.top = top + "px";
}

function closeScheduledDatePicker(picker) {
  if (!picker) return;
  const popover = picker._scheduledDatePickerPopover;
  const marker = picker._scheduledDatePickerMarker;
  picker.classList.remove("is-open");
  const trigger = picker.querySelector(".scheduled-date-picker-trigger");
  if (trigger) trigger.setAttribute("aria-expanded", "false");
  if (popover) {
    popover.hidden = true;
    popover.style.left = "";
    popover.style.top = "";
    if (marker && marker.parentNode) {
      marker.parentNode.insertBefore(popover, marker);
      marker.remove();
    } else {
      popover.remove();
    }
  }
  picker._scheduledDatePickerPopover = null;
  picker._scheduledDatePickerMarker = null;
}

function closeAllScheduledDatePickers() {
  document.querySelectorAll(".scheduled-date-picker.is-open").forEach(closeScheduledDatePicker);
  closeAllScheduledWeekdayPickers();
}

function openScheduledDatePicker(picker) {
  if (picker.classList.contains("is-open")) {
    closeScheduledDatePicker(picker);
    return;
  }
  closeAllScheduledDatePickers();
  const popover = picker.querySelector(".scheduled-date-picker-popover");
  const trigger = picker.querySelector(".scheduled-date-picker-trigger");
  const modal = picker.closest("#scheduledMessageContentModal");
  if (!popover || !trigger || !modal) return;
  const marker = document.createComment("scheduled-date-picker");
  popover.parentNode.insertBefore(marker, popover);
  picker._scheduledDatePickerPopover = popover;
  picker._scheduledDatePickerMarker = marker;
  modal.appendChild(popover);
  picker.classList.add("is-open");
  trigger.setAttribute("aria-expanded", "true");
  const field = picker.querySelector('input[data-field]');
  const parts = scheduledPickerParts(picker.dataset.pickerKind, field && field.value);
  picker.dataset.viewYear = String(parts.year);
  picker.dataset.viewMonth = String(parts.month - 1);
  popover.hidden = false;
  if (!popover.dataset.bound) {
    popover.dataset.bound = "1";
    popover.addEventListener("click", function (event) {
      const button = event.target.closest("button[data-picker-action], button[data-picker-date], button[data-picker-part]");
      if (!button || !picker.classList.contains("is-open")) return;
      event.preventDefault();
      event.stopPropagation();
      const currentField = picker.querySelector('input[data-field]');
      const currentKind = picker.dataset.pickerKind;
      const currentValue = currentField.value || "";
      const current = scheduledPickerParts(currentKind, currentValue);
      const action = button.dataset.pickerAction;
      let focusSelector = "";
      if (action === "previous-month" || action === "next-month") {
        const shift = action === "previous-month" ? -1 : 1;
        const next = new Date(Number(picker.dataset.viewYear), Number(picker.dataset.viewMonth) + shift, 1);
        picker.dataset.viewYear = String(next.getFullYear());
        picker.dataset.viewMonth = String(next.getMonth());
        focusSelector = '[data-picker-action="' + action + '"]';
      } else if (action === "clear-date") {
        currentField.value = "";
        focusSelector = '[data-picker-action="clear-date"]';
      } else if (action === "today") {
        const today = new Date();
        const dateKey = scheduledPickerDateKey(today);
        currentField.value = dateKey + "T" + scheduledPickerPad(current.hour) + ":" + scheduledPickerPad(current.minute);
        picker.dataset.viewYear = String(today.getFullYear());
        picker.dataset.viewMonth = String(today.getMonth());
        focusSelector = '[data-picker-action="today"]';
      } else if (button.dataset.pickerDate) {
        const dateKey = button.dataset.pickerDate;
        currentField.value = dateKey + "T" + scheduledPickerPad(current.hour) + ":" + scheduledPickerPad(current.minute);
        picker.dataset.viewYear = dateKey.slice(0, 4);
        picker.dataset.viewMonth = String(Number(dateKey.slice(5, 7)) - 1);
        focusSelector = '[data-picker-date="' + dateKey + '"]';
      } else if (button.dataset.pickerPart) {
        const part = button.dataset.pickerPart;
        const chosen = Number(button.dataset.pickerValue);
        if (part === "hour") current.hour = chosen;
        if (part === "minute") current.minute = chosen;
        if (currentKind === "time") {
          currentField.value = scheduledPickerPad(current.hour) + ":" + scheduledPickerPad(current.minute);
        } else if (currentValue) {
          currentField.value = currentValue.slice(0, 10) + "T" + scheduledPickerPad(current.hour) + ":" + scheduledPickerPad(current.minute);
        } else {
          currentField.value = scheduledPickerDateKey(new Date()) + "T" + scheduledPickerPad(current.hour) + ":" + scheduledPickerPad(current.minute);
        }
        focusSelector = '[data-picker-part="' + part + '"][data-picker-value="' + scheduledPickerPad(chosen) + '"]';
      }
      updateScheduledDatePickerDisplay(picker);
      currentField.dispatchEvent(new Event("change", {bubbles: true}));
      renderScheduledDatePicker(picker, focusSelector);
      placeScheduledDatePicker(picker);
    });
  }
  renderScheduledDatePicker(picker);
  placeScheduledDatePicker(picker);
}

function refreshScheduledDatePickerDisplays(root) {
  (root || document).querySelectorAll(".scheduled-date-picker").forEach(updateScheduledDatePickerDisplay);
}

function scheduledWeekdayPickerMarkup() {
  const weekdays = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
  return '<div class="scheduled-message-weekday-picker">' +
    window.wrelayMarkup('<button type="button" class="scheduled-message-entry-select scheduled-message-weekday-trigger" aria-haspopup="dialog" aria-expanded="false"><span class="scheduled-message-weekday-value">选择星期</span>') + mcIcon("right", 14) + '</button>' +
    window.wrelayMarkup('<div class="scheduled-message-weekday-popover" role="dialog" aria-label="选择发送星期" hidden>') +
    window.wrelayMarkup('<strong>选择星期</strong><div class="scheduled-message-weekday-options">') + weekdays.map(function (label, day) {
      return '<label><input type="checkbox" data-field="weekday" value="' + day + '"><span>' + window.wrelayT(label) + '</span></label>';
    }).join("") + '</div></div></div>';
}

function updateScheduledWeekdayPickerDisplay(picker) {
  const value = picker && picker.querySelector(".scheduled-message-weekday-value");
  const popover = picker && (picker._scheduledWeekdayPopover || picker.querySelector(".scheduled-message-weekday-popover"));
  if (!value || !popover) return;
  const names = Array.from(popover.querySelectorAll('[data-field="weekday"]:checked')).map(function (field) {
    return field.nextElementSibling ? field.nextElementSibling.textContent : "";
  }).filter(Boolean);
  value.textContent = names.length === 7 ? window.wrelayT("每天") : names.length > 2 ? names.length + window.wrelayT(" 天已选") : names.join("、") || window.wrelayT("选择星期");
  const trigger = picker.querySelector(".scheduled-message-weekday-trigger");
  if (trigger) trigger.setAttribute("aria-label", names.length ? window.wrelayT("发送星期：") + names.join("、") : window.wrelayT("选择发送星期"));
}

function placeScheduledWeekdayPicker(picker) {
  const popover = picker && picker._scheduledWeekdayPopover;
  const trigger = picker && picker.querySelector(".scheduled-message-weekday-trigger");
  if (!popover || !trigger) return;
  const rect = trigger.getBoundingClientRect();
  const edge = 12;
  const gap = 6;
  const width = popover.offsetWidth;
  const height = popover.offsetHeight;
  const left = Math.max(edge, Math.min(rect.left, window.innerWidth - width - edge));
  let top = rect.bottom + gap;
  if (top + height > window.innerHeight - edge) top = Math.max(edge, rect.top - height - gap);
  popover.style.left = left + "px";
  popover.style.top = top + "px";
}

function closeScheduledWeekdayPicker(picker) {
  if (!picker) return;
  const popover = picker._scheduledWeekdayPopover;
  const marker = picker._scheduledWeekdayMarker;
  picker.classList.remove("is-open");
  picker.querySelector(".scheduled-message-weekday-trigger")?.setAttribute("aria-expanded", "false");
  if (popover) {
    popover.hidden = true;
    popover.style.left = "";
    popover.style.top = "";
    if (marker && marker.parentNode) {
      marker.parentNode.insertBefore(popover, marker);
      marker.remove();
    } else {
      popover.remove();
    }
  }
  picker._scheduledWeekdayPopover = null;
  picker._scheduledWeekdayMarker = null;
}

function closeAllScheduledWeekdayPickers() {
  document.querySelectorAll(".scheduled-message-weekday-picker.is-open").forEach(closeScheduledWeekdayPicker);
}

function openScheduledWeekdayPicker(picker, onChange) {
  if (!picker) return;
  if (picker.classList.contains("is-open")) {
    closeScheduledWeekdayPicker(picker);
    return;
  }
  closeAllScheduledDatePickers();
  const popover = picker.querySelector(".scheduled-message-weekday-popover");
  const trigger = picker.querySelector(".scheduled-message-weekday-trigger");
  const modal = picker.closest("#scheduledMessageContentModal");
  if (!popover || !trigger || !modal) return;
  const marker = document.createComment("scheduled-weekday-picker");
  popover.parentNode.insertBefore(marker, popover);
  picker._scheduledWeekdayPopover = popover;
  picker._scheduledWeekdayMarker = marker;
  modal.appendChild(popover);
  picker.classList.add("is-open");
  trigger.setAttribute("aria-expanded", "true");
  popover.hidden = false;
  updateScheduledWeekdayPickerDisplay(picker);
  if (!popover.dataset.bound) {
    popover.dataset.bound = "1";
    popover.addEventListener("change", function (event) {
      if (event.target.dataset.field !== "weekday") return;
      updateScheduledWeekdayPickerDisplay(picker);
      if (onChange) onChange();
    });
  }
  placeScheduledWeekdayPicker(picker);
}
