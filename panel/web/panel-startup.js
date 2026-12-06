function createPanelStartup({isDesktopHost: IS_DESKTOP_HOST, updatePollIntervalMs: UPDATE_POLL_INTERVAL_MS, qqWorkspaceState, pageCoordinator, setActivePage, beginPanelLoading, endPanelLoading, jget, setSettings, currentQQBotId, renderQQBotWorkspace, renderSettings, renderOverviewCounts, showAlert, refreshWatchedChainStatuses, refreshYoutubeStatus, refreshSteamStatus, loadAppInfo, resumeUpdateProgressIfRunning, checkForUpdates, refreshChannelNames, refreshStatus, refreshIdentities, refreshXStatus, refreshBilibiliStatus, refreshMaintenance, refreshMessageTrace}) {
  let pollingStarted = false;
async function init() {
  // 防重复启动：无论 init() 被调用多少次（重复加载/脚本二次执行），
  // 轮询定时器只创建一套，避免 /api/status → /api/health 出现多重轮询。
  if (pollingStarted) return;
  pollingStarted = true;
  document.body.classList.add("panel-initializing");
  beginPanelLoading("正在加载配置…");
  try {
    // 桌面端默认总览，并记忆页面选择。
    setActivePage(pageCoordinator.getActivePage());
    const qqConfig = await jget("/api/bot/qq-config");
    qqWorkspaceState.qqBotIds = qqConfig && qqConfig.ok && Array.isArray(qqConfig.bot_ids) ? qqConfig.bot_ids.map(String) : [];
    qqWorkspaceState.qqBotAccounts = qqConfig && qqConfig.ok && Array.isArray(qqConfig.bots)
      ? qqConfig.bots.map(function (bot) { return {appid: bot.appid || "", name: bot.name || ""}; }) : [];
    const personalConfig = await jget("/api/personal-qq/config");
    if (personalConfig.ok) {
      qqWorkspaceState.personalQQConnections = personalConfig.connections || [];
      qqWorkspaceState.qqBotIds.push(...qqWorkspaceState.personalQQConnections.map(item => "personal:" + item.uin));
    }
    const api = window.pywebview && window.pywebview.api;
    if (IS_DESKTOP_HOST && api && api.get_desktop_preferences) {
      try {
        const preferences = await api.get_desktop_preferences();
        if (preferences && qqWorkspaceState.qqBotIds.includes(preferences.last_qq_bot)) {
          qqWorkspaceState.activeQQBotId = preferences.last_qq_bot;
        }
      } catch (error) { /* fall back to the browser selection */ }
    }
    currentQQBotId();
    renderQQBotWorkspace();
    const settings = await jget("/api/settings");
    setSettings(settings);
    if (settings.ok === false) { const message = settings.msg; setSettings(null); throw new Error(message); }
    renderSettings();
    renderOverviewCounts();
    if (settings._profile_warnings?.length) showAlert(window.wrelayT("配置迁移提示"), settings._profile_warnings.join("\n"));
  } catch (err) { showAlert(window.wrelayT("配置读取失败"), err.message); }
  finally {
    endPanelLoading();
    document.body.classList.remove("panel-initializing");
  }
  void refreshWatchedChainStatuses();
  setInterval(refreshYoutubeStatus, 10000);
  setInterval(refreshSteamStatus, 10000);
  await loadAppInfo();
  if (IS_DESKTOP_HOST) {
    // 恢复未完成的下载/安装状态后立即检查，并每 6 小时自动轮询一次。
    void resumeUpdateProgressIfRunning().finally(function () { void checkForUpdates(); });
    setInterval(function () { void checkForUpdates(); }, UPDATE_POLL_INTERVAL_MS);
  }
  await refreshChannelNames();
  await refreshStatus();
  setInterval(refreshStatus, 3000);
  await refreshIdentities();
  setInterval(refreshIdentities, 30000);
  // X RSS 状态卡片：独立轻量轮询（只更新卡片文本，10 秒足够）
  await refreshXStatus();
  setInterval(refreshXStatus, 10000);
  // Bilibili RSS 状态卡片：与 X RSS 相同的轻量轮询
  await refreshBilibiliStatus();
  setInterval(refreshBilibiliStatus, 10000);
  await refreshMaintenance();
  setInterval(refreshMaintenance, 10000);
  await refreshMessageTrace();
  setInterval(refreshMessageTrace, 10000);
}

  return {init};
}
