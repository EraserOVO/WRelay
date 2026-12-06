function createSourceContentEditor({getSettings, getWorkspaceEpoch, xSourceKey, bilibiliSourceId, youtubeSourceId, normalizeYoutubeChannelValue, setConfirmButtons, setConfirmAction, showAlert, saveAndReload}) {
function sourceItemsForScope(scope) {
  if (scope === "channel") return getSettings().discord_channels || [];
  if (scope === "xsource") return getSettings().x_rss_sources || [];
  if (scope === "bsource") return getSettings().bilibili_sources || [];
  if (scope === "youtubeSource") return getSettings().youtube_sources || [];
  return [];
}

function sourceIdForScope(scope, source) {
  if (scope === "channel") return String(source.id || "");
  if (scope === "xsource") return xSourceKey(source.source);
  if (scope === "bsource") return String(source.id || bilibiliSourceId(source.kind || "up", source.value || ""));
  if (scope === "youtubeSource") return youtubeSourceId(source.value);
  return "";
}

function replaceForwardingSourceReference(scope, oldId, newId) {
  const config = {
    channel: [getSettings().forwarding_groups || [], "channels"],
    xsource: [getSettings().x_forwarding_groups || [], "sources"],
    bsource: [getSettings().bilibili_forwarding_groups || [], "sources"],
    youtubeSource: [getSettings().youtube_forwarding_groups || [], "sources"],
  }[scope];
  if (!config || oldId === newId) return;
  config[0].forEach(function (group) {
    if (!Array.isArray(group[config[1]])) return;
    group[config[1]] = group[config[1]].map(function (id) {
      return String(id) === String(oldId) ? newId : id;
    });
  });
}

function findSourceById(scope, sourceId) {
  if (!sourceId) return null;
  const matches = sourceItemsForScope(scope).filter(source => sourceIdForScope(scope, source) === sourceId);
  return matches.length === 1 ? matches[0] : null;
}

function openSourceContentEditor(scope, sourceId) {
  const source = findSourceById(scope, sourceId);
  const epoch = getWorkspaceEpoch();
  if (!source) return;
  const body = document.getElementById("confirmBody");
  body.replaceChildren();
  const form = document.createElement("div");
  form.className = "source-content-form";
  const nameInput = document.createElement("input");
  const addressInput = document.createElement("input");
  function field(labelText, input, value, placeholder) {
    const label = document.createElement("label");
    label.className = "source-content-field";
    const caption = document.createElement("span");
    caption.textContent = window.wrelayT(labelText);
    input.type = "text";
    input.value = value || "";
    input.maxLength = 300;
    input.autocomplete = "off";
    if (placeholder) input.placeholder = window.wrelayT(placeholder);
    label.append(caption, input);
    form.appendChild(label);
  }
  field(scope === "bsource" ? "备注名称（可留空）" : "名称（可留空）", nameInput, source.name || (scope === "xsource" ? xSourceKey(source.source) : scope === "youtubeSource" ? source.value : ""));
  const addressLabel = scope === "channel" ? "Discord 频道 ID 或链接"
    : scope === "xsource" ? "X 账号或来源地址"
      : scope === "bsource" ? (source.kind === "up" ? "UP 主 UID" : source.kind === "tag" ? "标签名" : "关键词")
        : "YouTube 频道 ID、@handle 或地址";
  const addressValue = scope === "channel" ? source.id
    : scope === "xsource" ? source.source
      : source.value;
  const addressPlaceholder = scope === "channel" ? "123456789012345678"
    : scope === "xsource" ? "@example"
      : scope === "bsource" ? (source.kind === "up" ? "12345678" : "")
        : "@example";
  field(addressLabel, addressInput, addressValue, addressPlaceholder);
  body.appendChild(form);
  document.getElementById("confirmTitle").textContent = window.wrelayT("编辑来源内容");
  setConfirmButtons("保存", true);
  setConfirmAction(async function () {
    if (epoch !== getWorkspaceEpoch()) return;
    const source = findSourceById(scope, sourceId);
    if (!source) {
      showAlert(window.wrelayT("保存失败"), window.wrelayT("该来源已变化，请重新打开编辑窗口。"));
      return;
    }
    let nextAddress = addressInput.value.trim();
    if (!nextAddress) {
      showAlert(window.wrelayT("无法保存"), window.wrelayT("来源地址不能为空。"));
      return;
    }
    if (scope === "channel" && /^https?:\/\//i.test(nextAddress)) {
      try {
        const segments = new URL(nextAddress).pathname.split("/").filter(Boolean);
        nextAddress = segments.length >= 3 && segments[0].toLowerCase() === "channels" ? segments[2] : "";
      } catch (error) { nextAddress = ""; }
      if (!/^\d{15,22}$/.test(nextAddress)) {
        showAlert(window.wrelayT("无法保存"), window.wrelayT("请输入有效的 Discord 频道 ID 或频道链接。"));
        return;
      }
    } else if (scope === "channel" && !/^\d{15,22}$/.test(nextAddress)) {
      showAlert(window.wrelayT("无法保存"), window.wrelayT("请输入有效的 Discord 频道 ID 或频道链接。"));
      return;
    } else if (scope === "xsource") {
      if (/^@/.test(nextAddress)) nextAddress = nextAddress.replace(/^@+/, "");
      if (/\s/.test(nextAddress)) {
        showAlert(window.wrelayT("无法保存"), window.wrelayT("X 来源地址中不能包含空格。"));
        return;
      }
    } else if (scope === "bsource" && source.kind === "up" && !/^\d+$/.test(nextAddress)) {
      showAlert(window.wrelayT("无法保存"), window.wrelayT("UP 主来源地址必须是数字 UID。"));
      return;
    } else if (scope === "youtubeSource") {
      nextAddress = normalizeYoutubeChannelValue(nextAddress);
      if (!nextAddress) {
        showAlert(window.wrelayT("无法保存"), window.wrelayT("请输入有效的 YouTube 频道 ID、@handle 或频道地址。"));
        return;
      }
    }

    const nextId = scope === "channel" ? nextAddress
      : scope === "xsource" ? xSourceKey(nextAddress)
        : scope === "bsource" ? bilibiliSourceId(source.kind || "up", nextAddress)
          : youtubeSourceId(nextAddress);
    const duplicate = sourceItemsForScope(scope).some(function (item) {
      if (item === source) return false;
      if (scope === "bsource") {
        return String(item.kind || "up") === String(source.kind || "up") && String(item.value || "").toLowerCase() === nextAddress.toLowerCase();
      }
      const candidate = sourceIdForScope(scope, item);
      return scope === "xsource" ? candidate.toLowerCase() === nextId.toLowerCase() : candidate === nextId;
    });
    if (duplicate) {
      showAlert(window.wrelayT("无法保存"), window.wrelayT("该来源地址已存在。"));
      return;
    }

    source.name = nameInput.value.trim();
    if (scope === "channel") source.id = nextAddress;
    else if (scope === "xsource") source.source = nextAddress;
    else if (scope === "bsource") {
      source.value = nextAddress;
      source.id = nextId;
    } else {
      source.value = nextAddress;
      source.id = nextId;
      source.kind = "channel";
      if (!source.name) source.name = nextAddress;
    }
    replaceForwardingSourceReference(scope, sourceId, nextId);
    await saveAndReload();
  });
  document.getElementById("confirmModal").style.display = "flex";
  nameInput.focus();
}

return {findSourceById, openSourceContentEditor};
}
