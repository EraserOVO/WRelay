function createQQWorkspaceSwitch({getSettings, setSettings, getActiveQQBotId, setActiveQQBotId, getWorkspaceEpoch, incrementWorkspaceEpoch, getChannelNameState, setChannelNameState, jget, resetFgRename, QQ_BOT_WORKSPACE_KEY, IS_DESKTOP_HOST, showAlert, renderSettings, presentation}) {
  let qqBotSelectionSave = Promise.resolve();
  async function switchWorkspace(value) {
    const previous = getSettings()?._profile_bot || getActiveQQBotId();
    const previousSettings = getSettings();
    const previousChannelNames = getChannelNameState();
    presentation.pause();
    setActiveQQBotId(String(value || ""));
    presentation.prepare();
    incrementWorkspaceEpoch();
    const owner = getActiveQQBotId(), epoch = getWorkspaceEpoch();
    const isCurrent = () => owner === getActiveQQBotId() && epoch === getWorkspaceEpoch();
    presentation.begin();
    let rolledBack = false;
    try {
      presentation.clearPreviousStatus();
      const loaded = await jget("/api/settings");
      if (!isCurrent()) return;
      if (loaded.ok === false) throw new Error(loaded.msg || window.wrelayT("无法读取配置"));
      if (loaded._profile_bot && loaded._profile_bot !== getActiveQQBotId()) throw new Error(window.wrelayT("账号配置已变化，请重新打开设置。"));
      setSettings(loaded);
      resetFgRename();
      presentation.showLoadedWorkspace();
      try { localStorage.setItem(QQ_BOT_WORKSPACE_KEY, getActiveQQBotId()); } catch (e) {}
      const api = window.pywebview && window.pywebview.api;
      if (IS_DESKTOP_HOST && api && api.set_last_qq_bot) {
        const owner = getActiveQQBotId(), epoch = getWorkspaceEpoch();
        qqBotSelectionSave = qqBotSelectionSave.catch(function () {}).then(async function () {
          if (epoch !== getWorkspaceEpoch() || owner !== getActiveQQBotId()) return;
          try {
            const saved = await api.set_last_qq_bot(owner);
            if (!saved || saved.ok === false) throw new Error((saved && saved.msg) || window.wrelayT("无法保存账号选择"));
          } catch (error) {
            if (epoch === getWorkspaceEpoch() && owner === getActiveQQBotId()) showAlert(window.wrelayT("账号选择未保存"), window.wrelayT("当前账号已切换，但下次启动可能无法恢复：") + error.message);
          }
        });
      }
    } catch (error) {
      if (!isCurrent()) return;
      setActiveQQBotId(previous);
      setSettings(previousSettings);
      setChannelNameState(previousChannelNames);
      incrementWorkspaceEpoch();
      rolledBack = true;
      if (getSettings()) renderSettings();
      showAlert(window.wrelayT("切换失败"), error.message);
    } finally {
      // A rollback advances the epoch too; only the latest switch may finish its UI.
      if (isCurrent() || (rolledBack && getWorkspaceEpoch() === epoch + 1 && getActiveQQBotId() === previous)) presentation.finish();
    }
    if (isCurrent() || (rolledBack && getWorkspaceEpoch() === epoch + 1 && getActiveQQBotId() === previous)) presentation.refresh();
  }
  return {switchWorkspace};
}
