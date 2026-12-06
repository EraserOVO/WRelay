function createChainStatusFormatters() {
function xrssFmtTime(ts) {
  const d = new Date(ts * 1000);
  const time = d.toLocaleTimeString("zh-CN", {hour12: false});
  return d.toDateString() === new Date().toDateString() ? time
    : d.toLocaleDateString("zh-CN") + " " + time;
}

function xrssSet(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function conciseChainStatusError(st, chain) {
  const name = String(chain || "来源");
  if (!st) return "状态读取失败，请稍后重试。";
  if (st.config_error || st.last_result === "config_failed") return "账号配置异常，请检查配置并重启机器人。";
  if (st.protection_error || st.last_result === "protection_failed") return "投递队列异常，请检查维护与备份。";
  if (st.last_result === "parse_failed") return "RSS 内容格式异常，请检查来源地址。";
  const raw = String(st.protection_error || st.last_error || st.msg || "").toLowerCase();
  if (/\b429\b|rate.?limit|too many requests/.test(raw)) return "请求受限；稍后重试。";
  if (/\b404\b/.test(raw) && name === "YouTube") {
    return st.data_api_enabled === false
      ? "RSS 失败；可配置 API Key。"
      : "请求失败；检查频道或 API Key。";
  }
  if (/timeout|timed out|connect(?:ion|error)|disconnected|protocolerror|network|代理|proxy|dns/.test(raw)) return "网络失败；检查代理。";
  if (name === "YouTube" && st.last_result === "fetch_failed") {
    return st.data_api_enabled === false
      ? "RSS 失败；可试 API Key。"
      : "请求失败；检查 Key/配额。";
  }
  if (st.last_result === "fetch_failed") {
    return name === "X" || name === "Bilibili"
      ? "来源请求失败，请检查 RSSHub 地址与网络。"
      : name + " 请求失败，请检查来源与网络。";
  }
  if (st.ok === false) return "状态接口不可用，请检查机器人连接。";
  return name + " 检查失败，请查看运行日志。";
}

return {xrssFmtTime, xrssSet, conciseChainStatusError};
}

function createStatusCache() {
  return {
    latestStatus: null, latestXStatus: null, latestBilibiliStatus: null, latestYoutubeStatus: null, latestSteamStatus: null,
    clearChains() { this.latestXStatus = this.latestBilibiliStatus = this.latestYoutubeStatus = this.latestSteamStatus = null; },
    markYoutubeApiUnhealthy() { if (this.latestYoutubeStatus) this.latestYoutubeStatus = {...this.latestYoutubeStatus, data_api_healthy: false}; },
    markDiscordDisconnected() { if (this.latestStatus && this.latestStatus.health) this.latestStatus = {...this.latestStatus, health: {...this.latestStatus.health, discord: false}}; },
  };
}

function createStatusRequestGuard() {
  let nextRequest = 0, acceptedRequest = 0;
  return {
    begin() { return ++nextRequest; },
    accept(request) {
      if (request < acceptedRequest) return false;
      acceptedRequest = request;
      return true;
    },
  };
}

function createRobotStatusController({statusRequestGuard, getWorkspace, getLatestStatus, setLatestStatus, jget, renderStatus, refreshWatchedChainStatuses, scheduledMessageEditorFocused, isScheduledInteractionActive, renderScheduledMessageExecutionStatuses, setStatusCardAmbient}) {
  async function refreshStatus() {
    const {owner, epoch} = getWorkspace();
    const request = statusRequestGuard.begin();
    try {
      const st = await jget("/api/status");
      const current = getWorkspace();
      if (owner !== current.owner || epoch !== current.epoch || (current.profile && current.profile !== owner) || !statusRequestGuard.accept(request)) return;
      const latest = getLatestStatus();
      const processChanged = latest && (latest.running !== st.running || latest.pid !== st.pid);
      setLatestStatus(st);
      renderStatus(st);
      if (processChanged) void refreshWatchedChainStatuses();
      if (st.scheduled_message_status && !scheduledMessageEditorFocused() && !isScheduledInteractionActive()) {
        renderScheduledMessageExecutionStatuses(st.scheduled_message_status);
      }
    } catch (err) {
      const current = getWorkspace();
      if (owner !== current.owner || epoch !== current.epoch || !statusRequestGuard.accept(request)) return;
      const badge = document.getElementById("badge");
      badge.textContent = window.wrelayT("不可用");
      badge.className = "badge warn";
      badge.title = err && err.message ? window.wrelayT("管理功能不可用：") + err.message : window.wrelayT("管理功能不可用");
      setStatusCardAmbient(badge, false);
    }
  }
  return {refreshStatus};
}
