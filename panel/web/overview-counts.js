function createOverviewCounts({getSettings, groupInActiveQQBotWorkspace, xSourceKey, bilibiliSourceId, youtubeSourceId}) {
function enabledTotal(field) {
  const settings = getSettings();
  const items = settings && Array.isArray(settings[field]) ? settings[field] : [];
  return {
    enabled: items.filter(function (item) { return item && item.enabled !== false; }).length,
    total: items.length,
  };
}

function routedEnabledTotal(itemsField, groupsField, memberField, itemKey) {
  const settings = getSettings();
  const items = settings && Array.isArray(settings[itemsField]) ? settings[itemsField] : [];
  const activeTargets = new Set(((settings && Array.isArray(settings.qq_group_openids)) ? settings.qq_group_openids : [])
    .filter(groupInActiveQQBotWorkspace)
    .filter(function (group) { return group.enabled !== false; })
    .map(function (group) { return String(group.openid); }));
  const routedKeys = new Set();
  const groups = settings && Array.isArray(settings[groupsField]) ? settings[groupsField] : [];
  groups.forEach(function (group) {
    if (!group || group.enabled === false || !Array.isArray(group.groups)
        || !group.groups.some(function (id) { return activeTargets.has(String(id)); })) return;
    (Array.isArray(group[memberField]) ? group[memberField] : []).forEach(function (id) {
      routedKeys.add(String(id));
    });
  });
  const routedItems = items.filter(function (item) {
    return item && routedKeys.has(String(itemKey(item) || ""));
  });
  return {
    enabled: routedItems.filter(function (item) { return item.enabled !== false; }).length,
    total: routedItems.length,
  };
}

function renderOverviewCounts() {
  const settings = getSettings();
  const activeGroups = ((settings && settings.qq_group_openids) || []).filter(groupInActiveQQBotWorkspace);
  const groups = {enabled: activeGroups.filter(function (item) { return item.enabled !== false; }).length, total: activeGroups.length};
  const users = enabledTotal("qq_user_openids");
  const routes = [
    ["overviewDiscordMeta", routedEnabledTotal("discord_channels", "forwarding_groups", "channels", function (item) { return item.id; }), "频道"],
    ["overviewXMeta", routedEnabledTotal("x_rss_sources", "x_forwarding_groups", "sources", function (item) { return xSourceKey(item.source); }), "来源"],
    ["overviewBilibiliMeta", routedEnabledTotal("bilibili_sources", "bilibili_forwarding_groups", "sources", function (item) { return item.id || bilibiliSourceId(item.kind, item.value); }), "来源"],
    ["overviewYoutubeMeta", routedEnabledTotal("youtube_sources", "youtube_forwarding_groups", "sources", function (item) { return item.id || youtubeSourceId(item.value); }), "来源"],
    ["overviewSteamMeta", routedEnabledTotal("steam_sources", "steam_forwarding_groups", "sources", function (item) { return item.id; }), "来源"],
  ];
  routes.forEach(function (route) {
    const el = document.getElementById(route[0]);
    if (el) el.textContent = window.wrelayT("启用") + route[2] + " " + route[1].enabled + "/" + route[1].total
      + window.wrelayT(" · 接收群 ") + groups.enabled + "/" + groups.total;
  });
  const qqMeta = document.getElementById("overviewQQMeta");
  if (qqMeta) qqMeta.textContent = window.wrelayT("授权用户 ") + users.enabled + "/" + users.total
    + window.wrelayT(" · 目标群 ") + groups.enabled + "/" + groups.total;
}

return {enabledTotal, routedEnabledTotal, renderOverviewCounts};
}
