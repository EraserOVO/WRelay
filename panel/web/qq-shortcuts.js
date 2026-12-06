function createQQShortcuts({getSettings, getActivePage, saveAndReload, showAlert, SVG_FAILURE_NOTIFICATION}) {
function renderFailureNotificationToggle(on) {
  const btn = document.getElementById("btnFailureNotificationToggle");
  if (btn) {
    btn.dataset.on = on ? "1" : "0";
    btn.innerHTML = '<span class="settings-switch-track" aria-hidden="true"></span>';
    btn.setAttribute("role", "switch");
    btn.setAttribute("aria-checked", String(!!on));
    const label = window.wrelayT("失败通知：") + (on ? window.wrelayT("已开启") : window.wrelayT("已关闭"));
    btn.title = label;
    btn.setAttribute("aria-label", label);
  }
  renderFailureNotificationShortcut();
}

function renderFailureNotificationShortcut() {
  renderManualLinkResolutionShortcut();
  const btn = document.getElementById("failureNotificationShortcut");
  if (!btn) return;
  const visible = getActivePage() === "qq";
  btn.hidden = !visible;
  if (!visible) return;
  const on = !!(getSettings() && getSettings().failure_notification && getSettings().failure_notification.enabled);
  btn.dataset.on = on ? "1" : "0";
  btn.dataset.state = on ? "on" : "neutral";
  btn.innerHTML = SVG_FAILURE_NOTIFICATION;
  btn.title = window.wrelayT("失败通知：") + (on ? window.wrelayT("已开启") : window.wrelayT("已关闭"));
  btn.setAttribute("role", "switch");
  btn.setAttribute("aria-checked", String(on));
  btn.setAttribute("aria-label", btn.title);
}

function renderManualLinkResolutionShortcut() {
  const btn = document.getElementById("manualLinkResolutionShortcut");
  if (!btn) return;
  btn.hidden = getActivePage() !== "qq";
  btn.disabled = !getSettings();
  const on = !!getSettings() && getSettings().manual_link_resolution_enabled !== false;
  btn.dataset.on = on ? "1" : "0";
  btn.dataset.state = on ? "on" : "neutral";
  btn.setAttribute("aria-checked", String(on));
  btn.title = window.wrelayT("手动链接解析：") + window.wrelayT(on ? "已开启" : "已关闭");
  btn.setAttribute("aria-label", btn.title);
}

async function toggleManualLinkResolution(btn) {
    if (!getSettings()) return;
    const original = getSettings();
    const previous = original.manual_link_resolution_enabled;
    original.manual_link_resolution_enabled = btn.dataset.on !== "1";
    btn.disabled = true;
    try {
      if (!await saveAndReload() && getSettings() === original) {
        if (previous === undefined) delete original.manual_link_resolution_enabled;
        else original.manual_link_resolution_enabled = previous;
        renderManualLinkResolutionShortcut();
      }
    } catch (error) {
      if (getSettings() === original) {
        if (previous === undefined) delete original.manual_link_resolution_enabled;
        else original.manual_link_resolution_enabled = previous;
        renderManualLinkResolutionShortcut();
      }
      showAlert(window.wrelayT("保存失败"), window.wrelayT("配置保存失败"));
    }
}
async function toggleFailureNotification(btn) {
    if (!getSettings()) return;
    getSettings().failure_notification = Object.assign(
      {cooldown_seconds: 900},
      getSettings().failure_notification || {},
      {enabled: btn.dataset.on !== "1"},
    );
    await saveAndReload();
}
function canHandleQQShortcut(button) {
  return ["manualLinkResolutionShortcut", "btnFailureNotificationToggle", "failureNotificationShortcut"].includes(button.id);
}
async function handleQQShortcut(button) {
  if (button.id === "manualLinkResolutionShortcut") await toggleManualLinkResolution(button);
  else if (button.id === "btnFailureNotificationToggle" || button.id === "failureNotificationShortcut") await toggleFailureNotification(button);
}
return {renderFailureNotificationToggle, renderFailureNotificationShortcut, renderManualLinkResolutionShortcut, toggleManualLinkResolution, toggleFailureNotification, canHandleQQShortcut, handleQQShortcut};
}
