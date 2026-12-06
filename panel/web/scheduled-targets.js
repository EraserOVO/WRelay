function createScheduledTargets({getSettings, getScheduledMessageDraft, getWorkspaceEpoch, groupInActiveQQBotWorkspace, identityName, showAlert, showConfirmSelect, renderScheduledMessageEditor}) {
function scheduledTargetSummary(message) {
  const mode = message.target_mode || "groups";
  const qqGroups = (getSettings() && Array.isArray(getSettings().qq_group_openids)) ? getSettings().qq_group_openids.filter(groupInActiveQQBotWorkspace) : [];
  const qqByOpenid = {};
  qqGroups.forEach(function (group) { qqByOpenid[String(group.openid || "")] = group; });
  const groupName = function (id) {
    const group = qqByOpenid[String(id)];
    if (!group) return String(id);
    return group.name || group.remark || identityName("groups", String(id)) || String(id);
  };
  if (mode === "all") {
    return "全部已启用群（" + qqGroups.filter(function (group) { return group.enabled === true; }).length + " 个）";
  }
  if (mode === "forward_group") {
    const forwardGroups = (getSettings() && Array.isArray(getSettings().qq_forwarding_groups)) ? getSettings().qq_forwarding_groups : [];
    const byId = {};
    forwardGroups.forEach(function (group) { byId[String(group.id || "")] = group; });
    const picked = (message.forward_groups || []).map(function (id) {
      const group = byId[String(id)];
      if (!group) return String(id);
      const name = String(group.name || group.id || "");
      return name + (group.enabled === false ? "（已暂停）" : "");
    });
    return picked.length ? "转发组：" + picked.join("、") : "未选择转发组（点击管理选择）";
  }
  if (!(message.target_groups || []).length) {
    const defaults = ((getSettings() && getSettings().scheduled_message && getSettings().scheduled_message.target_groups) || []).length;
    return defaults ? "默认目标 " + defaults + " 个群" : "未选择群（点击管理选择）";
  }
  return (message.target_groups || []).map(groupName).join("、");
}

function updateScheduledMessageTargetVisibility(entry, message) {
  const modeField = entry.querySelector('[data-field="target_mode"]');
  const mode = modeField ? modeField.value : (message && message.target_mode) || "groups";
  const manage = entry.querySelector(".scheduled-message-target-manage");
  const summary = entry.querySelector(".scheduled-message-target-summary");
  if (manage) manage.style.display = mode === "all" ? "none" : "";
  if (summary) {
    summary.textContent = scheduledTargetSummary(Object.assign({}, message || {}, { target_mode: mode }));
  }
}

function openScheduledTargetPicker(index) {
  const message = getScheduledMessageDraft() && getScheduledMessageDraft()[index];
  if (!message) return;
  const epoch = getWorkspaceEpoch();
  const isCurrent = () => epoch === getWorkspaceEpoch() && getScheduledMessageDraft()?.[index] === message;
  const mode = message.target_mode || "groups";
  if (mode === "all") {
    showAlert(window.wrelayT("发送目标"), window.wrelayT("「全部群」会发送到当前账号已启用的 QQ 群，无需选择。"));
    return;
  }
  if (mode === "forward_group") {
    const forwardGroups = (getSettings() && Array.isArray(getSettings().qq_forwarding_groups))
      ? getSettings().qq_forwarding_groups : [];
    if (!forwardGroups.length) {
      showAlert(window.wrelayT("发送目标"), window.wrelayT("当前没有 QQ→QQ 转发组，请先在「QQ → QQ」页创建转发组"));
      return;
    }
    const selected = new Set((message.forward_groups || []).map(String));
    showConfirmSelect(
      window.wrelayT("消息 ") + (index + 1) + window.wrelayT("：选择转发组"),
      forwardGroups,
      function (group) {
        const id = String(group.id || "");
        const owned = new Set(((getSettings() && getSettings().qq_group_openids) || []).filter(groupInActiveQQBotWorkspace).map(function (item) { return String(item.openid); }));
        const members = Array.isArray(group.groups) ? group.groups.filter(function (id) { return owned.has(String(id)); }).length : 0;
        const state = group.enabled === false ? window.wrelayT("（已暂停）") : "";
        return (group.name || id) + state + " · " + members + window.wrelayT(" 个群");
      },
      function (picked) {
        if (!isCurrent()) return;
        message.forward_groups = picked.map(function (group) { return String(group.id); });
        renderScheduledMessageEditor();
      },
      {
        defaultChecked: function (group) { return selected.has(String(group.id || "")); },
        okText: "保存选择",
      }
    );
    return;
  }
  const groups = (getSettings() && Array.isArray(getSettings().qq_group_openids))
    ? getSettings().qq_group_openids.filter(groupInActiveQQBotWorkspace)
    : [];
  if (!groups.length) {
    showAlert(window.wrelayT("发送目标"), window.wrelayT("当前没有已审核的 QQ 群"));
    return;
  }
  const selected = new Set((message.target_groups || []).map(String));
  showConfirmSelect(
    "消息 " + (index + 1) + "：选择目标群",
    groups,
    function (group) {
      const id = String(group.openid);
      const name = group.name || group.remark || identityName("groups", id) || "";
      const state = selected.has(id) ? "（已选）" : "（未选）";
      const enabled = group.enabled === true ? "" : "（当前未启用）";
      return (name + " " + id).trim() + state + enabled;
    },
    function (picked) {
      if (!isCurrent()) return;
      message.target_groups = picked.map(function (group) { return String(group.openid); });
      renderScheduledMessageEditor();
    },
    {
      defaultChecked: function (group) { return selected.has(String(group.openid)); },
      okText: "保存选择",
    }
  );
}

return {scheduledTargetSummary, updateScheduledMessageTargetVisibility, openScheduledTargetPicker};
}
