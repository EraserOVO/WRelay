// 消息追踪只通过注入的接口读取主页面状态；请求完成后校验账号工作区。
function createMessageTrace({getSettings, getChannelNames, getActivePage, getWorkspace,
  xSourceKey, youtubeSourceId, identityName, localizeUserError, escapeHtml, jget}) {
// ---------------- 消息追踪（近期投递结果，只读） ----------------
function messageTraceTime(ts) {
  const d = new Date(Number(ts || 0) * 1000);
  if (!Number.isFinite(d.getTime()) || !ts) return "—";
  const time = d.toLocaleTimeString("zh-CN", {hour12: false});
  return d.toDateString() === new Date().toDateString()
    ? time
    : d.toLocaleDateString("zh-CN") + " " + time;
}

function messageTraceSource(entry) {
  const settings = getSettings();
  const channelNames = getChannelNames();
  const kind = String(entry.source_kind || "other");
  const id = String(entry.source_id || entry.channel_id || "");
  if (kind === "x_rss") {
    const source = ((settings && settings.x_rss_sources) || []).find(function (item) {
      return xSourceKey(item.source) === id;
    });
    return {name: "X RSS", id: (source && source.name) || id || "未知来源"};
  }
  if (kind === "bilibili") {
    const source = ((settings && settings.bilibili_sources) || []).find(function (item) {
      return String(item.id || (String(item.kind || "up") + ":" + String(item.value || ""))) === id;
    });
    return {name: "Bilibili", id: (source && source.value) || id || "未知来源"};
  }
  if (kind === "youtube") {
    const source = ((settings && settings.youtube_sources) || []).find(function (item) {
      return youtubeSourceId(item.value) === id;
    });
    return {name: "YouTube", id: (source && (source.name || source.value)) || id || "未知频道"};
  }
  if (kind === "steam") return {name: "Steam", id: "自动投递"};
  if (kind === "discord") {
    return {name: "Discord", id: channelNames[id] || id || "未知频道"};
  }
  return {name: "系统消息", id: "手动或定时发送"};
}

function messageTraceGroupName(openid) {
  const settings = getSettings();
  const group = ((settings && settings.qq_group_openids) || []).find(function (item) {
    return String(item.openid) === String(openid);
  });
  return (group && (group.name || group.remark)) || identityName("groups", openid) || String(openid);
}

function messageTraceResult(entry) {
  const delivered = Number(entry.delivered_count) || 0;
  const total = Number(entry.target_count) || 0;
  const result = entry.result || "failed";
  if (result === "success") return {cls: "ok", text: "已送达 " + delivered + "/" + total};
  if (result === "partial") return {cls: "partial", text: "部分送达 " + delivered + "/" + total};
  if (result === "not_sent") return {cls: "pending", text: "未投递"};
  if (result === "skipped") return {cls: "pending", text: "已跳过"};
  return {cls: "failed", text: "投递失败 " + delivered + "/" + total};
}

let latestMessageTraceData = null;

function renderMessageTrace(data) {
  latestMessageTraceData = data;
  renderRecentMessage(data);
  const body = document.getElementById("messageTraceBody");
  const summary = document.getElementById("messageTraceSummary");
  if (!body || !summary) return;

  if (!data || data.ok === false) {
    summary.textContent = localizeUserError(data && data.msg, window.wrelayT("机器人未运行"));
    body.innerHTML = window.wrelayMarkup('<tr><td colspan="5" class="message-trace-empty">暂时无法读取投递记录</td></tr>');
    return;
  }

  const entries = Array.isArray(data.entries) ? data.entries : [];
  summary.textContent = entries.length ? window.wrelayT("最近 ") + entries.length + window.wrelayT(" 条投递") : window.wrelayT("暂无投递记录");
  if (!entries.length) {
    body.innerHTML = window.wrelayMarkup('<tr><td colspan="5" class="message-trace-empty">暂无投递记录</td></tr>');
    return;
  }

  body.innerHTML = entries.map(function (entry) {
    const source = messageTraceSource(entry);
    const groups = (entry.groups || []).map(function (group) {
      const label = messageTraceGroupName(group.id);
      return '<span class="message-trace-group' + (group.ok ? '' : ' failed') + '" title="' + escapeHtml(group.id) + '">' + escapeHtml(label) + '</span>';
    }).join("") || '<span class="pid">—</span>';
    const result = messageTraceResult(entry);
    const messageId = entry.message_id ? "消息 " + String(entry.message_id) : "未标记消息";
    const preview = entry.preview || (Number(entry.media_count) > 0 ? "包含 " + entry.media_count + " 个媒体附件" : "无文本内容");
    const note = entry.note ? '<div class="message-trace-note">' + escapeHtml(entry.note) + '</div>' : '';
    return '<tr>' +
      '<td class="message-trace-time">' + escapeHtml(messageTraceTime(entry.last_at)) + '</td>' +
      '<td><div class="message-trace-source">' + escapeHtml(source.name) + '</div><div class="message-trace-source-id">' + escapeHtml(source.id) + '</div></td>' +
      '<td><div class="message-trace-source-id">' + escapeHtml(messageId) + (Number(entry.attempts) > 1 ? ' · 重试 ' + (Number(entry.attempts) - 1) + ' 次' : '') + '</div><div class="message-trace-preview" title="' + escapeHtml(preview) + '">' + escapeHtml(preview) + '</div></td>' +
      '<td><div class="message-trace-groups">' + groups + '</div></td>' +
      '<td><span class="message-trace-result ' + result.cls + '">' + escapeHtml(result.text) + '</span>' + note + '</td>' +
      '</tr>';
  }).join("");
}

function renderRecentMessage(data) {
  const badge = document.getElementById("recentMessageResult");
  const text = document.getElementById("recentMessageText");
  const time = document.getElementById("recentMessageTime");
  const entry = data && data.ok !== false && Array.isArray(data.entries) ? data.entries[0] : null;
  if (!entry) {
    badge.textContent = window.wrelayT("暂无投递");
    badge.className = "badge neutral";
    text.textContent = data && data.ok === false ? window.wrelayT("机器人未运行，暂时无法读取投递记录") : window.wrelayT("暂无消息记录");
    time.textContent = "";
    return;
  }
  const result = messageTraceResult(entry);
  const source = messageTraceSource(entry);
  badge.textContent = result.text;
  badge.className = "badge " + (result.cls === "ok" ? "on" : result.cls === "failed" ? "off" : "warn");
  const preview = String(entry.preview || source.id || "消息投递");
  const summaryText = recentMessagePreview(preview);
  if (getActivePage() === "overview") {
    const sourceLabel = document.createElement("span");
    sourceLabel.className = "recent-message-source";
    sourceLabel.textContent = source.name;
    const separator = document.createElement("span");
    separator.className = "recent-message-separator";
    separator.textContent = " · ";
    const summary = document.createElement("span");
    summary.className = "recent-message-preview";
    summary.textContent = summaryText;
    text.replaceChildren(sourceLabel, separator, summary);
  } else {
    text.textContent = source.name + " · " + summaryText;
  }
  text.title = source.name + " · " + preview;
  time.textContent = messageTraceTime(entry.last_at);
}

function recentMessagePreview(value) {
  return String(value || "").replace(/https?:\/\/[^\s]+/gi, function (url) {
    const suffixMatch = url.match(/[),.;!?，。！？）】》]+$/u);
    const suffix = suffixMatch ? suffixMatch[0] : "";
    const cleanUrl = suffix ? url.slice(0, -suffix.length) : url;
    try {
      const host = new URL(cleanUrl).hostname.replace(/^www\./i, "");
      return "链接 · " + host + suffix;
    } catch (err) {
      return "链接" + suffix;
    }
  });
}

