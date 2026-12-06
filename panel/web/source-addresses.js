// 来源标识和主页地址转换，不读取页面状态。
function xSourceKey(raw) {
  raw = String(raw || "").trim();
  if (/^https?:\/\//.test(raw)) {
    const m = raw.match(/\/twitter\/user\/([^/?#]+)/);
    return m ? m[1] : raw;
  }
  return raw.replace(/^@+/, "");
}

function xSourceProfileUrl(raw) {
  const value = String(raw || "").trim();
  if (!value) return "";
  let handle = xSourceKey(value);
  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      const rssMatch = url.pathname.match(/\/twitter\/user\/([^/?#]+)/i);
      if (rssMatch) {
        handle = decodeURIComponent(rssMatch[1]);
      } else if (/^(?:www\.)?(?:x|twitter)\.com$/i.test(url.hostname)) {
        const firstPath = url.pathname.split("/").filter(Boolean)[0];
        if (firstPath) handle = firstPath;
      } else {
        return "";
      }
    } catch (e) {
      return "";
    }
  }
  handle = String(handle || "").replace(/^@+/, "").trim();
  if (!handle || /[/?#\s]/.test(handle)) return "";
  return "https://x.com/" + encodeURIComponent(handle);
}

function bilibiliKindText(source) {
  const kind = String(source && source.kind || "up").toLowerCase();
  return kind === "up" ? "UP主" : kind === "tag" ? "标签" : "关键词";
}

function bilibiliSourceUrl(source) {
  const value = String(source && (source.value || source.uid) || "").trim();
  if (!value) return "";
  const kind = String(source && source.kind || "up").toLowerCase();
  if (kind === "up" && /^\d+$/.test(value)) {
    return "https://space.bilibili.com/" + encodeURIComponent(value);
  }
  return "https://search.bilibili.com/all?keyword=" + encodeURIComponent(value);
}

function normalizeYoutubeChannelValue(raw) {
  const text = String(raw || "").trim();
  if (!text) return "";
  if (/^UC[0-9A-Za-z_-]{22}$/.test(text)) return text;
  const handlePattern = /^[0-9A-Za-z._-]{3,100}$/;
  if (text.charAt(0) === "@") {
    const handle = text.slice(1).trim();
    return handlePattern.test(handle) ? "@" + handle : "";
  }
  if (/^https?:\/\//i.test(text)) {
    let url;
    try { url = new URL(text); } catch (e) { return ""; }
    if (!/^(?:www\.|m\.)?youtube\.com$/i.test(url.hostname)) return "";
    const segments = url.pathname.split("/").filter(Boolean);
    if (segments.length >= 2 && segments[0].toLowerCase() === "channel") {
      return /^UC[0-9A-Za-z_-]{22}$/.test(segments[1]) ? segments[1] : "";
    }
    if (segments.length && segments[0].charAt(0) === "@") {
      const handle = segments[0].slice(1);
      return handlePattern.test(handle) ? "@" + handle : "";
    }
    if (segments.length >= 2 && /^(?:c|user)$/i.test(segments[0])) {
      return handlePattern.test(segments[1]) ? "@" + segments[1] : "";
    }
    return "";
  }
  return handlePattern.test(text) ? "@" + text : "";
}

function youtubeSourceId(value) {
  const normalized = normalizeYoutubeChannelValue(value);
  return normalized ? "channel:" + normalized : "";
}

function youtubeChannelUrl(value) {
  const normalized = normalizeYoutubeChannelValue(value);
  if (!normalized) return "";
  return normalized.charAt(0) === "@"
    ? "https://www.youtube.com/" + encodeURIComponent(normalized).replace(/%40/i, "@")
    : "https://www.youtube.com/channel/" + encodeURIComponent(normalized);
}

function bilibiliSourceId(kind, value) {
  return String(kind || "up") + ":" + String(value || "").trim();
}


function updateSourcePollingSetting(settings, input) {
  const addressFields = {xRsshubBase: "x_rsshub_base", bilibiliRsshubBase: "bilibili_rsshub_base"};
  const intervalFields = {xPollInterval: "x_rss_poll_interval", bilibiliPollInterval: "bilibili_poll_interval", youtubePollInterval: "youtube_poll_interval"};
  if (Object.hasOwn(addressFields, input.id)) {
    const value = input.value.trim();
    settings[addressFields[input.id]] = input.id === "bilibiliRsshubBase" ? value.replace(/\/+$/, "") : value;
    return true;
  }
  if (Object.hasOwn(intervalFields, input.id)) {
    let value = parseInt(input.value, 10);
    if (!(value > 0)) value = 300;
    if (value < 30) value = 30;
    settings[intervalFields[input.id]] = value;
    input.value = value;
    return true;
  }
  return false;
}
