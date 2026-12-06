function createScheduledGroups({getGroupsDraft, getActiveGroupId, setActiveGroupId, getRenameActive, setRenameActive, setTargetPickerOpen, getWorkspaceEpoch, getSettings, resolveScheduledMessageTarget, createGroupRenameInput, activeScheduledMessageGroup, renderScheduledMessageWorkspace, saveScheduledMessageGroups, showConfirmDlg, showConfirmSelect, showAlert, groupInActiveQQBotWorkspace}) {
function startScheduledMessageGroupRename(groupId) {
  const target = {groupId, messageId: null, epoch: getWorkspaceEpoch()};
  const group = resolveScheduledMessageTarget(target)?.group;
  const tabs = document.getElementById("scheduledMessageGroupTabs");
  if (!group || !tabs || getRenameActive()) return;
  const tab = Array.prototype.find.call(tabs.querySelectorAll("[data-scheduled-group]"), function (item) {
    return String(item.dataset.scheduledGroup) === String(group.id);
  });
  if (!tab) return;
  setRenameActive(true);
  const input = createGroupRenameInput(tab, group.name, "消息组名称");
  tab.replaceWith(input);
  input.focus();
  input.select();
  let finished = false;
  const finish = async function (commit) {
    if (finished) return;
    finished = true;
    setRenameActive(false);
    const name = input.value.trim();
    const current = resolveScheduledMessageTarget(target)?.group;
    if (commit && current && name && name !== current.name) {
      current.name = name;
      renderScheduledMessageWorkspace();
      await saveScheduledMessageGroups();
    } else {
      renderScheduledMessageWorkspace();
    }
  };
  input.addEventListener("keydown", function (event) {
    if (event.key === "Enter") { event.preventDefault(); finish(true); }
    else if (event.key === "Escape") { event.preventDefault(); finish(false); }
  });
  input.addEventListener("blur", function () { finish(true); });
}

function initScheduledGroups() {
  const addGroup = async function () {
    const suffix = getGroupsDraft().length + 1;
    const group = {id: "scheduled-group-" + Date.now() + "-" + suffix, name: "消息组" + suffix, enabled: true, target_mode: "groups", target_groups: [], forward_groups: [], disabled_target_groups: [], messages: []};
    getGroupsDraft().push(group);
    setActiveGroupId(group.id);
    renderScheduledMessageWorkspace();
    await saveScheduledMessageGroups();
  };
  const groupTabs = document.getElementById("scheduledMessageGroupTabs");
  if (groupTabs) groupTabs.addEventListener("click", async function (event) {
    const add = event.target.closest("#btnAddScheduledGroupTab");
    if (add) { await addGroup(); return; }
    const toggle = event.target.closest("[data-scheduled-group-toggle]");
    if (toggle) {
      const group = activeScheduledMessageGroup();
      if (!group) return;
      group.enabled = group.enabled === false;
      renderScheduledMessageWorkspace();
      await saveScheduledMessageGroups();
      return;
    }
    const rename = event.target.closest("[data-scheduled-group-rename]");
    if (rename) { startScheduledMessageGroupRename(rename.dataset.scheduledGroupRename); return; }
    const remove = event.target.closest("[data-delete-scheduled-group]");
    if (remove) {
      const target = {groupId: remove.dataset.deleteScheduledGroup, messageId: null, epoch: getWorkspaceEpoch()};
      if (!resolveScheduledMessageTarget(target)) return;
      showConfirmDlg(window.wrelayT("删除消息组"), window.wrelayT("删除该消息组及其中的定时消息？保存后生效。"), function () {
        const current = resolveScheduledMessageTarget(target);
        if (!current) return;
        getGroupsDraft().splice(getGroupsDraft().indexOf(current.group), 1);
        if (getActiveGroupId() === target.groupId) {
          setActiveGroupId(getGroupsDraft()[0]?.id || null);
        }
        renderScheduledMessageWorkspace();
        saveScheduledMessageGroups();
      }, "删除");
      return;
    }
    const tab = event.target.closest("[data-scheduled-group]");
    if (!tab) return;
    setActiveGroupId(String(tab.dataset.scheduledGroup));
    renderScheduledMessageWorkspace();
  });
  const manageTargets = document.getElementById("btnScheduledGroupTargets");
  if (manageTargets) manageTargets.addEventListener("click", function () {
    const group = activeScheduledMessageGroup();
    if (!group) return;
    const groupId = String(group.id);
    const epoch = getWorkspaceEpoch();
    const groups = (getSettings() && Array.isArray(getSettings().qq_group_openids) ? getSettings().qq_group_openids : []).filter(groupInActiveQQBotWorkspace);
    if (!groups.length) { showAlert(window.wrelayT("QQ 接收群"), window.wrelayT("当前没有已审核的 QQ 群")); return; }
    const selected = new Set((group.target_groups || []).map(String));
    showConfirmSelect("选择消息组接收群", groups, function (item) {
      const name = item.name || item.remark || item.openid;
      return name + (item.enabled === true ? "（已启用）" : "（未启用）");
    }, async function (picked) {
      if (epoch !== getWorkspaceEpoch()) return;
      const currentGroup = getGroupsDraft().find(function (item) {
        return String(item.id) === groupId;
      });
      if (!currentGroup) {
        showAlert(window.wrelayT("保存失败"), window.wrelayT("当前消息组已发生变化，请重新选择接收群。"));
        return;
      }
      currentGroup.target_mode = "groups";
      currentGroup.target_groups = picked.map(function (item) { return String(item.openid); });
      const targetSet = new Set(currentGroup.target_groups);
      currentGroup.disabled_target_groups = (currentGroup.disabled_target_groups || []).map(String).filter(function (id) { return targetSet.has(id); });
      currentGroup.forward_groups = [];
      renderScheduledMessageWorkspace();
      await saveScheduledMessageGroups();
    }, {
      defaultChecked: function (item) {
        if (group.target_mode === "all") return item.enabled === true;
        if (group.target_mode === "forward_group") {
          const wanted = new Set((group.forward_groups || []).map(String));
          return (getSettings().qq_forwarding_groups || []).some(function (fg) { return wanted.has(String(fg.id)) && fg.enabled !== false && (fg.groups || []).map(String).includes(String(item.openid)); });
        }
        return selected.has(String(item.openid));
      },
      okText: "保存选择",
    });
    setTargetPickerOpen(true);
  });
}
return {initScheduledGroups};
}
