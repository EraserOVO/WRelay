function createRelaySourcesModal({getSettings, getWorkspaceEpoch, getChannelNames, xSourceKey, xSourceProfileUrl, discordChannelUrl, renderMultiLinkScopeSwitch, saveAndReload, showAlert}) {
let relayChannelsEditScope = "discord";
let relayChannelsEpoch = null;
let nameDrafts = {};
let sourceSnapshots = {};
const sourceKeys = {discord: "discord_channels", x: "x_rss_sources", bilibili: "bilibili_sources", youtube: "youtube_sources", steam: "steam_sources"};
function sourceIdentity(scope, source) {
  if (scope === "discord" || scope === "steam") return String(source.id || "");
  if (scope === "x") return xSourceKey(source.source);
  return String(scope === "bilibili" ? (source.id || (source.kind || "up") + ":" + (source.value || source.uid || "")) : (source.value || source.channel || source.id || ""));
}
function rememberNames() {
  const list = document.getElementById("relayChannelsList");
  if (!list) return;
  nameDrafts[relayChannelsEditScope] = Array.from(list.querySelectorAll("input[data-index]"), input => input.value);
}
function renderRelayScopeTabs() {
  const tabs = document.getElementById("relayScopeTabs");
  if (!tabs) return;
  renderMultiLinkScopeSwitch(tabs, "rscope", relayChannelsEditScope);
}

function renderRelayChannelsList() {
  const list = document.getElementById("relayChannelsList");
  if (!list) return;
  list.innerHTML = "";
  const scope = relayChannelsEditScope;
  const isX = scope === "x";
  const isBilibili = scope === "bilibili";
  const items = getSettings()?.[sourceKeys[scope]];
  const channels = Array.isArray(items) ? items : [];
  if (!sourceSnapshots[scope]) sourceSnapshots[scope] = channels.map(channel => ({id: sourceIdentity(scope, channel), name: channel.name || ""}));
  const entryName = isX ? "账号" : scope === "discord" || scope === "youtube" ? "频道" : "来源";
  const localizedEntryName = window.wrelayT(entryName);
  document.getElementById("relayChannelsTitle").textContent = window.wrelayT("已注册") + localizedEntryName;
  const description = document.querySelector("#relayChannelsModal .relay-channels-desc");
  description.style.display = "none";
  if (!channels.length) {
    list.innerHTML = window.wrelayMarkup('<div class="relay-channels-empty">当前没有已注册') + localizedEntryName + "</div>";
  } else {
    channels.forEach(function (channel, index) {
      const id = isX
        ? xSourceKey(channel.source)
        : scope === "discord" ? String(channel.id || "")
          : String(channel.value || channel.channel || channel.uid || channel.id || "");
      const row = document.createElement("div");
      row.className = "relay-channel-row";
      const info = document.createElement("div");
      info.className = "relay-channel-row-info";
      const name = document.createElement("div");
      name.className = "relay-channel-row-name";
      if (isX) {
        const profileUrl = xSourceProfileUrl(channel.source);
        if (profileUrl) {
          const link = document.createElement("a");
          link.className = "x-account-link";
          link.href = profileUrl;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = "@" + id;
          link.title = window.wrelayT("打开 X 主页");
          name.appendChild(link);
        } else {
          name.textContent = "@" + id;
        }
      } else if (isBilibili) {
        const kindText = channel.kind === "up" ? "UP 主" : channel.kind === "tag" ? "标签" : "关键词";
        name.textContent = kindText + " · " + id;
      } else if (scope === "youtube" || scope === "steam") {
        name.textContent = scope === "youtube" ? "YouTube" : (channel.kind === "game" ? "Steam · 游戏" : "Steam · 开发商 / 发行商");
      } else {
        const realName = getChannelNames()[id] || "";
        const channelUrl = discordChannelUrl(id);
        if (realName && channelUrl) {
          const link = document.createElement("a");
          link.className = "discord-channel-link";
          link.href = channelUrl;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = "# " + realName;
          link.title = window.wrelayT("打开 Discord 频道");
          name.appendChild(link);
        } else {
          name.textContent = realName ? "# " + realName : "# " + (channel.name || id);
        }
      }
      name.title = name.textContent;
      const channelId = document.createElement("div");
      channelId.className = "relay-channel-row-id";
      channelId.textContent = id;
      channelId.title = id;
      info.appendChild(name);
      info.appendChild(channelId);
      row.appendChild(info);
      const input = document.createElement("input");
      input.type = "text";
      input.value = nameDrafts[scope]?.[index] ?? channel.name ?? "";
      if (scope === "steam") input.maxLength = 200;
      input.dataset.index = String(index);
      input.setAttribute("aria-label", window.wrelayT(isX ? "账号中文备注" : scope === "discord" ? "频道中文备注" : "来源名称"));
      row.appendChild(input);
      list.appendChild(row);
    });
  }
  renderRelayScopeTabs();
}

function openUnifiedRelaySourcesModal() {
  relayChannelsEpoch = getWorkspaceEpoch();
  relayChannelsEditScope = "discord";
  nameDrafts = {};
  sourceSnapshots = {};
  renderRelayChannelsList();
  document.getElementById("relayChannelsModal").style.display = "flex";
}

function switchRelayChannelsTab(scope) {
  if (relayChannelsEpoch !== getWorkspaceEpoch()) return;
  rememberNames();
  relayChannelsEditScope = Object.hasOwn(sourceKeys, scope) ? scope : "discord";
  renderRelayChannelsList();
}

function closeRelayChannelsModal() {
  document.getElementById("relayChannelsModal").style.display = "none";
}

async function saveRelayChannels() {
  if (relayChannelsEpoch !== getWorkspaceEpoch()) { closeRelayChannelsModal(); return; }
  const list = document.getElementById("relayChannelsList");
  if (!list) return;
  rememberNames();
  const settings = getSettings();
  if (!settings) return;
  const previous = [];
  const changes = [];
  for (const [scope, names] of Object.entries(nameDrafts)) {
    const items = settings[sourceKeys[scope]] || [];
    names.forEach((name, index) => {
      const snapshot = sourceSnapshots[scope]?.[index];
      if (!snapshot || name.trim() === snapshot.name) return;
      const channel = items[index];
      changes.push({scope, channel, snapshot, name: name.trim()});
    });
  }
  if (changes.some(({scope, channel, snapshot}) => !channel || sourceIdentity(scope, channel) !== snapshot.id || (channel.name || "") !== snapshot.name)) {
    if (showAlert) showAlert(window.wrelayT("配置已刷新"), window.wrelayT("来源已发生变化，请关闭窗口后重新编辑。"));
    return;
  }
  if (!changes.length) { closeRelayChannelsModal(); return; }
  changes.forEach(({channel, name}) => {
    previous.push([channel, Object.hasOwn(channel, "name"), channel.name]);
    channel.name = name;
  });
  let saved = false;
  try { saved = await saveAndReload(); }
  finally {
    if (!saved && getSettings() === settings && relayChannelsEpoch === getWorkspaceEpoch()) {
      previous.forEach(([channel, hadName, name]) => { if (hadName) channel.name = name; else delete channel.name; });
    }
  }
  if (saved || relayChannelsEpoch !== getWorkspaceEpoch()) closeRelayChannelsModal();
}

function canHandleRelaySourcesButton(button) {
  return button.id === "btnUnifiedRelaySources" || !!button.dataset.rscope || button.id === "relayChannelsSave";
}
async function handleRelaySourcesButton(button) {
  if (button.id === "btnUnifiedRelaySources") openUnifiedRelaySourcesModal();
  else if (button.dataset.rscope) switchRelayChannelsTab(button.dataset.rscope);
  else if (button.id === "relayChannelsSave") await saveRelayChannels();
}
return {openUnifiedRelaySourcesModal, switchRelayChannelsTab, closeRelayChannelsModal, saveRelayChannels, canHandleRelaySourcesButton, handleRelaySourcesButton};
}
