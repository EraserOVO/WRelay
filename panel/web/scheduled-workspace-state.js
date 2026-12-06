function createScheduledWorkspaceState() {
  return {
    draft: null, editorTarget: null, savePending: false, groups: [], activeGroupId: null,
    targetPickerOpen: false, renameActive: false, uploadPending: false,
    replaceGroups(groups, selected, requireSelection) {
      this.groups = groups;
      const found = (!requireSelection || !!selected) && groups.some(group => String(group.id) === String(selected));
      this.activeGroupId = found ? selected : (groups[0] ? groups[0].id : null);
    },
  };
}
