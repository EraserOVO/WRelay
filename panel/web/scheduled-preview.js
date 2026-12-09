function createScheduledPreview({getGroups, getDraft, getSettings, getPanelToken, currentQQBotId, scheduledImageDataSize, ensurePanelToken, withActiveQQBot}) {
function ensureScheduledImagePreview() {
  const modal = document.getElementById("scheduledMessageContentModal");
  if (!modal) return null;
  let preview = modal.querySelector(".scheduled-message-image-preview");
  if (!preview) {
    preview = document.createElement("div");
    preview.className = "scheduled-message-image-preview";
    preview.setAttribute("role", "tooltip");
    preview.hidden = true;
    preview.innerHTML = '<img alt="" hidden><video muted playsinline preload="auto" hidden></video>';
    preview.addEventListener("pointerout", function (event) {
      if (preview.contains(event.relatedTarget) || (preview._anchor && preview._anchor.contains(event.relatedTarget))) return;
      closeScheduledImagePreview();
    });
    modal.appendChild(preview);
  }
  return preview;
}

function placeScheduledImagePreview(anchor, preview) {
  if (!anchor || !preview) return;
  const rect = anchor.getBoundingClientRect();
  const edge = 12;
  const gap = 8;
  const width = preview.offsetWidth;
  const height = preview.offsetHeight;
  const left = Math.max(edge, Math.min(rect.left, window.innerWidth - width - edge));
  let top = rect.bottom + gap;
  if (top + height > window.innerHeight - edge) top = Math.max(edge, rect.top - height - gap);
  preview.style.left = left + "px";
  preview.style.top = top + "px";
}

function scheduledMessageAttachment(message) {
  if (!message) return null;
  if (message.attachment_id) {
    return {
      id: message.attachment_id,
      type: message.attachment_type || "image",
      name: message.attachment_name || "已附加文件",
      size: Number(message.attachment_size) || 0,
      mime: message.attachment_mime || "",
    };
  }
  if (message.image_data) {
    return {id: "", type: "image", name: message.image_name || "已附加图片", size: scheduledImageDataSize(message.image_data), data: message.image_data};
  }
  return null;
}

function scheduledMessageAttachmentBytes(message) {
  const attachment = scheduledMessageAttachment(message);
  return attachment ? (attachment.size || 0) : 0;
}

const scheduledMessageCardPreviewCache = new Map();
const SCHEDULED_MESSAGE_CARD_PREVIEW_CACHE_LIMIT = 4;

function scheduledMessageCardPreviewKey(message) {
  return JSON.stringify([
    currentQQBotId(),
    message.id || "",
    message.title || "",
    message.content || "",
    message.image_data || "",
    message.image_name || "",
    message.attachment_id || "",
    message.attachment_type || "",
    message.attachment_mime || "",
    message.attachment_name || "",
    Number(message.attachment_size) || 0,
    getSettings()?.image_card_enabled !== false,
    getSettings()?.image_card_theme || "dark",
    (getSettings()?.scheduled_image_card_show_link_qr ?? getSettings()?.image_card_show_link_qr) !== false,
  ]);
}

function getCachedScheduledMessageCardPreview(cacheKey) {
  const cached = scheduledMessageCardPreviewCache.get(cacheKey);
  if (!cached) return null;
  scheduledMessageCardPreviewCache.delete(cacheKey);
  scheduledMessageCardPreviewCache.set(cacheKey, cached);
  return cached;
}

function cacheScheduledMessageCardPreview(cacheKey, objectUrl, pageCount) {
  const previous = scheduledMessageCardPreviewCache.get(cacheKey);
  if (previous) URL.revokeObjectURL(previous.objectUrl);
  scheduledMessageCardPreviewCache.delete(cacheKey);
  const cached = {objectUrl, pageCount};
  scheduledMessageCardPreviewCache.set(cacheKey, cached);
  while (scheduledMessageCardPreviewCache.size > SCHEDULED_MESSAGE_CARD_PREVIEW_CACHE_LIMIT) {
    const oldestMessage = scheduledMessageCardPreviewCache.keys().next().value;
    const oldest = scheduledMessageCardPreviewCache.get(oldestMessage);
    URL.revokeObjectURL(oldest.objectUrl);
    scheduledMessageCardPreviewCache.delete(oldestMessage);
  }
  return cached;
}

function discardScheduledMessageCardPreview(cacheKey, cached) {
  if (scheduledMessageCardPreviewCache.get(cacheKey) !== cached) return;
  URL.revokeObjectURL(cached.objectUrl);
  scheduledMessageCardPreviewCache.delete(cacheKey);
}

function clearScheduledMessageCardPreviewCache() {
  scheduledMessageCardPreviewCache.forEach(function (cached) { URL.revokeObjectURL(cached.objectUrl); });
  scheduledMessageCardPreviewCache.clear();
}

window.addEventListener("pagehide", clearScheduledMessageCardPreviewCache);

function ensureScheduledMessageCardPreview() {
  let preview = document.getElementById("scheduledMessageCardPreview");
  if (preview) return preview;
  preview = document.createElement("div");
  preview.id = "scheduledMessageCardPreview";
  preview.className = "scheduled-message-card-preview";
  preview.setAttribute("role", "tooltip");
  preview.hidden = true;
  preview.innerHTML = '<div class="scheduled-message-card-preview-status" hidden></div><img alt="" hidden>';
  document.body.appendChild(preview);
  return preview;
}

function placeScheduledMessageCardPreview(anchor, preview) {
  if (!anchor || !preview || preview.hidden) return;
  const rect = anchor.getBoundingClientRect();
  const margin = 12;
  const width = preview.offsetWidth || 440;
  const height = preview.offsetHeight || 280;
  const left = Math.max(margin, Math.min(window.innerWidth - width - margin, rect.left + rect.width / 2 - width / 2));
  let top = rect.top - height - 10;
  if (top < margin) top = rect.bottom + 10;
  top = Math.max(margin, Math.min(window.innerHeight - height - margin, top));
  preview.style.left = left + "px";
  preview.style.top = top + "px";
}

function closeScheduledMessageCardPreview() {
  const preview = document.getElementById("scheduledMessageCardPreview");
  if (!preview) return;
  if (preview._anchor) preview._anchor.removeAttribute("aria-describedby");
  preview._requestId = (preview._requestId || 0) + 1;
  preview._anchor = null;
  const image = preview.querySelector("img");
  if (image) {
    image.onload = null;
    image.onerror = null;
    image.removeAttribute("src");
    image.hidden = true;
    image.alt = "";
  }
  const status = preview.querySelector(".scheduled-message-card-preview-status");
  if (status) {
    status.hidden = true;
    status.textContent = "";
  }
  preview.hidden = true;
  preview.style.left = "";
  preview.style.top = "";
}

function scheduledMessageForPreviewButton(button) {
  const row = button && button.closest("tr[data-id]");
  const list = button && button.closest("#scheduledGroupMessageList");
  if (!row || !list) return null;
  const group = getGroups().find(function (item) { return String(item.id) === String(list.dataset.groupId); });
  const message = group && (group.messages || []).find(function (item) { return String(item.id) === String(row.dataset.id); });
  return message || null;
}

function displayScheduledMessageCardPreviewImage(anchor, preview, image, status, cached, cacheKey, requestId) {
  const pageCount = Math.max(1, Number(cached.pageCount) || 1);
  status.textContent = pageCount > 1
    ? window.wrelayT("image_card_preview_pages", {count: pageCount}) : "";
  status.hidden = pageCount <= 1;
  image.alt = window.wrelayT("scheduled_message_preview");
  image.onload = function () {
    if (preview._requestId === requestId && preview._anchor === anchor) placeScheduledMessageCardPreview(anchor, preview);
  };
  image.onerror = function () {
    if (preview._requestId !== requestId || preview._anchor !== anchor) return;
    discardScheduledMessageCardPreview(cacheKey, cached);
    image.hidden = true;
    status.textContent = window.wrelayT("image_card_preview_failed");
    status.hidden = false;
    placeScheduledMessageCardPreview(anchor, preview);
  };
  image.hidden = false;
  image.src = cached.objectUrl;
  placeScheduledMessageCardPreview(anchor, preview);
}

async function showScheduledMessageCardPreview(anchor) {
  if (!anchor || anchor.disabled || getSettings()?.image_card_enabled === false) return;
  const message = scheduledMessageForPreviewButton(anchor);
  if (!message) return;
  const preview = ensureScheduledMessageCardPreview();
  if (preview._anchor === anchor && !preview.hidden) return;
  const cacheKey = scheduledMessageCardPreviewKey(message);
  const cached = getCachedScheduledMessageCardPreview(cacheKey);
  closeScheduledMessageCardPreview();
  const requestId = (preview._requestId || 0) + 1;
  preview._requestId = requestId;
  preview._anchor = anchor;
  anchor.setAttribute("aria-describedby", preview.id);
  const image = preview.querySelector("img");
  const status = preview.querySelector(".scheduled-message-card-preview-status");
  preview.hidden = false;
  if (cached) {
    displayScheduledMessageCardPreviewImage(anchor, preview, image, status, cached, cacheKey, requestId);
    return;
  }
  status.textContent = window.wrelayT("image_card_preview_loading");
  status.hidden = false;
  placeScheduledMessageCardPreview(anchor, preview);
  try {
    await ensurePanelToken();
    const response = await fetch(withActiveQQBot("/api/scheduled-message-preview"), {
      method: "POST",
      headers: {"X-WRelay-Token": getPanelToken(), "Content-Type": "application/json"},
      body: JSON.stringify({message: {
        title: message.title || "",
        content: message.content || "",
        image_data: message.image_data || "",
        image_name: message.image_name || "",
        attachment_id: message.attachment_id || "",
        attachment_type: message.attachment_type || "",
        attachment_mime: message.attachment_mime || "",
        attachment_name: message.attachment_name || "",
        attachment_size: Number(message.attachment_size) || 0,
      }}),
    });
    if (preview._requestId !== requestId || preview._anchor !== anchor) return;
    if (!response.ok) {
      const result = await response.json().catch(function () { return {}; });
      const messages = {
        image_cards_disabled: "enable_image_cards_to_preview",
        no_image_card: "image_card_preview_unavailable",
        invalid_preview_media: "image_card_preview_failed",
        preview_too_large: "image_card_preview_failed",
      };
      status.textContent = window.wrelayT(messages[result.code] || "image_card_preview_failed");
      placeScheduledMessageCardPreview(anchor, preview);
      return;
    }
    const blob = await response.blob();
    if (preview._requestId !== requestId || preview._anchor !== anchor) return;
    const objectUrl = URL.createObjectURL(blob);
    const pageCount = Math.max(1, Number(response.headers.get("X-WRelay-Preview-Pages")) || 1);
    const rendered = cacheScheduledMessageCardPreview(cacheKey, objectUrl, pageCount);
    displayScheduledMessageCardPreviewImage(anchor, preview, image, status, rendered, cacheKey, requestId);
  } catch (_error) {
    if (preview._requestId !== requestId || preview._anchor !== anchor) return;
    status.textContent = window.wrelayT("image_card_preview_failed");
    status.hidden = false;
    placeScheduledMessageCardPreview(anchor, preview);
  }
}

window.addEventListener("scroll", closeScheduledMessageCardPreview, true);
window.addEventListener("resize", closeScheduledMessageCardPreview);

function openScheduledImagePreview(anchor) {
  const index = Number(anchor && anchor.dataset.messageIndex);
  const message = getDraft() && getDraft()[index];
  const attachment = scheduledMessageAttachment(message);
  if (!attachment || !["image", "video"].includes(attachment.type)) return;
  const preview = ensureScheduledImagePreview();
  const image = preview && preview.querySelector("img");
  const video = preview && preview.querySelector("video");
  if (!preview || !image || !video) return;
  closeScheduledImagePreview();
  const requestId = (preview._requestId || 0) + 1;
  preview._requestId = requestId;
  preview._anchor = anchor;
  const display = function (src) {
    if (preview._requestId !== requestId || preview._anchor !== anchor) {
      if (src.startsWith("blob:")) URL.revokeObjectURL(src);
      return;
    }
    preview._objectUrl = src.startsWith("blob:") ? src : "";
    const media = attachment.type === "video" ? video : image;
    media.hidden = false;
    const ready = function () {
      if (preview._requestId !== requestId || preview._anchor !== anchor) return;
      preview.hidden = false;
      placeScheduledImagePreview(anchor, preview);
    };
    media.onerror = function () {
      if (preview._requestId === requestId) closeScheduledImagePreview();
    };
    if (attachment.type === "video") {
      video.onloadeddata = ready;
      video.muted = true;
    } else {
      image.onload = ready;
      image.alt = attachment.name || "定时消息图片预览";
    }
    media.src = src;
  };
  if (attachment.data) {
    display(attachment.data);
    return;
  }
  (async function () {
    try {
      await ensurePanelToken();
      const response = await fetch(withActiveQQBot("/api/scheduled-message-media/" + encodeURIComponent(attachment.id)), {
        headers: {"X-WRelay-Token": getPanelToken()},
      });
      if (!response.ok) throw new Error(window.wrelayT("媒体预览读取失败"));
      display(URL.createObjectURL(await response.blob()));
    } catch (_error) {
      if (preview._requestId === requestId) closeScheduledImagePreview();
    }
  })();
}

function closeScheduledImagePreview() {
  const preview = document.querySelector(".scheduled-message-image-preview");
  if (!preview) return;
  const image = preview.querySelector("img");
  const video = preview.querySelector("video");
  if (image) {
    image.onload = null;
    image.onerror = null;
    image.removeAttribute("src");
    image.alt = "";
    image.hidden = true;
  }
  if (video) {
    video.onloadeddata = null;
    video.onerror = null;
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.hidden = true;
  }
  preview._requestId = (preview._requestId || 0) + 1;
  if (preview._objectUrl) URL.revokeObjectURL(preview._objectUrl);
  preview._objectUrl = "";
  preview.hidden = true;
  preview.style.left = "";
  preview.style.top = "";
  preview._anchor = null;
}

return {scheduledMessageAttachment, scheduledMessageAttachmentBytes, openScheduledImagePreview, closeScheduledImagePreview, showScheduledMessageCardPreview, closeScheduledMessageCardPreview, clearScheduledMessageCardPreviewCache};
}
