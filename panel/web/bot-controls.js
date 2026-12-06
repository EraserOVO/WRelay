function createBotControls({postBotLifecycle, jpost, sleep, refreshStatus, refreshWatchedChainStatuses, renderAutostart, showAlert}) {
async function runBotAction(url, title, fallback) {
  try {
    const r = await postBotLifecycle(url);
    if (!r.ok) showAlert(title, r.msg || fallback);
  } catch (e) {
    showAlert(title, window.wrelayT("桌面管理功能不可用，请重新打开 WRelay"));
  }
}

const botButtonIds = new Set(["btnStart", "btnStop", "btnRestart", "btnSettingsAutostart", "btnRestartPanel"]);
function canHandleBotButton(id) { return botButtonIds.has(id); }
async function handleBotButton(btn) {
  if (btn.id === "btnStart") {
    await runBotAction("/api/bot/start", "启动失败", "启动机器人失败");
    await sleep(800);
    await Promise.all([refreshStatus(), refreshWatchedChainStatuses()]);
  } else if (btn.id === "btnStop") {
    await runBotAction("/api/bot/stop", "停止失败", "停止机器人失败");
    await sleep(800); await refreshStatus();
  } else if (btn.id === "btnRestart") {
    await runBotAction("/api/bot/restart", "重启失败", "重启机器人失败");
    await sleep(1500);
    await Promise.all([refreshStatus(), refreshWatchedChainStatuses()]);
  } else if (btn.id === "btnSettingsAutostart") {
    const stateButton = document.getElementById("btnSettingsAutostart");
    const enabled = stateButton.dataset.on !== "1";
    btn.disabled = true;
    stateButton.disabled = true;
    let r;
    try { r = await jpost("/api/autostart/set", {enabled: enabled}); }
    catch (err) { r = {ok: false}; }
    if (!r || !r.ok) showAlert(window.wrelayT("设置失败"), window.wrelayT("设置开机自启失败"));
    renderAutostart(stateButton, r && r.ok ? !!r.enabled : stateButton.dataset.on === "1");
    stateButton.disabled = false;
    btn.disabled = false;
  } else if (btn.id === "btnRestartPanel") {
    btn.disabled = true;
    try {
      const r = await jpost("/api/panel/restart");
      if (r.ok) {
        await sleep(3000);
        location.reload();
      } else {
        btn.disabled = false;
        showAlert(window.wrelayT("重启失败"), r.msg || window.wrelayT("重启失败"));
      }
    } catch (err) {
      btn.disabled = false;
      showAlert(window.wrelayT("重启失败"), window.wrelayT("请求失败，面板可能已离线"));
    }
  }
}
async function handleLogLevelChange(el) {
  if (el.id === "logLevel") {
    const r = await jpost("/api/bot/loglevel", {level: el.value});
    if (!r.ok) showAlert(window.wrelayT("设置失败"), r.msg || window.wrelayT("设置失败"));
    await refreshStatus();
    return;
  }
}
return {canHandleBotButton, handleBotButton, handleLogLevelChange};
}
