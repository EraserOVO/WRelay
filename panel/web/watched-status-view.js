function createWatchedStatusView({getSettings, setLatestYoutubeStatus, setLatestSteamStatus, xrssFmtTime, routedEnabledTotal, youtubeSourceId, conciseChainStatusError, setStatusCardAmbient, setOverviewRouteStatus, escapeHtml, renderChainStatusShortcut, renderPageCredentialShortcut}) {
function renderYoutubeStatus(st) {
  const badge = document.getElementById("youtubeBadge");
  if (!badge || !st) return;
  setLatestYoutubeStatus(st);
  const settings = getSettings();
  const botUp = st.bot_running === true;
  const pollTs = Number(st.last_poll_ts) || 0;
  const pollText = pollTs ? xrssFmtTime(pollTs) : "—";
  const pollTotal = Number(st.poll_progress?.total) || 0;
  const pollCompleted = Array.isArray(st.poll_progress?.completed) ? st.poll_progress.completed.filter(Boolean) : [];
  let enabledSources = st.sources_enabled;
  let srcText = "—";
  if (st.sources_total !== undefined) {
    srcText = st.sources_enabled + " / " + st.sources_total;
  } else if (settings && Array.isArray(settings.youtube_sources)) {
    const counts = routedEnabledTotal("youtube_sources", "youtube_forwarding_groups", "sources", function (item) { return item.id || youtubeSourceId(item.value); });
    enabledSources = counts.enabled;
    srcText = counts.enabled + " / " + counts.total;
  }

  let badgeText, badgeCls, failed = false, progressText = "";
  if (!botUp) {
    badgeText = "未运行";
    badgeCls = "badge neutral";
  } else if (st.ok === false) {
    const configFailed = !!st.config_error || st.last_result === "config_failed";
    badgeText = configFailed ? "账号配置读取失败" : "状态不可用";
    badgeCls = configFailed ? "badge off" : "badge warn";
    failed = configFailed;
  } else if (!st.running) {
    badgeText = "等待轮询启动";
    badgeCls = "badge warn";
  } else if (st.protection_error || st.last_result === "protection_failed") {
    badgeText = "投递保护异常";
    badgeCls = "badge off";
    failed = true;
  } else if (!st.qq_connected) {
    if (!pollTs) badgeText = "等待 QQ 连接";
    else if (st.last_result === "ok") badgeText = "YouTube 正常 · QQ 未连接";
    else badgeText = "YouTube 请求失败 · QQ 未连接";
    badgeCls = "badge warn";
  } else if (pollTotal > 0) {
    badgeText = "正在检查频道";
    badgeCls = "badge warn";
    progressText = window.wrelayT("已完成 ") + pollCompleted.length + "/" + pollTotal + window.wrelayT(" 个频道");
  } else if (st.last_result === "fetch_failed") {
    badgeText = "YouTube 请求失败";
    badgeCls = "badge off";
    failed = true;
  } else if (st.last_result === "parse_failed") {
    badgeText = "RSS 解析失败";
    badgeCls = "badge off";
    failed = true;
  } else if (enabledSources === 0) {
    badgeText = "无启用来源";
    badgeCls = "badge neutral";
  } else if (!pollTs) {
    badgeText = "等待首次检查结果";
    badgeCls = "badge warn";
  } else {
    badgeText = "运行中";
    badgeCls = "badge on";
  }
  badge.textContent = window.wrelayT(badgeText);
  badge.className = badgeCls;
  const errorHint = window.wrelayT(conciseChainStatusError(st, "YouTube"));
  badge.title = failed || st.ok === false ? errorHint : "";
  setStatusCardAmbient(badge, badgeCls === "badge on");
  const overviewYoutube = document.getElementById("overviewYoutube");
  setOverviewRouteStatus(overviewYoutube, window.wrelayT(badgeText), progressText || window.wrelayT("YouTube RSS"),
    badgeCls.includes("neutral") ? "neutral" : badgeCls.includes("on") ? "on" : badgeCls.includes("off") ? "off" : "warn");

  const summary = document.getElementById("youtubeSummary");
  if (summary) {
    const sendFailed = Number(st.last_failed_count) || 0;
    summary.classList.toggle("err", failed || (!progressText && sendFailed > 0) || st.ok === false);
    summary.removeAttribute("title");
    if (!botUp) {
      summary.textContent = "—";
    } else if (progressText) {
      const resultLabels = {
        ok: "正常",
        fetch_failed: "请求失败",
        parse_failed: "RSS 解析失败",
        protection_failed: "投递保护异常",
      };
      const failedCount = pollCompleted.filter(item => item.result !== "ok").length;
      const visibleResults = pollCompleted.slice(-3);
      const otherCount = pollCompleted.length - visibleResults.length;
      summary.innerHTML = '<strong>' + escapeHtml(progressText) + '</strong>'
        + (failedCount ? window.wrelayMarkup('<span class="rss-send-fail">检查失败 ') + failedCount + window.wrelayMarkup(' 个</span>') : '')
        + visibleResults.map(function (item) {
          const label = window.wrelayT(resultLabels[item.result] || "检查结束");
          return '<span>' + escapeHtml(item.name || item.id || "未命名频道") + ' · ' + escapeHtml(label) + '</span>';
        }).join("")
        + (otherCount ? window.wrelayMarkup('<span>还有 ') + otherCount + window.wrelayMarkup(' 个频道已完成</span>') : '');
    } else if (failed) {
      const configFailed = !!st.config_error || st.last_result === "config_failed";
      const protectionFailed = !configFailed && (!!st.protection_error || st.last_result === "protection_failed");
      const errorLabel = configFailed ? "账号配置读取失败" : protectionFailed ? "投递保护异常" : (st.last_result === "parse_failed" ? "解析异常" : "请求异常");
      summary.innerHTML = '<strong>' + window.wrelayT(errorLabel) + '</strong><span>' + escapeHtml(errorHint) + window.wrelayMarkup('</span><small class="xrss-time">上次轮询 ') + escapeHtml(pollText) + '</small>';
    } else if (st.ok === false) {
      summary.innerHTML = window.wrelayMarkup('<strong>请求异常</strong><span>') + escapeHtml(errorHint) + window.wrelayMarkup('</span><small class="xrss-time">上次轮询 ') + escapeHtml(pollText) + '</small>';
    } else if (sendFailed > 0) {
      summary.innerHTML = '<strong>' + escapeHtml(window.wrelayT("发送失败：{count}", {count: sendFailed})) + '</strong>' + window.wrelayMarkup('<small class="xrss-time">上次轮询 ') + escapeHtml(pollText) + '</small>';
    } else {
      summary.innerHTML = window.wrelayMarkup('<span>来源 ') + escapeHtml(srcText) + '</span>'
        + window.wrelayMarkup('<small class="xrss-time">上次轮询 ') + escapeHtml(pollText) + '</small>'
        + window.wrelayMarkup('<span>发现 ') + (Number(st.last_new_count) || 0) + window.wrelayMarkup(' 条</span>')
        + window.wrelayMarkup('<span>发送 ') + (Number(st.last_sent_count) || 0) + window.wrelayMarkup(' 条</span>')
        + window.wrelayMarkup('<span>积压 ') + (Number(st.protection_queue_pending) || 0) + window.wrelayMarkup(' 条</span>')
        + (sendFailed > 0 ? window.wrelayMarkup('<span class="rss-send-fail">发送失败 ') + sendFailed + window.wrelayMarkup(' 条</span>') : '');
    }
  }
  renderChainStatusShortcut();
  renderPageCredentialShortcut();
}

function renderSteamStatus(st) {
  const summary = document.getElementById("steamStatus");
  const badge = document.getElementById("steamBadge");
  const overview = document.getElementById("overviewSteam");
  const health = Array.isArray(st.source_health) ? st.source_health.filter(Boolean) : [];
  setLatestSteamStatus(st);
  const firstSourceError = health.find(item => item.error)?.error;
  const hasError = !!(st.ok === false || st.last_error || firstSourceError);
  const botUp = st.bot_running === true || (st.bot_running === undefined && st.running === true);
  const completedAt = Number(st.last_completed_poll_ts ?? st.last_poll_ts) || 0;
  let label = "运行中", state = "on", scanProgress = "";
  if (st.bot_running === false || (!botUp && !hasError)) {
    label = "未运行";
    state = "neutral";
  } else if (st.qq_connected === false) {
    label = "等待 QQ 连接";
    state = "warn";
  } else if (hasError) {
    const partial = firstSourceError && health.some(item => !item.error);
    label = partial ? "部分来源失败" : st.running === undefined ? "状态不可用" : "检查失败";
    state = "off";
  } else if (st.scanning) {
    label = completedAt ? "正在检查" : "正在首次检查";
    state = "warn";
    const total = Number(st.scan_total) || 0;
    if (total > 0) {
      const scanned = Math.max(0, Math.min(total, Number(st.scanned) || 0));
      scanProgress = window.wrelayT("已检查 ") + scanned + "/" + total + window.wrelayT(" 个游戏");
    }
  } else if (st.sources_enabled === 0) {
    label = "无启用来源";
    state = "neutral";
  } else if (!completedAt) {
    label = "等待首次检查";
    state = "warn";
  }

  const errorHint = state === "off" ? conciseChainStatusError({
    ...st, last_error: st.last_error || firstSourceError, last_result: st.running === true ? "fetch_failed" : "",
  }, "Steam") : "";
  const localizedLabel = window.wrelayT(label);
  const localizedErrorHint = errorHint ? window.wrelayT(errorHint) : "";
  const source = st.scanning ? String(st.current_source || "") : "";
  const tooltip = localizedErrorHint;
  setOverviewRouteStatus(overview, localizedLabel, scanProgress || window.wrelayT("Steam 游戏与商店监控"), state);
  if (overview) overview.title = tooltip;
  if (badge) {
    badge.textContent = localizedLabel;
    badge.className = "badge " + state;
    badge.title = tooltip;
  }
  if (summary) {
    summary.classList.toggle("err", state === "off");
    summary.dataset.state = state;
    summary.removeAttribute("title");
    const pollText = completedAt ? xrssFmtTime(completedAt) : "—";
    const lastPoll = window.wrelayMarkup('<small class="xrss-time">上次轮询 ') + escapeHtml(pollText) + '</small>';
    if (label === "未运行") {
      summary.textContent = "—";
    } else if (errorHint) {
      summary.innerHTML = '<strong>' + escapeHtml(localizedLabel) + '</strong><span>' + escapeHtml(localizedErrorHint) + '</span>' + lastPoll;
    } else {
      const scanDetails = [source, scanProgress].filter(Boolean).join(" · ");
      summary.innerHTML = (scanDetails ? '<span>' + escapeHtml(scanDetails) + '</span>' : '')
        + window.wrelayMarkup('<span>来源 ') + (Number(st.sources_enabled) || 0) + ' / ' + (Number(st.sources_total) || 0) + '</span>'
        + lastPoll
        + window.wrelayMarkup('<span>发现 ') + (Number(st.last_new_count) || 0) + window.wrelayMarkup(' 条</span>')
        + window.wrelayMarkup('<span>发送 ') + (Number(st.last_sent_count) || 0) + window.wrelayMarkup(' 条</span>')
        + window.wrelayMarkup('<span>积压 ') + (Number(st.protection_queue_pending) || 0) + window.wrelayMarkup(' 条</span>');
    }
  }
  renderChainStatusShortcut();
}

return {renderYoutubeStatus, renderSteamStatus};
}
