function createPageView({isDesktopHost, renderLatestRecentMessage}) {
  function isValidPage(page) { return ["overview", "discord", "x", "bilibili", "youtube", "steam", "qq", "settings"].includes(page); }
  function renderPageLayout(activePage) {
  const pageInfo = {
    overview: [window.wrelayT("总览"), window.wrelayT("查看各转发链路与机器人运行状态")],
    discord: ["Discord → QQ", window.wrelayT("管理频道、接收群与转发组")],
    x: ["X → QQ", window.wrelayT("管理 X 来源、接收群与转发组")],
    bilibili: ["Bilibili → QQ", window.wrelayT("管理 Bilibili 来源、接收群与转发组")],
    youtube: ["YouTube → QQ", window.wrelayT("管理 YouTube 频道、接收群与转发组")],
    steam: ["Steam → QQ", window.wrelayT("管理 Steam 来源、接收群与转发组")],
    qq: ["QQ → QQ", window.wrelayT("管理授权用户的手动转发目标")],
    settings: [window.wrelayT("设置"), window.wrelayT("应用偏好、连接与维护")],
  };
  document.body.dataset.activePage = activePage;
  document.getElementById("activePageTitle").textContent = pageInfo[activePage][0];
  document.getElementById("activePageDescription").textContent = pageInfo[activePage][1];
  document.getElementById("pageOverview").style.display = activePage === "overview" ? "" : "none";
  document.getElementById("pageDiscord").style.display = activePage === "discord" ? "" : "none";
  document.getElementById("pageX").style.display = activePage === "x" ? "" : "none";
  document.getElementById("pageBilibili").style.display = activePage === "bilibili" ? "" : "none";
  document.getElementById("pageYoutube").style.display = activePage === "youtube" ? "" : "none";
  document.getElementById("pageSteam").style.display = activePage === "steam" ? "" : "none";
  document.getElementById("pageQQ").style.display = activePage === "qq" ? "" : "none";
  document.getElementById("pageSettings").style.display = activePage === "settings" ? "" : "none";
  const runtimeCards = document.querySelector(".cardrow");
  if (runtimeCards) runtimeCards.style.display = activePage === "settings" ? "none" : "";
  document.getElementById("recentMessageCard").style.display = activePage === "overview" ? "" : "none";
  renderLatestRecentMessage();
  // 桌面版将 RSS 与 Steam 详情卡收在状态栏入口内；普通网页仍在对应链路页显示。
  const showInlineChainDetails = !isDesktopHost;
  const xrssCard = document.getElementById("xrssCard");
  if (xrssCard) xrssCard.style.display = showInlineChainDetails && activePage === "x" ? "" : "none";
  const bilibiliCard = document.getElementById("bilibiliCard");
  if (bilibiliCard) bilibiliCard.style.display = showInlineChainDetails && activePage === "bilibili" ? "" : "none";
  const youtubeCard = document.getElementById("youtubeCard");
  if (youtubeCard) youtubeCard.style.display = showInlineChainDetails && activePage === "youtube" ? "" : "none";
  const steamCard = document.getElementById("steamStatusCard");
  if (steamCard) steamCard.style.display = showInlineChainDetails && activePage === "steam" ? "" : "none";
  const scheduledCard = document.getElementById("scheduledMessageCard");
  if (scheduledCard) scheduledCard.style.display = !isDesktopHost && activePage === "qq" ? "" : "none";
  const scheduledShortcut = document.getElementById("scheduledMessageShortcut");
  if (scheduledShortcut) scheduledShortcut.hidden = !isDesktopHost || activePage !== "qq";
  document.querySelectorAll('#pageTabs [data-kind="pageTab"]').forEach(function (btn) {
    btn.classList.toggle("active", btn.dataset.page === activePage);
    if (btn.dataset.page === activePage) btn.setAttribute("aria-current", "page");
    else btn.removeAttribute("aria-current");
  });
  }
  return {isValidPage, renderPageLayout};
}

function createPageCoordinator({isDesktopHost, getStorage, storageKey, createHistory, view, closeDetail, renderOverviewCounts, renderStatus, getLatestStatus, renderShortcuts, renderSteamPage, hasSettings, refreshWatchedChainStatuses, refreshYoutubeStatus, refreshSteamStatus}) {
  let activePage = isDesktopHost ? "overview" : "discord";
  try {
    const savedPage = getStorage().getItem(storageKey);
    if (!isDesktopHost && view.isValidPage(savedPage)) activePage = savedPage;
  } catch (e) {}
  const history = createHistory({initialPage: activePage, isDesktopHost, setActivePage});

  function setActivePage(page, fromHistory = false) {
    const nextPage = view.isValidPage(page) ? page : "discord";
    history.record(nextPage, activePage, fromHistory);
    activePage = nextPage;
    closeDetail();
    try { getStorage().setItem(storageKey, activePage); } catch (e) {}
    view.renderPageLayout(activePage);
    renderOverviewCounts();
    const latestStatus = getLatestStatus();
    if (latestStatus) renderStatus(latestStatus);
    renderShortcuts();
    if (activePage === "steam") renderSteamPage();
    if (hasSettings()) {
      if (activePage === "overview") void refreshWatchedChainStatuses();
      else if (activePage === "youtube") void refreshYoutubeStatus();
      else if (activePage === "steam") void refreshSteamStatus();
    }
  }

  return {getActivePage: () => activePage, setActivePage, installMouseNavigation: history.installMouseNavigation};
}

function createLanguageRefresh({isInitializing, pageCoordinator, statusCache, renderXStatus, renderBilibiliStatus, renderYoutubeStatus, renderSteamStatus, isDiagnosticOpen, renderDiagnostic}) {
  function refresh() {
    if (isInitializing()) return;
    pageCoordinator.setActivePage(pageCoordinator.getActivePage(), true);
    if (statusCache.latestXStatus) renderXStatus(statusCache.latestXStatus);
    if (statusCache.latestBilibiliStatus) renderBilibiliStatus(statusCache.latestBilibiliStatus);
    if (statusCache.latestYoutubeStatus) renderYoutubeStatus(statusCache.latestYoutubeStatus);
    if (statusCache.latestSteamStatus) renderSteamStatus(statusCache.latestSteamStatus);
    if (statusCache.latestStatus && isDiagnosticOpen()) renderDiagnostic(statusCache.latestStatus);
  }
  return {refresh};
}