async function openMessageTrace() {
  const modal = document.getElementById("messageTraceModal");
  if (!modal) return;
  modal.style.display = "flex";
  await refreshMessageTrace();
}

function closeMessageTraceModal() {
  const modal = document.getElementById("messageTraceModal");
  if (modal) modal.style.display = "none";
}

async function refreshMessageTrace() {
  const {owner, epoch} = getWorkspace();
  try {
    const data = await jget("/api/message-trace?limit=50");
    const current = getWorkspace();
    if (owner === current.owner && epoch === current.epoch) renderMessageTrace(data);
  } catch (err) { /* 面板瞬断：保留上一份追踪 */ }
}

function renderLatestRecentMessage() {
  if (latestMessageTraceData) renderRecentMessage(latestMessageTraceData);
}

function canHandleMessageTraceButton(button) {
  return button.id === "btnOpenMessageTrace" || button.id === "btnMessageTraceRefresh";
}

async function handleMessageTraceButton(button) {
  button.disabled = true;
  try {
    if (button.id === "btnOpenMessageTrace") await openMessageTrace();
    else await refreshMessageTrace();
  } finally { button.disabled = false; }
}

return {renderMessageTrace, renderLatestRecentMessage, openMessageTrace, closeMessageTraceModal, refreshMessageTrace, canHandleMessageTraceButton, handleMessageTraceButton};
}
