function createChainDetail({getActivePage, getLatestStatus, getLatestYoutubeStatus, getSettings, hasWorkingScheduledMessageGroup, enabledTotal, mcIcon, refreshSteamStatus, refreshYoutubeStatus}) {
function renderPageCredentialShortcut() {
  const activePage = getActivePage(), latestStatus = getLatestStatus(), latestYoutubeStatus = getLatestYoutubeStatus();
  const discord = document.getElementById("discordConfigShortcut");
  const youtube = document.getElementById("youtubeApiKeyShortcut");
  if (!discord || !youtube) return;
  const detailOpen = document.getElementById("chainDetailModal")?.style.display === "flex";
  discord.hidden = activePage !== "discord" || !detailOpen;
  youtube.hidden = activePage !== "youtube" || !detailOpen;
  const discordHealthy = !!(latestStatus && latestStatus.running === true
    && latestStatus.health && latestStatus.health.discord === true);
  discord.dataset.state = discordHealthy ? "on" : "neutral";
  discord.title = discordHealthy ? window.wrelayT("Discord Bot 凭据正常 · 已连接") : window.wrelayT("配置 Discord Bot 凭据");
  discord.setAttribute("aria-label", discordHealthy ? window.wrelayT("配置 Discord Bot 凭据：已连接") : window.wrelayT("配置 Discord Bot 凭据"));
  const youtubeHealthy = !!(latestYoutubeStatus && latestYoutubeStatus.data_api_healthy === true);
  youtube.dataset.state = youtubeHealthy ? "on" : "neutral";
  youtube.title = youtubeHealthy ? window.wrelayT("YouTube Data API Key 正常工作") : window.wrelayT("配置 YouTube Data API Key");
  youtube.setAttribute("aria-label", youtubeHealthy ? window.wrelayT("配置 YouTube Data API Key：工作正常") : window.wrelayT("配置 YouTube Data API Key"));
}

function renderChainStatusShortcut() {
  const activePage = getActivePage(), latestStatus = getLatestStatus(), settings = getSettings();
  const button = document.getElementById("chainStatusShortcut");
  if (!button) return;

  const scheduledShortcut = document.getElementById("scheduledMessageShortcut");
  if (scheduledShortcut) {
    const scheduledActive = latestStatus?.running === true
      && typeof hasWorkingScheduledMessageGroup === "function"
      && hasWorkingScheduledMessageGroup();
    scheduledShortcut.dataset.state = scheduledActive ? "on" : "neutral";
  }

  const pages = {
    discord: {kind: "discord", name: "Discord", target: "discordUpstreamCard"},
    x: {kind: "rss", name: "X", badge: "xrssBadge", summary: "xrssSummary", target: "xrssCard"},
    bilibili: {kind: "rss", name: "Bilibili", badge: "bilibiliBadge", summary: "bilibiliSummary", target: "bilibiliCard"},
    youtube: {kind: "rss", name: "YouTube", badge: "youtubeBadge", summary: "youtubeSummary", target: "youtubeCard"},
    steam: {kind: "steam", name: "Steam", icon: "rss", status: "steamStatus", target: "steamStatusCard"},
  };
  const page = pages[activePage];
  if (!page) {
    button.hidden = true;
    return;
  }

  button.hidden = false;
  button.dataset.target = page.target;
  button.setAttribute("aria-controls", page.target);
  if (page.kind === "discord") {
    const badge = document.getElementById("discordUpstreamBadge");
    const health = latestStatus?.health;
    const state = !latestStatus || !latestStatus.running ? "neutral" : !health ? "warn" : health.discord ? "on" : "warn";
    const label = !latestStatus ? "状态未知" : !latestStatus.running ? "机器人未运行" : !health ? "等待连接状态" : health.discord ? "Gateway 已连接" : health.discord_connecting ? "Gateway 连接中" : "Gateway 未连接";
    badge.className = "badge " + state;
    badge.textContent = window.wrelayT(label);
    const summary = document.getElementById("discordUpstreamSummary");
    if (summary) {
      const channels = settings && Array.isArray(settings.discord_channels) ? enabledTotal("discord_channels") : null;
      summary.textContent = channels ? window.wrelayT("启用频道 ") + channels.enabled + window.wrelayT(" / 配置 ") + channels.total + window.wrelayT(" · 未逐频道检测") : window.wrelayT("频道配置尚未读取");
    }
    button.dataset.state = state;
    button.title = page.name + " · " + window.wrelayT(label);
  } else if (page.kind === "steam") {
    const status = document.getElementById(page.status);
    const badge = document.getElementById("steamBadge");
    button.dataset.state = ["on", "off", "warn", "pending", "neutral"].find(function (state) {
      return badge && badge.classList.contains(state);
    }) || status?.dataset.state || "neutral";
    button.innerHTML = mcIcon("cloud-download", 18);
    button.title = page.name + " · " + window.wrelayT(badge?.textContent.trim() || "状态未知");
    button.setAttribute("aria-label", window.wrelayT("打开 Steam 运行状态详情"));
  } else {
    const badge = document.getElementById(page.badge);
    let state = "neutral";
    if (badge && badge.classList.contains("on")) {
      state = "on";
    } else if (badge && badge.classList.contains("off")) {
      state = "off";
    } else if (badge && badge.classList.contains("warn")) {
      state = "warn";
    }
    button.dataset.state = state;
    button.innerHTML = mcIcon("cloud-download", 18);
    button.title = page.name + " · " + window.wrelayT(badge?.textContent.trim() || "状态未知");
    button.setAttribute("aria-label", window.wrelayT("打开") + page.name + window.wrelayT(" 上游状态详情"));
  }
  if (page.kind !== "discord" && button.dataset.state === "on") {
    const summary = document.getElementById(page.summary || page.status);
    if (!summary || !summary.textContent.includes("上次轮询") || summary.textContent.includes("上次轮询 —")) {
      button.dataset.state = "pending";
      button.title = page.name + " · " + window.wrelayT("等待首次轮询");
    }
  }
  button.innerHTML = mcIcon("cloud-download", 18);
  button.setAttribute("aria-label", window.wrelayT("打开") + page.name + window.wrelayT(" 上游状态详情"));
}

let chainDetailPlaceholder = null;
let chainDetailCard = null;
let chainDetailDisplay = "";
let chainDetailHeadingPlaceholder = null;

function openChainDetailModal(cardId) {
  const card = document.getElementById(cardId);
  const overlay = document.getElementById("chainDetailModal");
  const body = document.getElementById("chainDetailBody");
  const title = document.getElementById("chainDetailTitle");
  if (!card || !overlay || !body || !title) return;

  renderChainStatusShortcut();
  const heading = card.querySelector(":scope > h2");
  title.textContent = heading ? heading.textContent.trim() : window.wrelayT("链路详情");
  overlay.classList.toggle("scheduled-message-detail", cardId === "scheduledMessageCard");
  if (cardId === "scheduledMessageCard") {
    const scheduledHeading = card.querySelector(".scheduled-message-workspace-heading");
    if (scheduledHeading) {
      chainDetailHeadingPlaceholder = document.createComment("Scheduled message heading position");
      scheduledHeading.before(chainDetailHeadingPlaceholder);
      title.hidden = true;
      title.parentElement.append(scheduledHeading);
      overlay.querySelector(".chain-detail-modal").setAttribute("aria-labelledby", "scheduledMessageHeading");
    }
  }
  chainDetailPlaceholder = document.createComment("Chain detail card position");
  card.before(chainDetailPlaceholder);
  chainDetailCard = card;
  chainDetailDisplay = card.style.display;
  card.style.display = "";
  body.replaceChildren(card);
  overlay.style.display = "flex";
  renderPageCredentialShortcut();
  overlay.querySelector(".modal-x")?.focus();
  if (cardId === "steamStatusCard") void refreshSteamStatus();
  else if (cardId === "youtubeCard") void refreshYoutubeStatus();
}

document.getElementById("chainDetailModal")?.addEventListener("click", function (event) {
  if (event.target === this) closeChainDetailModal();
});

function closeChainDetailModal() {
  const overlay = document.getElementById("chainDetailModal");
  const body = document.getElementById("chainDetailBody");
  if (!overlay) return;
  overlay.style.display = "none";
  const title = document.getElementById("chainDetailTitle");
  const scheduledHeading = overlay.querySelector(".scheduled-message-workspace-heading");
  if (scheduledHeading && chainDetailHeadingPlaceholder?.parentNode) {
    chainDetailHeadingPlaceholder.replaceWith(scheduledHeading);
  }
  chainDetailHeadingPlaceholder = null;
  if (title) title.hidden = false;
  overlay.querySelector(".chain-detail-modal")?.setAttribute("aria-labelledby", "chainDetailTitle");
  if (chainDetailCard && chainDetailPlaceholder?.parentNode) {
    chainDetailPlaceholder.replaceWith(chainDetailCard);
    chainDetailCard.style.display = chainDetailDisplay;
  } else if (chainDetailCard && body) {
    body.append(chainDetailCard);
  }
  chainDetailCard = null;
  chainDetailPlaceholder = null;
  renderPageCredentialShortcut();
}

function installChainDetailShortcuts() {
  const chainStatusShortcut = document.getElementById("chainStatusShortcut");
  if (chainStatusShortcut) chainStatusShortcut.addEventListener("click", function () {
    const target = chainStatusShortcut.dataset.target;
    if (target) openChainDetailModal(target);
  });
  document.getElementById("scheduledMessageShortcut")?.addEventListener("click", function () {
    openChainDetailModal("scheduledMessageCard");
  });
}
return {openChainDetailModal, closeChainDetailModal, renderChainStatusShortcut, renderPageCredentialShortcut, installChainDetailShortcuts};
}
