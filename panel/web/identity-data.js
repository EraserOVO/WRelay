function createIdentityData({jget, renderSettings, getWorkspaceEpoch}) {
  let identityData = {users: [], groups: []};
  let channelNames = {}, channelGuildIds = {};
  let identityRequest = 0, identityAccepted = 0, channelRequest = 0, channelAccepted = 0;
  function getChannelNameState() { return {names: channelNames, guildIds: channelGuildIds}; }
  function setChannelNameState(state) { channelNames = state.names; channelGuildIds = state.guildIds; }
  function clearChannelNames() { channelNames = {}; channelGuildIds = {}; }
  function getChannelNames() { return channelNames; }
  function discordChannelUrl(channelId) {
    const id = String(channelId || "").trim();
    const guildId = String(channelGuildIds[id] || "").trim();
    if (!/^\d+$/.test(id) || !/^\d+$/.test(guildId)) return "";
    return "https://discord.com/channels/" + guildId + "/" + id;
  }

  function identityName(kind, openid) {
    const map = {};
    (identityData[kind] || []).forEach(function (item) {
      map[item.openid] = item;
    });
    const item = map[openid];
    return (item && item.name) || "";
  }

  async function refreshIdentities() {
    const epoch = getWorkspaceEpoch(), request = ++identityRequest;
    try {
      const result = await jget("/api/identities");
      if (epoch !== getWorkspaceEpoch() || request < identityAccepted) return;
      if (result && result.ok) {
        identityAccepted = request;
        identityData = {users: result.users || [], groups: result.groups || []};
        renderSettings();
      }
    } catch (err) { /* 身份库不可用时保留已有名称 */ }
  }

  async function refreshChannelNames() {
    const epoch = getWorkspaceEpoch(), request = ++channelRequest;
    try {
      const result = await jget("/api/channel-names");
      if (epoch !== getWorkspaceEpoch() || request < channelAccepted) return;
      if (result && (result.names || result.guild_ids)) channelAccepted = request;
      if (result && result.names) channelNames = result.names || {};
      if (result && result.guild_ids) channelGuildIds = result.guild_ids || {};
    } catch (err) { /* 辅助数据不可用时保留已有映射 */ }
    if (epoch === getWorkspaceEpoch()) renderSettings();
  }

  return {identityName, refreshIdentities, refreshChannelNames, getChannelNameState, setChannelNameState, clearChannelNames, getChannelNames, discordChannelUrl};
}
