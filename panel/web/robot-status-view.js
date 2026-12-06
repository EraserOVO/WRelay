function createStatusAppearance() {
  let failurePreview = false, lastHealthy = false, lastFailed = false, selectedState = "neutral";
  function setStatusCardAmbient(badge, healthy, failed, warning) {
    const card = badge && badge.closest(".card");
    const isMainStatus = badge && badge.id === "badge";
    if (isMainStatus) { lastHealthy = !!healthy; lastFailed = !!failed; }
    const showFailure = !!failed || !!(badge && badge.classList.contains("off")) || (isMainStatus && failurePreview);
    const showWarning = !showFailure && (!!warning || !!(badge && badge.classList.contains("warn")));
    if (card) {
      card.classList.toggle("status-failure-active", showFailure);
      card.classList.toggle("status-warning-active", showWarning);
      card.classList.toggle("status-ambient-active", !!healthy && !showFailure && !showWarning);
    }
  }
  function updatePreview() { setStatusCardAmbient(document.getElementById("badge"), lastHealthy, lastFailed); }
  function toggleFailurePreview() { failurePreview = !failurePreview; updatePreview(); }
  function clearFailurePreview() { failurePreview = false; updatePreview(); }
  function renderStatusSheenToggle(on) {
    const btn = document.getElementById("btnStatusSheenToggle");
    if (!btn) return;
    const row = btn.closest(".settings-row");
    if (row) {
      const state = on ? selectedState : "neutral";
      row.classList.toggle("status-sheen-row-active", state === "on");
      row.classList.toggle("status-warning-active", state === "warn");
      row.classList.toggle("status-failure-active", state === "off");
    }
    btn.dataset.on = on ? "1" : "0";
    btn.setAttribute("aria-checked", String(!!on));
    const label = window.wrelayT("界面动画：") + (on ? window.wrelayT("已开启") : window.wrelayT("已关闭"));
    btn.title = label;
    btn.setAttribute("aria-label", label);
  }
  return {setStatusCardAmbient, renderStatusSheenToggle, setSelectedBotStatusState: value => { selectedState = value; }, toggleFailurePreview, clearFailurePreview};
}

