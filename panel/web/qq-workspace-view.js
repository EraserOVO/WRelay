function createQQWorkspaceState(storageKey) {
  let activeQQBotId = "";
  try { activeQQBotId = localStorage.getItem(storageKey) || ""; } catch (e) {}
  return {qqBotIds: [], qqBotAccounts: [], personalQQConnections: [], connectedQQBotIds: [],
    qqBotStatusKnown: false, qqAggregateStatusKnown: false, qqAggregateConnected: false,
    workspaceEpoch: 0, activeQQBotId};
}

function createQQWorkspaceShared({getSettings, setSettings, getBotIds, setBotIds, getPersonalConnections, setPersonalConnections, getActiveBotId, setActiveBotId, getEpoch, incrementEpoch, storageKey}) {
  function updatePersonalConnections(connections) {
    setPersonalConnections(connections);
    setBotIds(getBotIds().filter(id => !id.startsWith("personal:")).concat(connections.map(item => "personal:" + item.uin)));
  }
  function activateForGuide(id) {
    if (getActiveBotId() !== id) { setActiveBotId(id); incrementEpoch(); }
  }
  function persistActiveBot() {
    try { localStorage.setItem(storageKey, getActiveBotId()); } catch (_) {}
  }
  function snapshot() { return {owner: getActiveBotId(), epoch: getEpoch()}; }
  function isCurrent(value) { return value.owner === getActiveBotId() && value.epoch === getEpoch(); }
  return {getSettings, setSettings, getPersonalConnections, setBotIds, updatePersonalConnections, activateForGuide, persistActiveBot, snapshot, isCurrent};
}

function createGuideWorkspaceCoordinator({workspace, getCredentials, getDraft, jget, accountUrl, checked, renderSettings, refreshStatus}) {
  async function reloadMain() {
    const snapshot = workspace.snapshot();
    const loaded = await jget("/api/settings");
    if (!workspace.isCurrent(snapshot)) return;
    workspace.setSettings(loaded);
    const credentials = getCredentials();
    workspace.setBotIds([...new Set((credentials.bots || []).map(bot => bot.appid).concat(
      (credentials.personal_bots || []).map(bot => bot.appid), workspace.getPersonalConnections().map(item => "personal:" + item.uin)))]);
    renderSettings(); await refreshStatus();
  }
  async function selectGuideWorkspace() {
    workspace.activateForGuide(getDraft().bot_id);
    const credentials = getCredentials();
    workspace.setBotIds((credentials.bots || []).map(bot => bot.appid).concat((credentials.personal_bots || []).map(bot => bot.appid)));
    const snapshot = workspace.snapshot();
    const loaded = checked(await jget(accountUrl("/api/settings")));
    if (!workspace.isCurrent(snapshot)) throw new Error(window.wrelayT("账号已切换，请重新打开配置向导。"));
    workspace.setSettings(loaded);
    workspace.persistActiveBot();
    renderSettings();
  }
  return {reloadMain, selectGuideWorkspace};
}

function createQQWorkspaceView({getState, setActiveQQBotId, QQ_BOT_WORKSPACE_KEY, escapeHtml}) {
function currentQQBotId() {
  const {qqBotIds, activeQQBotId} = getState();
  if (!qqBotIds.length) return "";
  if (!qqBotIds.includes(activeQQBotId)) {
    setActiveQQBotId(qqBotIds[0]);
    try { localStorage.setItem(QQ_BOT_WORKSPACE_KEY, qqBotIds[0]); } catch (e) {}
    return qqBotIds[0];
  }
  return activeQQBotId;
}

function groupInActiveQQBotWorkspace(group) {
  if (!group || !group.openid) return false;
  const active = currentQQBotId();
  const {qqBotIds} = getState();
  if (!group.bot_id && active.startsWith("personal:")) return false;
  const owner = String(group.bot_id || "");
  // 旧配置没有 Bot 归属时，沿用原有“第一个 Bot”语义，显示在第一个工作区。
  return owner === active || (!owner && active && active === qqBotIds[0]);
}

function renderQQBotWorkspace() {
  const {qqBotIds, qqBotAccounts, personalQQConnections, qqBotStatusKnown, qqAggregateStatusKnown, qqAggregateConnected, connectedQQBotIds} = getState();
  const select = document.getElementById("qqBotWorkspace");
  if (!select) return;
  const active = currentQQBotId();
  if (!qqBotIds.length) {
    select.innerHTML = window.wrelayMarkup('<option value="">未配置 QQ Bot</option>');
    select.disabled = true;
    return;
  }
  select.innerHTML = qqBotIds.map(function (botId) {
    const aggregateCanRepresentSingleBot = qqBotIds.length === 1 && qqAggregateStatusKnown;
    const statusKnown = qqBotStatusKnown || aggregateCanRepresentSingleBot;
    const connected = qqBotStatusKnown ? connectedQQBotIds.includes(botId) : qqAggregateConnected;
    const state = !statusKnown ? "状态未知" : connected ? "已连接" : "未连接";
    const personal = personalQQConnections.find(item => "personal:" + item.uin === botId);
    const bot = qqBotAccounts.find(item => String(item.appid) === botId);
    const personalName = personal && String(personal.name || "").trim();
    const botName = bot && String(bot.name || "").trim();
    const label = personal
      ? (personalName || ("个人 QQ · " + personal.uin)) + (personal.enabled ? "" : " · 已停用")
      : (botName || botId);
    return '<option value="' + escapeHtml(botId) + '"' + (botId === active ? ' hidden' : '') + '>' + escapeHtml(label) + " · " + state + '</option>';
  }).join("");
  select.value = active;
  select.disabled = qqBotIds.length < 2;
}

return {currentQQBotId, groupInActiveQQBotWorkspace, renderQQBotWorkspace};
}
