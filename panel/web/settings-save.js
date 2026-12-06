function createSettingsRenderer({getSettings, renderSteamPage, renderAIControls, renderQQBotWorkspace, renderDiscordTables, renderFailureNotificationToggle, renderImageCardSettings, renderStatusSheenToggle, isStatusSheenEnabled, renderScheduledMessage, renderUnifiedRelayFilter, renderXPage, renderBilibiliPage, renderYoutubePage, renderQQPage}) {
  function renderSettings() {
    renderSteamPage();
    renderAIControls();
    renderQQBotWorkspace();
    renderDiscordTables();
    renderFailureNotificationToggle(!!(getSettings().failure_notification && getSettings().failure_notification.enabled));
    renderImageCardSettings();
    renderStatusSheenToggle(isStatusSheenEnabled());
    renderScheduledMessage(getSettings().scheduled_message);
    renderUnifiedRelayFilter();
    renderXPage();
    renderBilibiliPage();
    renderYoutubePage();
    renderQQPage();
  }
  return {renderSettings};
}

function createSettingsSave({getSettings, setSettings, getWorkspaceEpoch, currentQQBotId, jget, jpost, renderSettings, renderImageCardSettings, renderScheduledMessageWorkspace, refreshChannelNames, refreshStatus, showAlert}) {
async function saveAndReloadWithImageCard(changes) {
  if (!getSettings()) return false;
  const original = getSettings();
  const previous = Object.fromEntries(Object.keys(changes).map(key => [key, original[key]]));
  const epoch = getWorkspaceEpoch();
  Object.assign(original, changes);
  let saved = false;
  try {
    const result = await jpost("/api/settings/save", original);
    if (epoch !== getWorkspaceEpoch()) return false;
    if (!result || !result.ok) {
      if (result && result.conflict) {
        const loaded = result.settings || await jget("/api/settings");
        if (epoch !== getWorkspaceEpoch()) return false;
        setSettings(loaded);
        renderSettings();
        showAlert(window.wrelayT("配置已刷新"), window.wrelayT("配置已被其他操作修改，当前页面已刷新，请重新确认本次修改。"));
      } else {
        showAlert(window.wrelayT("保存失败"), (result && result.msg) || window.wrelayT("配置保存失败"));
      }
      return false;
    }
    const loaded = result.settings || await jget("/api/settings");
    if (epoch !== getWorkspaceEpoch()) return false;
    setSettings(loaded);
    renderImageCardSettings();
    renderScheduledMessageWorkspace();
    saved = true;
    return saved;
  } finally {
    if (!saved && getSettings() === original) {
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete original[key];
        else original[key] = value;
      }
      renderImageCardSettings();
      renderScheduledMessageWorkspace();
    }
  }
}

async function saveAndReload() {
  if (getSettings()?._profile_bot && getSettings()._profile_bot !== currentQQBotId()) {
    showAlert(window.wrelayT("保存失败"), window.wrelayT("账号正在切换，请等待配置加载完成")); return false;
  }
  const epoch = getWorkspaceEpoch();
  const result = await jpost("/api/settings/save", getSettings());
  if (epoch !== getWorkspaceEpoch()) return false;
  if (!result.ok) {
    if (result.conflict) {
      const loaded = result.settings || await jget("/api/settings");
      if (epoch !== getWorkspaceEpoch()) return false;
      setSettings(loaded);
      renderSettings();
      showAlert(window.wrelayT("配置已刷新"), window.wrelayT("配置已被其他操作修改，当前页面已刷新，请重新确认本次修改。"));
    } else {
      showAlert(window.wrelayT("保存失败"), result.msg || window.wrelayT("配置保存失败"));
    }
    return false;
  }
  const loaded = await jget("/api/settings");
  if (epoch !== getWorkspaceEpoch()) return false;
  setSettings(loaded);
  renderSettings();
  await refreshChannelNames();
  await refreshStatus();
  return true;
}

return {saveAndReload, saveAndReloadWithImageCard};
}
