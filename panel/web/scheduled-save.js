function createScheduledSave({getSettings, setSettings, getGroups, getActiveGroupId, updateGroups, currentQQBotId, getActiveQQBotId, getWorkspaceEpoch, ensurePanelToken, getPanelToken, withActiveQQBot, jget, preserveScheduledMessageAttachments, normalizeScheduledMessageGroups, renderScheduledMessageWorkspace, showAlert}) {
async function saveScheduledMessageGroups() {
  const selectedGroupId = getActiveGroupId();
  const owner = currentQQBotId();
  const epoch = getWorkspaceEpoch();
  const settings = getSettings();
  const originalSettings = settings;
  const current = settings.scheduled_message || {};
  if (settings?._profile_bot && settings._profile_bot !== owner) {
    showAlert(window.wrelayT("保存失败"), window.wrelayT("账号正在切换，请等待配置加载完成"));
    return false;
  }
  const groups = getGroups().map(function (group) {
    return Object.assign({}, group, {messages: (group.messages || []).map(function (message) {
      return Object.assign({}, message, {
        image_name: typeof message.image_data === "string" && message.image_data && typeof message.image_name === "string" ? message.image_name : "",
      });
    })});
  });
  const payload = Object.assign({}, current, {
    content: "",
    messages: [],
    message_groups: groups,
    _revision: settings._revision,
  });
  delete payload.enabled;
  try {
    await ensurePanelToken();
    if (owner !== getActiveQQBotId() || epoch !== getWorkspaceEpoch() || getSettings() !== originalSettings || (settings?._profile_bot && settings._profile_bot !== owner)) return false;
    const response = await fetch(withActiveQQBot("/api/settings/scheduled-message"), {
      method: "POST",
      headers: {"Content-Type": "application/json", "X-WRelay-Token": getPanelToken()},
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (owner !== getActiveQQBotId() || epoch !== getWorkspaceEpoch() || getSettings() !== originalSettings) return false;
    if (!result.ok) {
      if (result.conflict) {
        const loaded = await jget("/api/settings");
        if (owner !== getActiveQQBotId() || epoch !== getWorkspaceEpoch() || getSettings() !== originalSettings) return false;
        if (loaded.ok === false) throw new Error(loaded.msg || window.wrelayT("无法读取配置"));
        loaded.scheduled_message = preserveScheduledMessageAttachments(loaded.scheduled_message, current);
        setSettings(loaded);
        updateGroups(normalizeScheduledMessageGroups(loaded.scheduled_message), selectedGroupId);
        renderScheduledMessageWorkspace();
        showAlert(window.wrelayT("配置已刷新"), window.wrelayT("配置已被其他操作修改，当前页面已刷新，请重新确认本次修改。"));
      } else {
        showAlert(window.wrelayT("保存失败"), result.msg || window.wrelayT("配置保存失败"));
      }
      return false;
    }
    settings.scheduled_message = preserveScheduledMessageAttachments(result.scheduled_message || payload, current);
    if (result._revision) settings._revision = result._revision;
    updateGroups(normalizeScheduledMessageGroups(settings.scheduled_message), selectedGroupId);
    renderScheduledMessageWorkspace();
    return true;
  } catch (error) {
    if (owner === getActiveQQBotId() && epoch === getWorkspaceEpoch() && getSettings() === originalSettings) {
      showAlert(window.wrelayT("保存失败"), error && error.message ? error.message : window.wrelayT("配置保存失败"));
    }
    return false;
  }
}

return {saveScheduledMessageGroups};
}