function createRobotStatusView({updateQQStatus, setSelectedBotStatusState, getActivePage, shouldFollowLog, renderQQBotWorkspace, currentQQBotId, setStatusCardAmbient, renderStatusSheenToggle, isStatusSheenEnabled, renderTranslationRuntimeStatus, renderAutostart, setOverviewRouteStatus, renderPageCredentialShortcut, renderChainStatusShortcut}) {
function renderStatus(st) {
  const b = document.getElementById("badge");
  const h = st.health;
  const qqAggregateStatusKnown = !!(h && typeof h.qq === "boolean");
  const qqAggregateConnected = qqAggregateStatusKnown && h.qq;
  const qqBotStatusKnown = !!(h && Array.isArray(h.qq_bots));
  const connectedQQBotIds = qqBotStatusKnown ? h.qq_bots.map(String) : [];
  updateQQStatus({qqAggregateStatusKnown, qqAggregateConnected, qqBotStatusKnown, connectedQQBotIds});
  renderQQBotWorkspace();
  const selectedBot = currentQQBotId();
  const selectedBotConnected = selectedBot
    ? (qqBotStatusKnown ? connectedQQBotIds.includes(selectedBot) : !!(h && h.qq))
    : !!(h && h.qq);
  let statusDetail = "已停止";
  if (st.running) {
    document.getElementById("btnStart").disabled = true;
    document.getElementById("btnStop").disabled = false;
    document.getElementById("btnRestart").disabled = false;
    if (getActivePage() === "x" || getActivePage() === "qq") {
      // X → QQ / QQ → QQ 页面只关心 QQ 连接状态，不显示无关的 Discord 状态。
      if (h && selectedBotConnected) {
        statusDetail = "运行中";
        b.className = "badge on";
      } else if (h) {
        statusDetail = selectedBot ? "运行中（当前 QQ Bot 未连接）" : "运行中（QQ 未连接）";
        b.className = "badge warn";
      } else {
        statusDetail = "运行中（检测中…）";
        b.className = "badge warn";
      }
    } else if (h && h.discord && selectedBotConnected) {
      statusDetail = "运行中";
      b.className = "badge on";
    } else if (h) {
      statusDetail = h.discord
        ? (selectedBot ? "运行中（当前 QQ Bot 未连接）" : "运行中（QQ 未连接）")
        : selectedBotConnected ? "运行中（Discord 未连接）" : "运行中（未连接）";
      b.className = "badge warn";
    } else {
      statusDetail = "运行中（检测中…）";
      b.className = "badge warn";
    }
  } else {
    b.className = "badge neutral";
    document.getElementById("btnStart").disabled = false;
    document.getElementById("btnStop").disabled = true;
    document.getElementById("btnRestart").disabled = true;
  }
  b.textContent = st.running ? window.wrelayT("运行中") : window.wrelayT("已停止");
  const statusHint = statusDetail === "已停止" || statusDetail === "运行中"
    ? "" : statusDetail.replace(/^运行中（(.+)）$/, "$1");
  b.title = statusHint ? window.wrelayT(statusHint) : "";
  const pid = document.getElementById("pidinfo");
  pid.textContent = st.pid ? String(st.pid) : "—";
  pid.title = st.pid ? "" : window.wrelayT("机器人进程尚未启动");
  // The compact RSS/QQ pages separate process state from the Bot selector's
  // connection state. Keep all backend-derived decisions and controls unchanged.
  if (document.body.classList.contains("desktop-host") && ["discord", "x", "bilibili", "youtube", "qq"].includes(getActivePage())) {
    b.className = st.running ? "badge on" : "badge neutral";
  }
  const needsDiscord = getActivePage() === "discord" || getActivePage() === "overview";
  const statusCardHealthy = st.running && selectedBotConnected && (!needsDiscord || !!(h && h.discord));
  const qqConnectionPending = !!(h && h.qq_connecting);
  const discordConnectionPending = !!(h && h.discord_connecting);
  const statusCardFailed = st.running && !!h && (
    (!selectedBotConnected && !qqConnectionPending)
    || (needsDiscord && !h.discord && !discordConnectionPending)
  );
  const statusCardWarning = st.running && !statusCardHealthy && !statusCardFailed;
  const selectedBotStatusState = !st.running ? "neutral"
    : selectedBotConnected ? "on"
    : !h || qqConnectionPending ? "warn" : "off";
  setSelectedBotStatusState(selectedBotStatusState);
  setStatusCardAmbient(b, statusCardHealthy, statusCardFailed, statusCardWarning);
  renderStatusSheenToggle(isStatusSheenEnabled());
  const stats = st.stats || {};
  const retry = (st.health && st.health.retry) || {};
  const statValues = {
    statsToday: Number(stats.today_forwarded) || 0,
    statsTotal: Number(stats.total_forwarded) || 0,
    statsFailed: Number(stats.total_failed) || 0,
  };
  Object.keys(statValues).forEach(function (id) {
    const value = document.getElementById(id);
    if (!value) return;
    value.textContent = statValues[id].toLocaleString("zh-CN");
    value.title = "";
  });
  const failedStat = document.getElementById("statsFailed");
  if (failedStat && Number(retry.pending_entries) > 0) {
    failedStat.title = "";
  }
  const lvlEl = document.getElementById("logLevel");
  if (lvlEl && st.level) lvlEl.value = st.level;
  const hint = document.getElementById("managedHint");
  hint.textContent = st.running && !st.managed
    ? window.wrelayT("机器人由其他方式启动，面板无法完全控制；请先手动停止后再接管。")
    : "";
  const el = document.getElementById("log");
  const stick = shouldFollowLog();
  el.textContent = st.log || window.wrelayT("（暂无日志）");
  if (stick) el.scrollTop = el.scrollHeight;
  renderTranslationRuntimeStatus(st);
  renderAutostart(document.getElementById("btnSettingsAutostart"), st.autostart);
  const overviewDiscord = document.getElementById("overviewDiscord");
  if (!st.running) {
    setOverviewRouteStatus(overviewDiscord, window.wrelayT("机器人未运行"), "", "neutral");
  } else if (!h) {
    setOverviewRouteStatus(overviewDiscord, window.wrelayT("连接状态待恢复"), "", "warn");
  } else if (h.discord && selectedBotConnected) {
    setOverviewRouteStatus(overviewDiscord, window.wrelayT("已连接"), window.wrelayT("Discord → 当前 QQ Bot"), "on");
  } else if (h.discord) {
    setOverviewRouteStatus(overviewDiscord, window.wrelayT("未连接"), window.wrelayT("当前 QQ Bot"), "warn");
  } else if (selectedBotConnected) {
    setOverviewRouteStatus(overviewDiscord, window.wrelayT("未连接"), "Discord", "warn");
  } else {
    setOverviewRouteStatus(overviewDiscord, window.wrelayT("未连接"), window.wrelayT("Discord · 当前 QQ Bot"), "warn");
  }
  const overviewQQ = document.getElementById("overviewQQ");
  if (!st.running) {
    setOverviewRouteStatus(overviewQQ, window.wrelayT("机器人未运行"), "", "neutral");
  } else if (!h) {
    setOverviewRouteStatus(overviewQQ, window.wrelayT("连接状态待恢复"), "", "warn");
  } else if (selectedBotConnected) {
    setOverviewRouteStatus(overviewQQ, window.wrelayT("已连接"), window.wrelayT("授权手动转发"), "on");
  } else {
    setOverviewRouteStatus(overviewQQ, window.wrelayT("未连接"), selectedBot ? window.wrelayT("当前 QQ Bot") : "QQ Bot", "warn");
  }
  renderPageCredentialShortcut();
  renderChainStatusShortcut();
}

return {renderStatus};
}
