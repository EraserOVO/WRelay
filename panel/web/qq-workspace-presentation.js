function createQQWorkspacePresentation({setSelectedBotStatusState, renderStatusSheenToggle, isStatusSheenEnabled, beginPanelLoading, endPanelLoading, clearLatestStatus, clearLatestChainStatuses, clearChannelNames, renderMessageTrace, setStatusCardAmbient, setOverviewRouteStatus, renderSettings, renderOverviewCounts, renderQQBotWorkspace, refreshStatus, refreshXStatus, refreshBilibiliStatus, refreshYoutubeStatus, refreshSteamStatus, refreshMessageTrace, refreshChannelNames, pauseSteamDraft, resumeSteamDraft}) {
  const select = document.getElementById("qqBotWorkspace");
  function bind(switchWorkspace) {
    if (select) select.addEventListener("change", event => switchWorkspace(event.target.value));
  }
  function pause() { pauseSteamDraft(); }
  function prepare() {
    setSelectedBotStatusState("neutral");
    renderStatusSheenToggle(isStatusSheenEnabled());
  }
  function begin() {
    document.body.classList.add("workspace-switching");
    beginPanelLoading("正在切换账号…", true);
    if (select) select.disabled = true;
  }
  function clearPreviousStatus() {
    clearLatestStatus();
    renderMessageTrace(null);
    ["statsToday", "statsTotal", "statsFailed"].forEach(function (id) {
      const el = document.getElementById(id);
      if (el) { el.textContent = "—"; el.title = window.wrelayT("正在读取当前账号"); }
    });
  }
  function showLoadedWorkspace() {
    clearLatestChainStatuses();
    clearChannelNames();
    const robotBadge = document.getElementById("badge"), pidInfo = document.getElementById("pidinfo");
    if (robotBadge) { robotBadge.textContent = window.wrelayT("等待状态"); robotBadge.className = "badge neutral"; robotBadge.title = ""; setStatusCardAmbient(robotBadge, false); }
    if (pidInfo) pidInfo.textContent = "—";
    ["overviewDiscord", "overviewQQ"].forEach(function (id) {
      const overview = document.getElementById(id);
      if (overview) { overview.title = ""; setOverviewRouteStatus(overview, window.wrelayT("等待状态"), "", "neutral"); }
    });
    [["xrssBadge", "xrssSummary", "overviewX", "X RSS"],
     ["bilibiliBadge", "bilibiliSummary", "overviewBilibili", "Bilibili RSS"],
     ["youtubeBadge", "youtubeSummary", "overviewYoutube", "YouTube RSS"],
     ["steamBadge", "steamStatus", "overviewSteam", "Steam 游戏与商店监控"]].forEach(function ([badgeId, summaryId, overviewId, detail]) {
      const badge = document.getElementById(badgeId), summary = document.getElementById(summaryId);
      if (badge) { badge.textContent = window.wrelayT("等待状态"); badge.className = "badge neutral"; badge.title = ""; }
      if (summary) { summary.textContent = "—"; summary.classList.remove("err"); summary.title = ""; summary.dataset.state = "neutral"; }
      const overview = document.getElementById(overviewId);
      if (overview) { overview.title = ""; setOverviewRouteStatus(overview, window.wrelayT("等待状态"), window.wrelayT(detail), "neutral"); }
    });
    renderSettings();
    renderOverviewCounts();
  }
  function finish() {
    endPanelLoading();
    document.body.classList.remove("workspace-switching");
    renderQQBotWorkspace();
    resumeSteamDraft();
  }
  function refresh() {
    void Promise.allSettled([refreshStatus(), refreshXStatus(), refreshBilibiliStatus(), refreshYoutubeStatus(), refreshSteamStatus(), refreshMessageTrace(), refreshChannelNames()]);
  }
  return {bind, pause, prepare, begin, clearPreviousStatus, showLoadedWorkspace, finish, refresh};
}
