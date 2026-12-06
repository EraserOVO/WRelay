function createRssStatusView({getSettings, getWorkspace, setLatestXStatus, setLatestBilibiliStatus, jget, xrssFmtTime, routedEnabledTotal, xSourceKey, bilibiliSourceId, conciseChainStatusError, setStatusCardAmbient, setOverviewRouteStatus, escapeHtml, renderChainStatusShortcut}) {
let xRequest = 0, xAccepted = 0, bilibiliRequest = 0, bilibiliAccepted = 0;
function renderXStatus(st) {
  const badge = document.getElementById("xrssBadge");
  if (!badge || !st) return;
  setLatestXStatus(st);
  const settings = getSettings();

  const botUp = st.bot_running === true;
  const pollTs = Number(st.last_poll_ts) || 0;
  const pollText = pollTs ? xrssFmtTime(pollTs) : "—";

  // 订阅源：接口值（bot 当前实际读到）优先，面板 settings 兜底
  let srcText = "—";
  if (st.sources_total !== undefined) {
    srcText = st.sources_enabled + " / " + st.sources_total;
  } else if (settings && Array.isArray(settings.x_rss_sources)) {
    const counts = routedEnabledTotal("x_rss_sources", "x_forwarding_groups", "sources", function (item) { return xSourceKey(item.source); });
    srcText = counts.enabled + " / " + counts.total;
  }

  // 徽章：真实运行状态（写死「轮询中」已废弃）。
  // 优先级：bot 停止 > bot 接口不可用 > 轮询循环未启动（等 QQ） >
  // QQ 掉线（RSS 可能仍正常，必须与「运行中」区分）> 拉取/解析失败 > 运行中
  let badgeText, badgeCls, failed = false;
  if (!botUp) {
    badgeText = "未运行";
    badgeCls = "badge neutral";
  } else if (st.ok === false) {
    const configFailed = !!st.config_error || st.last_result === "config_failed";
    badgeText = configFailed ? "账号配置读取失败" : "状态不可用";
    badgeCls = configFailed ? "badge off" : "badge warn";
    failed = configFailed;
  } else if (!st.running) {
    // 轮询任务在应用启动时创建；此分支表示任务尚未运行
    badgeText = "等待 QQ 连接";
    badgeCls = "badge warn";
  } else if (st.protection_error) {
    badgeText = "投递保护异常";
    badgeCls = "badge off";
    failed = true;
  } else if (!st.qq_connected) {
    if (!pollTs) badgeText = "等待 QQ 连接";
    else if (st.last_result === "ok") badgeText = "RSS 正常 · QQ 未连接";
    else if (st.last_result === "pending") badgeText = "等待 RSSHub 启动 · QQ 未连接";
    else badgeText = "RSSHub 请求失败 · QQ 未连接";
    badgeCls = "badge warn";
  } else if (st.last_result === "pending") {
    // 启动宽限期内 RSSHub 尚未就绪，不算失败
    badgeText = "等待 RSSHub 启动";
    badgeCls = "badge warn";
  } else if (st.last_result === "fetch_failed") {
    badgeText = "RSSHub 请求失败";
    badgeCls = "badge off";
    failed = true;
  } else if (st.last_result === "parse_failed") {
    badgeText = "RSS 解析失败";
    badgeCls = "badge off";
    failed = true;
  } else {
    badgeText = "运行中";
    badgeCls = "badge on";
  }
  badge.textContent = window.wrelayT(badgeText);
  badge.className = badgeCls;
  const errorHint = window.wrelayT(conciseChainStatusError(st, "X"));
  badge.title = failed || st.ok === false ? errorHint : "";
  setStatusCardAmbient(badge, badgeCls === "badge on");
  const overviewX = document.getElementById("overviewX");
  setOverviewRouteStatus(overviewX, window.wrelayT(badgeText), window.wrelayT("X RSS"),
    badgeCls.includes("neutral") ? "neutral" : badgeCls.includes("on") ? "on" : badgeCls.includes("off") ? "off" : "warn");

  // 摘要行：正常态一行概况（订阅源 / 上次轮询 / 发现 / 发送）；
  // 异常态只突出错误原因，不再堆叠正常信息。
  // 「发送失败」仅在有失败时才出现，属于异常信息。
  const summary = document.getElementById("xrssSummary");
  if (summary) {
    const sendFailed = Number(st.last_failed_count) || 0;
    const err = failed || sendFailed > 0;
    summary.classList.toggle("err", err || st.ok === false);
    summary.removeAttribute("title");
    if (!botUp) {
      summary.textContent = "—";
    } else if (failed) {
      const errorLabel = (st.config_error || st.last_result === "config_failed") ? "账号配置读取失败" : st.protection_error ? "投递保护异常"
        : st.last_result === "parse_failed" ? "解析异常" : "请求异常";
      summary.innerHTML = '<strong>' + window.wrelayT(errorLabel) + '</strong><span>' + escapeHtml(errorHint) + window.wrelayMarkup('</span><small class="xrss-time">上次轮询 ') + escapeHtml(pollText) + '</small>';
    } else if (st.ok === false) {
      summary.innerHTML = window.wrelayMarkup('<strong>请求异常</strong><span>') + escapeHtml(errorHint) + window.wrelayMarkup('</span><small class="xrss-time">上次轮询 ') + escapeHtml(pollText) + '</small>';
    } else if (sendFailed > 0) {
      summary.innerHTML = '<strong>' + escapeHtml(window.wrelayT("发送失败：{count}", {count: sendFailed})) + '</strong>' + window.wrelayMarkup('<small class="xrss-time">上次轮询 ') + escapeHtml(pollText) + '</small>';
    } else {
      summary.innerHTML = window.wrelayMarkup('<span>订阅源 ') + escapeHtml(srcText) + '</span>'
        + window.wrelayMarkup('<small class="xrss-time">上次轮询 ') + escapeHtml(pollText) + '</small>'
        + window.wrelayMarkup('<span>发现 ') + (Number(st.last_new_count) || 0) + window.wrelayMarkup(' 条</span>')
        + window.wrelayMarkup('<span>发送 ') + (Number(st.last_sent_count) || 0) + window.wrelayMarkup(' 条</span>')
        + window.wrelayMarkup('<span>积压 ') + (Number(st.protection_queue_pending) || 0) + window.wrelayMarkup(' 条</span>')
        + (sendFailed > 0 ? window.wrelayMarkup('<span class="rss-send-fail">发送失败 ') + sendFailed + window.wrelayMarkup(' 条</span>') : '');
    }
  }
  renderChainStatusShortcut();
}

async function refreshXStatus() {
  const {owner, epoch} = getWorkspace();
  const request = ++xRequest;
  try {
    const data = await jget("/api/xrss/status");
    const current = getWorkspace();
    if (owner === current.owner && epoch === current.epoch && request >= xAccepted) {
      xAccepted = request;
      renderXStatus(data);
    }
  } catch (err) { /* 面板瞬断：保留当前显示，下一轮覆盖 */ }
}

function renderBilibiliStatus(st) {
  const badge = document.getElementById("bilibiliBadge");
  if (!badge || !st) return;
  setLatestBilibiliStatus(st);
  const settings = getSettings();
  const botUp = st.bot_running === true;
  const pollTs = Number(st.last_poll_ts) || 0;
  const pollText = pollTs ? xrssFmtTime(pollTs) : "—";
  let enabledSources = st.sources_enabled;
  let srcText = "—";
  if (st.sources_total !== undefined) {
    srcText = st.sources_enabled + " / " + st.sources_total;
  } else if (settings && Array.isArray(settings.bilibili_sources)) {
    const counts = routedEnabledTotal("bilibili_sources", "bilibili_forwarding_groups", "sources", function (item) { return item.id || bilibiliSourceId(item.kind, item.value); });
    enabledSources = counts.enabled;
    srcText = counts.enabled + " / " + counts.total;
  }

  let badgeText, badgeCls, failed = false;
  if (!botUp) {
    badgeText = "未运行";
    badgeCls = "badge neutral";
  } else if (st.ok === false) {
    const configFailed = !!st.config_error || st.last_result === "config_failed";
    badgeText = configFailed ? "账号配置读取失败" : "状态不可用";
    badgeCls = configFailed ? "badge off" : "badge warn";
    failed = configFailed;
  } else if (!st.running) {
    badgeText = "等待 QQ 连接";
    badgeCls = "badge warn";
  } else if (st.protection_error || st.last_result === "protection_failed") {
    badgeText = "投递保护异常";
    badgeCls = "badge off";
    failed = true;
  } else if (enabledSources === 0) {
    badgeText = "无启用来源";
    badgeCls = "badge neutral";
  } else if (!st.qq_connected) {
    if (!pollTs) badgeText = "等待 QQ 连接";
    else if (st.last_result === "ok") badgeText = "RSS 正常 · QQ 未连接";
    else if (st.last_result === "pending") badgeText = "等待 RSSHub 启动 · QQ 未连接";
    else badgeText = "RSSHub 请求失败 · QQ 未连接";
    badgeCls = "badge warn";
  } else if (st.last_result === "pending") {
    // 启动宽限期内 RSSHub 尚未就绪，不算失败
    badgeText = "等待 RSSHub 启动";
    badgeCls = "badge warn";
  } else if (st.last_result === "fetch_failed") {
    badgeText = "RSSHub 请求失败";
    badgeCls = "badge off";
    failed = true;
  } else if (st.last_result === "parse_failed") {
    badgeText = "RSS 解析失败";
    badgeCls = "badge off";
    failed = true;
  } else {
    badgeText = "运行中";
    badgeCls = "badge on";
  }
  badge.textContent = window.wrelayT(badgeText);
  badge.className = badgeCls;
  const errorHint = window.wrelayT(conciseChainStatusError(st, "Bilibili"));
  badge.title = failed || st.ok === false ? errorHint
    : badgeText === "无启用来源" ? window.wrelayT("请在启用的转发组中加入已启用的来源和 QQ 接收群。") : "";
  setStatusCardAmbient(badge, badgeCls === "badge on");
  const overviewBilibili = document.getElementById("overviewBilibili");
  setOverviewRouteStatus(overviewBilibili, window.wrelayT(badgeText), window.wrelayT("Bilibili RSS"),
    badgeCls.includes("neutral") ? "neutral" : badgeCls.includes("on") ? "on" : badgeCls.includes("off") ? "off" : "warn");

  const summary = document.getElementById("bilibiliSummary");
  if (summary) {
    const sendFailed = Number(st.last_failed_count) || 0;
    summary.classList.toggle("err", failed || sendFailed > 0 || st.ok === false);
    summary.removeAttribute("title");
    if (!botUp) {
      summary.textContent = "—";
    } else if (failed) {
      const configFailed = !!st.config_error || st.last_result === "config_failed";
      const protectionFailed = !configFailed && (!!st.protection_error || st.last_result === "protection_failed");
      const errorLabel = configFailed ? "配置异常" : protectionFailed ? "队列异常" : (st.last_result === "parse_failed" ? "解析异常" : "原因");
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
}

async function refreshBilibiliStatus() {
  const {owner, epoch} = getWorkspace();
  const request = ++bilibiliRequest;
  try {
    const data = await jget("/api/bilibili/status");
    const current = getWorkspace();
    if (owner === current.owner && epoch === current.epoch && request >= bilibiliAccepted) {
      bilibiliAccepted = request;
      renderBilibiliStatus(data);
    }
  } catch (err) { /* 面板瞬断：保留当前显示，下一轮覆盖 */ }
}

return {renderXStatus, refreshXStatus, renderBilibiliStatus, refreshBilibiliStatus};
}
