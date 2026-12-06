function createTableRowActions({getSettings, getWorkspaceEpoch, openSourceFilterModal, openSourceContentEditor, openUnifiedRelayFilterModal, editGroupDetails, editUserDetails, identityName, showConfirmDlg, saveAndReload}) {
  const sourceActions = {
    biliSourceFilterEdit: ["filter", "bsource"], biliSourceEdit: ["edit", "bsource"],
    youtubeSourceFilterEdit: ["filter", "youtubeSource"], youtubeSourceEdit: ["edit", "youtubeSource"],
    chanFilter: ["filter", "channel"], chanEdit: ["edit", "channel"],
    xSourceFilter: ["filter", "xsource"], xSourceEdit: ["edit", "xsource"],
  };
  const userActions = new Set(["groupEdit", "manualRelayFilter", "userEdit", "userDel", "xUserDel"]);
  function canHandleTableRowAction(button) {
    return Object.hasOwn(sourceActions, button.dataset.kind) || userActions.has(button.dataset.kind);
  }
  function handleTableRowAction(button) {
    const kind = button.dataset.kind;
    const rowId = button.closest("tr[data-id]")?.dataset.id;
    if (Object.hasOwn(sourceActions, kind)) {
      const [action, scope] = sourceActions[kind];
      if (action === "filter") openSourceFilterModal(scope, rowId);
      else openSourceContentEditor(scope, rowId);
      return;
    }
    if (kind === "groupEdit") {
      const group = (getSettings().qq_group_openids || []).find(item => String(item.openid) === button.dataset.id);
      if (group) editGroupDetails(group);
      return;
    }
    if (kind === "manualRelayFilter") { openUnifiedRelayFilterModal(rowId); return; }
    const user = (getSettings().qq_user_openids || []).find(item => String(item.openid) === rowId);
    if (kind === "userEdit") { if (user) editUserDetails(user); return; }
    if ((kind !== "userDel" && kind !== "xUserDel") || !user) return;
    const epoch = getWorkspaceEpoch();
    const label = (user.name || "").trim() || (user.remark || "").trim() || identityName("users", user.openid) || user.openid;
    showConfirmDlg(window.wrelayT("删除用户"), window.wrelayT("确定要删除用户「") + label + window.wrelayT("」吗？"), async function () {
      if (epoch !== getWorkspaceEpoch()) return;
      const users = getSettings().qq_user_openids || [];
      const index = users.findIndex(item => String(item.openid) === rowId);
      if (index < 0) return;
      users.splice(index, 1);
      await saveAndReload();
    }, "删除");
  }
  return {canHandleTableRowAction, handleTableRowAction};
}
