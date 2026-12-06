function createForwardingChange({getSettings, FG_X, FG_BILIBILI, FG_YOUTUBE, FG_QQ, FG_DISCORD, FG_CTX, setSourceMembersEnabled, xSourceKey, bilibiliSourceId, youtubeSourceId, updateSourcePollingSetting, getActiveFg, memberIdSet, setFgTargetEnabled, activeScheduledMessageGroup, groupInActiveQQBotWorkspace, scheduledMessageGroupTargetSelection, setScheduledTargetEnabled, saveAndReload, saveScheduledMessageGroups}) {
const handledIds = new Set(["xSourceAllEnabled", "bilibiliSourceAllEnabled", "youtubeSourceAllEnabled", "xRsshubBase", "xPollInterval", "bilibiliRsshubBase", "bilibiliPollInterval", "youtubePollInterval", "bilibiliMinSendInterval", "bilibiliHourlyLimit", "bilibiliBacklogLimit", "bilibiliOverflowPolicy", "xUserAllEnabled", "scheduledGroupTargetsAllEnabled", "groupAllEnabled", "xGroupAllEnabled", "bilibiliGroupAllEnabled", "youtubeGroupAllEnabled", "qqGroupAllEnabled", "chanAllEnabled", "userAllEnabled"]);
const handledKinds = new Set(["forwardGroupTarget", "scheduledTargetGroup", "xSource", "biliSource", "youtubeSource", "xUser", "group", "chan", "user"]);
function canHandleForwardingChange(el) { return handledIds.has(el.id) || handledKinds.has(el.dataset.kind); }
async function handleForwardingChange(el) {
  const settings = getSettings();
  if (el.id === "xSourceAllEnabled" || el.id === "bilibiliSourceAllEnabled" || el.id === "youtubeSourceAllEnabled") {
    if (el.id === "xSourceAllEnabled") setSourceMembersEnabled(FG_X, settings.x_rss_sources, source => xSourceKey(source.source), el.checked);
    else if (el.id === "bilibiliSourceAllEnabled") setSourceMembersEnabled(FG_BILIBILI, settings.bilibili_sources, source => String(source.id || bilibiliSourceId(source.kind || "up", source.value || "")), el.checked);
    else setSourceMembersEnabled(FG_YOUTUBE, settings.youtube_sources, source => String(source.id || youtubeSourceId(source.value)), el.checked);
    await saveAndReload();
    return;
  }
  if (updateSourcePollingSetting(settings, el)) {
    await saveAndReload();
    return;
  }
  if (el.id === "bilibiliMinSendInterval" || el.id === "bilibiliHourlyLimit" || el.id === "bilibiliBacklogLimit" || el.id === "bilibiliOverflowPolicy") {
    const protection = Object.assign({
      min_send_interval: 60,
      hourly_limit: 10,
      backlog_limit: 10,
      overflow_policy: "latest",
    }, settings.bilibili_protection || {});
    if (el.id === "bilibiliMinSendInterval") {
      let v = parseInt(el.value, 10);
      if (!(v >= 0)) v = 60;
      if (v > 86400) v = 86400;
      protection.min_send_interval = v;
      el.value = v;
    } else if (el.id === "bilibiliHourlyLimit") {
      let v = parseInt(el.value, 10);
      if (!(v > 0)) v = 10;
      if (v > 10000) v = 10000;
      protection.hourly_limit = v;
      el.value = v;
    } else if (el.id === "bilibiliBacklogLimit") {
      let v = parseInt(el.value, 10);
      if (!(v > 0)) v = 10;
      if (v > 1000) v = 1000;
      protection.backlog_limit = v;
      el.value = v;
    } else {
      protection.overflow_policy = el.value === "oldest" ? "oldest" : "latest";
    }
    settings.bilibili_protection = protection;
    await saveAndReload();
    return;
  }
  if (el.id === "xUserAllEnabled") {
    settings.qq_user_openids.forEach(function (u) { u.enabled = el.checked; });
    await saveAndReload();
    return;
  }
  if (el.id === "scheduledGroupTargetsAllEnabled") {
    const group = activeScheduledMessageGroup();
    if (!group) return;
    const qqGroups = (settings.qq_group_openids || []).filter(groupInActiveQQBotWorkspace);
    scheduledMessageGroupTargetSelection(group, qqGroups).ids.forEach(function (id) { setScheduledTargetEnabled(group, id, el.checked); });
    await saveScheduledMessageGroups();
    return;
  }
  if (el.id === "groupAllEnabled" || el.id === "xGroupAllEnabled" || el.id === "bilibiliGroupAllEnabled" || el.id === "youtubeGroupAllEnabled" || el.id === "qqGroupAllEnabled") {
    const ctx = el.id === "xGroupAllEnabled" ? FG_X : el.id === "bilibiliGroupAllEnabled" ? FG_BILIBILI : el.id === "youtubeGroupAllEnabled" ? FG_YOUTUBE : el.id === "qqGroupAllEnabled" ? FG_QQ : FG_DISCORD;
    const fg = getActiveFg(ctx);
    (fg && fg.groups || []).forEach(function (id) { setFgTargetEnabled(fg, id, el.checked); });
    await saveAndReload();
    return;
  }
  if (el.id === "chanAllEnabled") {
    const fg = getActiveFg(FG_DISCORD);
    const channelSet = memberIdSet(fg && fg.channels);
    settings.discord_channels.forEach(function (c) {
      if (channelSet[String(c.id)]) c.enabled = el.checked;
    });
    await saveAndReload();
    return;
  }
  if (el.id === "userAllEnabled") {
    settings.qq_user_openids.forEach(function (u) { u.enabled = el.checked; });
    await saveAndReload();
    return;
  }
  if (!el.dataset.kind) return;
  if (el.dataset.kind === "forwardGroupTarget") {
    const fg = getActiveFg(FG_CTX[el.dataset.fg] || FG_DISCORD);
    if (!fg) return;
    setFgTargetEnabled(fg, el.dataset.openid, el.checked);
    await saveAndReload();
    return;
  }
  if (el.dataset.kind === "scheduledTargetGroup") {
    setScheduledTargetEnabled(activeScheduledMessageGroup(), el.dataset.openid, el.checked);
    await saveScheduledMessageGroups();
    return;
  }
  if (el.dataset.kind === "xSource") {
    const s = (settings.x_rss_sources || [])[Number(el.dataset.i)];
    if (s) {
      s.enabled = el.checked;
      await saveAndReload();
    }
    return;
  }
  if (el.dataset.kind === "biliSource") {
    const source = (settings.bilibili_sources || [])[Number(el.dataset.i)];
    if (source) {
      source.enabled = el.checked;
      await saveAndReload();
    }
    return;
  }
  if (el.dataset.kind === "youtubeSource") {
    const source = (settings.youtube_sources || [])[Number(el.dataset.i)];
    if (source) {
      source.enabled = el.checked;
      await saveAndReload();
    }
    return;
  }
  if (el.dataset.kind === "xUser") {
    const u = settings.qq_user_openids[Number(el.dataset.i)];
    if (u) {
      u.enabled = el.checked;
      await saveAndReload();
    }
    return;
  }
  if (el.dataset.kind === "group") {
    settings.qq_group_openids[Number(el.dataset.i)].enabled = el.checked;
    await saveAndReload();
  } else if (el.dataset.kind === "chan") {
    settings.discord_channels[Number(el.dataset.i)].enabled = el.checked;
    await saveAndReload();
  } else if (el.dataset.kind === "user") {
    settings.qq_user_openids[Number(el.dataset.i)].enabled = el.checked;
    await saveAndReload();
  }
}
return {canHandleForwardingChange, handleForwardingChange};
}
