function scheduledMessageComparisonKey(message) {
  const schedule = message.schedule_type === "once" ? ["once", message.once_at] : message.schedule_type === "calendar"
    ? ["calendar", message.calendar_type, message.send_time, message.calendar_type === "weekly" ? (message.weekdays || []).slice().sort() : message.calendar_type === "monthly" ? message.day_of_month : [message.month, message.day]]
    : ["interval", message.anchor_at, message.interval_days, message.interval_hours, message.interval_minutes];
  return JSON.stringify([message.title || "", message.content || "", message.attachment_id || "", message.image_data || "", schedule]);
}

function hasEnabledScheduledDuplicate(messages, candidate, excludeIndex) {
  const key = scheduledMessageComparisonKey(candidate);
  return messages.some((message, index) => index !== excludeIndex && message.enabled !== false && scheduledMessageComparisonKey(message) === key);
}

function createScheduledModel({getSettings, scheduledLocalDateTimeValue, SCHEDULED_TARGET_MODES, getGroupsDraft, getActiveGroupId, getWorkspaceEpoch, scheduledMessageAttachmentBytes}) {
let scheduledMessageId = 0;
function legacyScheduledDisabledTargets(group) {
  const settings = getSettings();
  if (!settings || !group) return [];
  let ids = (group.target_groups || []).map(String);
  if (group.target_mode === "all") {
    ids = (settings.qq_group_openids || []).map(function (item) { return String(item.openid); });
  } else if (group.target_mode === "forward_group") {
    const wanted = new Set((group.forward_groups || []).map(String));
    ids = (settings.qq_forwarding_groups || []).filter(function (item) { return wanted.has(String(item.id)); })
      .reduce(function (result, item) { return result.concat((item.groups || []).map(String)); }, []);
  }
  const disabled = new Set((settings.qq_group_openids || []).filter(function (item) { return item.enabled !== true; }).map(function (item) { return String(item.openid); }));
  return Array.from(new Set(ids.filter(function (id) { return disabled.has(id); })));
}

function normalizeScheduledMessageGroups(config) {
  const value = config || {};
  if (Array.isArray(value.message_groups) && value.message_groups.length) {
    return value.message_groups.map(function (raw, index) {
      const group = Object.assign({id: "scheduled-group-" + (index + 1), name: "消息组" + (index + 1), enabled: true, target_groups: [], messages: []}, raw || {});
      group.id = String(group.id || "scheduled-group-" + (index + 1));
      group.name = String(group.name || ("消息组" + (index + 1)));
      group.target_mode = SCHEDULED_TARGET_MODES.includes(group.target_mode) ? group.target_mode : "groups";
      group.target_groups = Array.isArray(group.target_groups) ? group.target_groups.map(String).filter(Boolean) : [];
      group.forward_groups = Array.isArray(group.forward_groups) ? group.forward_groups.map(String).filter(Boolean) : [];
      group.disabled_target_groups = Array.isArray(group.disabled_target_groups) ? group.disabled_target_groups.map(String).filter(Boolean) : legacyScheduledDisabledTargets(group);
      group.messages = normalizeScheduledMessages({messages: Array.isArray(group.messages) ? group.messages : []}).map(function (message) {
        delete message.target_mode; delete message.target_groups; delete message.forward_groups;
        return message;
      });
      return group;
    });
  }
  const legacyMessages = normalizeScheduledMessages(value);
  const buckets = new Map();
  legacyMessages.forEach(function (message) {
    // 保留旧消息引用 QQ→QQ 转发组或“全部群”的动态路由语义。
    const mode = message.target_mode || "groups";
    const key = JSON.stringify([mode, message.target_groups || [], message.forward_groups || []]);
    if (!buckets.has(key)) buckets.set(key, {id: "legacy-group-" + (buckets.size + 1), name: "消息组" + (buckets.size + 1), enabled: true, target_mode: mode, target_groups: (message.target_groups || []).slice(), forward_groups: (message.forward_groups || []).slice(), messages: []});
    const clean = Object.assign({}, message);
    delete clean.target_mode; delete clean.target_groups; delete clean.forward_groups;
    buckets.get(key).messages.push(clean);
  });
  return Array.from(buckets.values()).map(function (group) {
    group.disabled_target_groups = legacyScheduledDisabledTargets(group);
    return group;
  });
}

function newScheduledMessage() {
  scheduledMessageId += 1;
  return {
    id: "message-" + Date.now() + "-" + scheduledMessageId,
    enabled: true,
    title: "",
    content: "",
    image_data: "",
    image_name: "",
    // 目标：未显式设置时沿用顶部「默认目标」（target_groups 为空 + groups 模式）。
    target_mode: "groups",
    target_groups: [],
    forward_groups: [],
    schedule_type: "interval",
    once_at: scheduledLocalDateTimeValue(),
    completed_at: "",
    execution_status: "",
    interval_days: 1,
    interval_hours: 0,
    interval_minutes: 0,
    anchor_at: scheduledLocalDateTimeValue(),
    calendar_type: "weekly",
    weekdays: [0],
    day_of_month: 1,
    month: 1,
    day: 1,
    send_time: "09:00",
  };
}

function normalizeScheduledMessages(config) {
  const value = config || {};
  if (Array.isArray(value.messages)) {
    return value.messages.map(function (raw, index) {
      const message = Object.assign(newScheduledMessage(), raw || {});
      message.id = String(raw?.id || "message-" + (index + 1));
      message.title = String(message.title || "").replace(/[\r\n]/g, "").slice(0, 200);
      message.content = String(message.content || "");
      message.image_name = typeof message.image_data === "string" && message.image_data && typeof message.image_name === "string" ? message.image_name : "";
      message.target_mode = SCHEDULED_TARGET_MODES.includes(message.target_mode)
        ? message.target_mode : "groups";
      message.target_groups = Array.isArray(message.target_groups)
        ? message.target_groups.map(String).filter(Boolean) : [];
      message.forward_groups = Array.isArray(message.forward_groups)
        ? message.forward_groups.map(String).filter(Boolean) : [];
      message.schedule_type = ["interval", "calendar", "once"].includes(message.schedule_type) ? message.schedule_type : "interval";
      message.interval_days = Math.max(0, Math.min(3650, Number(message.interval_days) || 0));
      message.interval_hours = Math.max(0, Math.min(23, Number(message.interval_hours) || 0));
      message.interval_minutes = Math.max(0, Math.min(59, Number(message.interval_minutes) || 0));
      message.anchor_at = typeof message.anchor_at === "string" ? message.anchor_at : scheduledLocalDateTimeValue();
      message.once_at = typeof message.once_at === "string" ? message.once_at : scheduledLocalDateTimeValue();
      message.completed_at = typeof message.completed_at === "string" ? message.completed_at : "";
      message.execution_status = ["sent", "missed"].includes(message.execution_status) ? message.execution_status : "";
      message.calendar_type = ["weekly", "monthly", "yearly"].includes(message.calendar_type)
        ? message.calendar_type : "weekly";
      message.weekdays = Array.isArray(message.weekdays)
        ? message.weekdays.map(Number).filter(function (day) { return day >= 0 && day <= 6; })
        : [0];
      if (!message.weekdays.length) message.weekdays = [0];
      message.day_of_month = Math.max(1, Math.min(31, Number(message.day_of_month) || 1));
      message.month = Math.max(1, Math.min(12, Number(message.month) || 1));
      message.day = Math.max(1, Math.min(31, Number(message.day) || 1));
      message.send_time = /^([01]\d|2[0-3]):[0-5]\d$/.test(message.send_time || "")
        ? message.send_time : "09:00";
      return message;
    });
  }
  if (String(value.content || "").trim()) {
    const legacy = newScheduledMessage();
    legacy.id = "message-1";
    legacy.content = value.content;
    legacy.send_time = /^([01]\d|2[0-3]):[0-5]\d$/.test(value.send_time || "")
      ? value.send_time : "09:00";
    if (value.schedule_mode === "weekly") {
      legacy.schedule_type = "calendar";
      legacy.calendar_type = "weekly";
      legacy.weekdays = Array.isArray(value.weekdays) && value.weekdays.length ? value.weekdays : [0];
    } else if (value.schedule_mode === "monthly") {
      legacy.schedule_type = "calendar";
      legacy.calendar_type = "monthly";
      legacy.day_of_month = Number(value.anchor_date && value.anchor_date.slice(-2)) || 1;
    } else {
      legacy.interval_days = Math.max(1, Number(value.every_days) || 1);
      legacy.anchor_at = value.anchor_date ? value.anchor_date + "T" + legacy.send_time : legacy.anchor_at;
    }
    return [legacy];
  }
  return [];
}

function preserveScheduledMessageAttachments(statusConfig, currentConfig) {
  if (statusConfig && Array.isArray(statusConfig.message_groups) && statusConfig.message_groups.length) {
    const currentGroups = Array.isArray(currentConfig && currentConfig.message_groups) ? currentConfig.message_groups : [];
    const oldGroups = new Map(currentGroups.map(function (group, index) {
      return [String(group.id || "scheduled-group-" + (index + 1)), group];
    }));
    const next = Object.assign({}, statusConfig);
    next.message_groups = statusConfig.message_groups.map(function (group, groupIndex) {
      const oldGroup = oldGroups.get(String(group.id || "scheduled-group-" + (groupIndex + 1)));
      const oldMessages = new Map(((oldGroup && oldGroup.messages) || []).map(function (message, index) {
        return [String(message.id || "message-" + (index + 1)), message];
      }));
      return Object.assign({}, group, {messages: (group.messages || []).map(function (message, index) {
        const previous = oldMessages.get(String(message.id || "message-" + (index + 1)));
        if (!message.attachment_id && !message.image_data && previous?.image_data) {
          message = Object.assign({}, message, {image_data: previous.image_data, image_name: previous.image_name || ""});
        }
        return message;
      })});
    });
    return next;
  }
  const currentMessages = normalizeScheduledMessages(currentConfig);
  const currentById = new Map(currentMessages.map(function (message) {
    return [message.id, message];
  }));
  const next = Object.assign({}, statusConfig || {});
  next.messages = normalizeScheduledMessages(statusConfig).map(function (message) {
    const previous = currentById.get(message.id);
    if (!message.attachment_id && !message.image_data && previous?.image_data) {
      message.image_data = previous.image_data;
      message.image_name = previous.image_name || "";
    }
    return message;
  });
  return next;
}

function activeScheduledMessageGroup() {
  return getGroupsDraft().find(function (group) {
    return String(group.id) === String(getActiveGroupId());
  }) || getGroupsDraft()[0] || null;
}

function resolveScheduledMessageTarget(target) {
  if (!target || target.epoch !== getWorkspaceEpoch()) return null;
  const groups = getGroupsDraft().filter(group => String(group.id) === target.groupId);
  if (groups.length !== 1) return null;
  const group = groups[0];
  if (target.messageId === null) return {group, index: -1};
  const messages = group.messages || [];
  const matches = message => String(message.id) === target.messageId;
  const index = messages.findIndex(matches);
  return index >= 0 && index === messages.findLastIndex(matches) ? {group, index} : null;
}

function scheduledAttachmentBytesExcept(target) {
  return getGroupsDraft().reduce(function (total, group) {
    return (group.messages || []).reduce(function (sum, message, index) {
      return group === target.group && index === target.index ? sum : sum + scheduledMessageAttachmentBytes(message);
    }, total);
  }, 0);
}

function scheduledMessageGroupTargetSelection(group, qqGroups) {
  if (!group) return {ids: [], dynamicLabel: ""};
  if (group.target_mode === "all") {
    return {
      ids: qqGroups.map(function (item) { return String(item.openid); }),
      dynamicLabel: "全部已启用群（动态）",
    };
  }
  if (group.target_mode === "forward_group") {
    const wanted = new Set((group.forward_groups || []).map(String));
    const ids = [];
    (getSettings().qq_forwarding_groups || []).filter(function (forwardGroup) {
      return wanted.has(String(forwardGroup.id)) && forwardGroup.enabled !== false;
    }).forEach(function (forwardGroup) {
      ids.push.apply(ids, forwardGroup.groups || []);
    });
    return {ids: Array.from(new Set(ids.map(String))), dynamicLabel: "跟随 QQ 转发组（动态）"};
  }
  return {ids: (group.target_groups || []).map(String), dynamicLabel: ""};
}

function scheduledTargetEnabled(group, openid) {
  return !((group && group.disabled_target_groups) || []).map(String).includes(String(openid));
}

function setScheduledTargetEnabled(group, openid, enabled) {
  if (!group) return;
  const id = String(openid);
  const disabled = new Set((group.disabled_target_groups || []).map(String));
  if (enabled) disabled.delete(id); else disabled.add(id);
  group.disabled_target_groups = Array.from(disabled);
}

return {newScheduledMessage, normalizeScheduledMessages, normalizeScheduledMessageGroups, preserveScheduledMessageAttachments, activeScheduledMessageGroup, resolveScheduledMessageTarget, scheduledAttachmentBytesExcept, scheduledMessageGroupTargetSelection, scheduledTargetEnabled, setScheduledTargetEnabled};
}
