function createScheduledWorkspaceView({getGroupsDraft, getRenameActive, getSettings, closeScheduledMessageCardPreview, activeScheduledMessageGroup, escapeHtml, mcIcon, SVG_PLAY, SVG_PAUSE, SVG_PEN, SVG_TRASH, SVG_GRIP, formatScheduledDateTime, scheduledMessageAttachment, groupInActiveQQBotWorkspace, scheduledMessageGroupTargetSelection, scheduledTargetEnabled, renderIdCell, syncHeaderAll}) {
function renderScheduledMessageWorkspace() {
  closeScheduledMessageCardPreview();
  const group = activeScheduledMessageGroup();
  const tabs = document.getElementById("scheduledMessageGroupTabs");
  const list = document.getElementById("scheduledGroupMessageList");
  const targets = document.getElementById("scheduledGroupTargetList");
  if (!tabs || !list || !targets) return;
  list.dataset.groupId = group ? String(group.id) : "";
  if (!getRenameActive()) {
    const groupTabs = getGroupsDraft().map(function (item) {
      const active = group && String(item.id) === String(group.id);
      const enabled = item.enabled !== false;
      return '<button type="button" class="fgtab' + (active ? ' active' : '') + (enabled ? '' : ' paused') + '" data-scheduled-group="' + escapeHtml(item.id) + '" title="' + escapeHtml(item.name + (enabled ? '' : '（已暂停）')) + '"><span class="fgtab-name">' + escapeHtml(item.name) + '</span>' + (enabled ? '' : window.wrelayMarkup('<span class="fgtab-state">暂停</span>')) + '</button>';
    }).join("");
    const addGroupTab = window.wrelayMarkup('<button type="button" class="fgtab-add" id="btnAddScheduledGroupTab" title="添加消息组" aria-label="添加消息组">') + mcIcon("add", 16) + '</button>';
    const actionRail = group
      ? '<div class="fgtab-actions">' +
        '<button type="button" class="fg-toggle rowicon' + (group.enabled === false ? ' paused' : '') + '" data-scheduled-group-toggle title="' + (group.enabled === false ? '恢复该消息组' : '暂停该消息组') + '" aria-label="' + (group.enabled === false ? '恢复该消息组' : '暂停该消息组') + '">' + (group.enabled === false ? SVG_PLAY : SVG_PAUSE) + '</button>' +
        '<button type="button" class="fgctrl rowicon" data-scheduled-group-rename="' + escapeHtml(group.id) + '" title="重命名消息组" aria-label="重命名消息组">' + SVG_PEN + '</button>' +
        '<button type="button" class="fgctrl rowicon fg-delete scheduled-message-group-delete" data-delete-scheduled-group="' + escapeHtml(group.id) + '" title="删除消息组" aria-label="删除消息组">' + SVG_TRASH + '</button>' +
        '</div>' : '';
    tabs.innerHTML = '<div class="fgtab-list">' + groupTabs + addGroupTab + '</div>' + actionRail;
  }
  const messageCount = getGroupsDraft().reduce(function (sum, item) { return sum + (item.messages || []).length; }, 0);
  const summary = document.getElementById("scheduledMessageSummary");
  if (summary) summary.textContent = window.wrelayT("共 ") + getGroupsDraft().length + window.wrelayT(" 个消息组，") + messageCount + window.wrelayT(" 条消息");
  const allEnabled = document.getElementById("scheduledMessageAllEnabled");
  const currentMessages = group ? (group.messages || []) : [];
  if (allEnabled) {
    const count = currentMessages.filter(function (message) { return message.enabled !== false; }).length;
    allEnabled.disabled = !currentMessages.length;
    allEnabled.checked = !!currentMessages.length && count === currentMessages.length;
    allEnabled.indeterminate = count > 0 && count < currentMessages.length;
  }
  if (!group) {
    list.innerHTML = window.wrelayMarkup('<tr class="fgempty-row"><td colspan="5" class="fgempty-msg">暂无消息组，点击上方“＋”创建。</td></tr>');
    targets.innerHTML = window.wrelayMarkup('<tr class="fgempty-row"><td colspan="6" class="fgempty-msg">选择一个消息组管理接收群。</td></tr>');
    return;
  }
  const messages = group.messages || [];
  const imageCardEnabled = getSettings()?.image_card_enabled !== false;
  list.innerHTML = messages.length ? messages.map(function (message, index) {
    const scheduleBase = message.schedule_type === "once"
      ? formatScheduledDateTime(message.once_at)
      : message.schedule_type === "calendar"
      ? ({weekly:"每周", monthly:"每月", yearly:"每年"}[message.calendar_type] || "日历计划") + " " + (message.send_time || "09:00")
      : "每隔 " + ([message.interval_days ? message.interval_days + "日" : "", message.interval_hours ? message.interval_hours + "时" : "", message.interval_minutes ? message.interval_minutes + "分" : ""].filter(Boolean).join(" ") || "1分");
    const executionStatus = message.schedule_type !== "once" ? ""
      : message.execution_status === "sent" ? " · " + window.wrelayT("已执行")
      : message.execution_status === "missed" ? " · " + window.wrelayT("已错过")
      : " · " + window.wrelayT("待发送");
    const schedule = scheduleBase + executionStatus;
    const attachment = scheduledMessageAttachment(message);
    const titleText = String(message.title || "").trim();
    const bodyText = String(message.content || "");
    const copyValue = titleText || (bodyText.trim() ? bodyText : (attachment ? "（纯" + ({image:"图片", video:"视频", audio:"音频"}[attachment.type] || "附件") + "消息）" : "（空消息）"));
    const summaryText = copyValue.replace(/\s+/g, " ").trim();
    const attachmentSummary = attachment ? ({image:"附图", video:"附视频", audio:"附音频"}[attachment.type] || "附件") : "";
    const previewLabel = window.wrelayT(imageCardEnabled ? "scheduled_message_preview" : "enable_image_cards_to_preview");
    const previewButton = '<button type="button" class="sec rowicon scheduled-group-message-preview"' + (imageCardEnabled ? '' : ' disabled')
      + ' title="' + escapeHtml(previewLabel) + '" aria-label="' + escapeHtml(previewLabel) + '">' + mcIcon("eye", 16) + '</button>';
    return '<tr data-id="' + escapeHtml(String(message.id)) + window.wrelayMarkup('"><td class="drag-handle" title="拖拽排序">') + SVG_GRIP
      + window.wrelayMarkup('</td><td style="text-align:center"><input type="checkbox" class="scheduled-message-enabled" aria-label="启用消息 ')
      + (index + 1) + '"' + (message.enabled !== false ? ' checked' : '') + '></td><td><div class="scheduled-group-message-copy"><strong data-copy-value-override="'
      + escapeHtml(copyValue) + '">' + escapeHtml(summaryText) + '</strong><small>' + attachmentSummary + '</small></div></td><td class="scheduled-message-schedule" data-schedule-type="'
      + escapeHtml(message.schedule_type) + '" data-schedule-base="' + escapeHtml(scheduleBase) + '">'
      + escapeHtml(schedule) + window.wrelayMarkup('</td><td><div class="table-actions"><button type="button" class="sec rowicon scheduled-group-message-copy-button" title="复制" aria-label="复制">') + '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="11" height="11" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg></button>' + previewButton
      + window.wrelayMarkup('<button type="button" class="sec rowicon scheduled-group-message-edit" title="编辑" aria-label="编辑">') + SVG_PEN
      + window.wrelayMarkup('</button><button type="button" class="danger rowicon scheduled-group-message-remove" title="删除" aria-label="删除">') + SVG_TRASH + '</button></div></td></tr>';
  }).join("") : window.wrelayMarkup('<tr class="fgempty-row"><td colspan="5" class="fgempty-msg">这个消息组还没有定时消息。</td></tr>');

  const allQQGroups = getSettings() && Array.isArray(getSettings().qq_group_openids) ? getSettings().qq_group_openids : [];
  const qqGroups = allQQGroups.filter(groupInActiveQQBotWorkspace);
  const targetSelection = scheduledMessageGroupTargetSelection(group, qqGroups);
  const selected = targetSelection.ids;
  const dynamicLabel = targetSelection.dynamicLabel;
  const byId = new Map(qqGroups.map(function (item) { return [String(item.openid), item]; }));
  const names = selected.map(function (id) {
    const item = byId.get(String(id));
    const name = item ? (item.name || item.remark || id) : id;
    const targetIndex = item ? allQQGroups.indexOf(item) : -1;
    const removeAction = group.target_mode === "groups"
      ? window.wrelayMarkup('<button type="button" class="danger rowicon scheduled-group-target-remove" data-target-openid="' + escapeHtml(String(id)) + '" title="删除" aria-label="删除">') + SVG_TRASH + window.wrelayMarkup('</button>') : '';
    const dragHandle = group.target_mode === "groups" ? window.wrelayMarkup('<td class="drag-handle" title="拖拽排序">') + SVG_GRIP + '</td>' : '<td></td>';
    const editAction = item ? window.wrelayMarkup('<button type="button" class="sec rowicon" data-kind="groupEdit" data-id="' + escapeHtml(String(id)) + '" title="编辑" aria-label="编辑">') + SVG_PEN + window.wrelayMarkup('</button>') : '';
    const enabled = item && scheduledTargetEnabled(group, id);
    const enableCheckbox = '<input type="checkbox" data-kind="scheduledTargetGroup" data-openid="' + escapeHtml(String(id)) + '" aria-label="启用群 ' + escapeHtml(name) + '"' + (targetIndex < 0 ? ' disabled' : '') + (enabled ? ' checked' : '') + '>';
    return '<tr data-id="' + escapeHtml(String(id)) + '">' + dragHandle + '<td style="text-align:center">' + enableCheckbox + '</td><td>' + escapeHtml(name) + '</td><td>' + escapeHtml(item && item.qq_id || '—') + '</td><td>' + renderIdCell(String(id)) + '</td><td><div class="table-actions">' + editAction + removeAction + '</div></td></tr>';
  }).join("");
  targets.innerHTML = (dynamicLabel ? '<tr class="scheduled-group-target-mode"><td colspan="6">' + escapeHtml(dynamicLabel) + '</td></tr>' : '') + (names || window.wrelayMarkup('<tr class="fgempty-row"><td colspan="6" class="fgempty-msg">尚未选择 QQ 群。</td></tr>'));
  syncHeaderAll("scheduledGroupTargetsAllEnabled", selected.map(function (id) { return {enabled: scheduledTargetEnabled(group, id)}; }), "enabled");
}

function renderScheduledMessageExecutionStatuses(statusConfig) {
  const list = document.getElementById("scheduledGroupMessageList");
  if (!list || !statusConfig) return;
  let messages = Array.isArray(statusConfig.messages) ? statusConfig.messages : [];
  if (Array.isArray(statusConfig.message_groups)) {
    const group = statusConfig.message_groups.find(function (item) {
      return String(item.id) === String(list.dataset.groupId);
    });
    messages = group && Array.isArray(group.messages) ? group.messages : [];
  }
  const statusById = new Map(messages.map(function (message) {
    return [String(message.id), message.execution_status];
  }));
  list.querySelectorAll("tr[data-id]").forEach(function (row) {
    const cell = row.querySelector(".scheduled-message-schedule[data-schedule-type='once']");
    if (!cell) return;
    const status = statusById.get(String(row.dataset.id));
    const suffix = status === "sent" ? " · " + window.wrelayT("已执行")
      : status === "missed" ? " · " + window.wrelayT("已错过")
      : " · " + window.wrelayT("待发送");
    const value = (cell.dataset.scheduleBase || "") + suffix;
    if (cell.textContent !== value) cell.textContent = value;
  });
}


return {renderScheduledMessageWorkspace, renderScheduledMessageExecutionStatuses};
}
