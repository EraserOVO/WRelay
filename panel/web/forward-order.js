function createForwardOrder({getSettings, getScheduledGroups, activeScheduledMessageGroup, getActiveFg, groupInActiveQQBotWorkspace, FG_X, FG_BILIBILI, FG_YOUTUBE, FG_DISCORD}) {
function applyDndOrder(bodyId, newIds) {
  const settings = getSettings();
  if (!newIds.length) return false;
  const pos = {};
  newIds.forEach(function (id, i) { pos[String(id)] = i; });
  let arr = null, memberSet = null;
  if (bodyId === "scheduledGroupMessageList" || bodyId === "scheduledGroupTargetList") {
    const group = activeScheduledMessageGroup();
    if (!group) return false;
    if (bodyId === "scheduledGroupMessageList") {
      const messages = group.messages || [];
      const byId = new Map(messages.map(message => [String(message.id), message]));
      if (byId.size !== messages.length || new Set(newIds.map(String)).size !== messages.length ||
          newIds.length !== messages.length || !newIds.every(id => byId.has(String(id)))) return false;
      group.messages = newIds.map(id => byId.get(String(id)));
    } else {
      if (group.target_mode !== "groups") return false;
      const targets = group.target_groups || [];
      if (targets.length !== newIds.length || !newIds.every(function (id) { return targets.map(String).includes(String(id)); })) return false;
      group.target_groups = newIds.map(String);
    }
    settings.scheduled_message = Object.assign({}, settings.scheduled_message || {}, {messages: [], message_groups: getScheduledGroups()});
    return true;
  }
  if (bodyId === "xSourceBody" || bodyId === "xXGroupBody") {
    // X 转发组成员排序：直接重排当前 X 组的 sources/groups
    // （只影响本组内的显示顺序，不重排全局注册实体）
    const xfg = getActiveFg(FG_X);
    if (!xfg) return false;
    const field = bodyId === "xSourceBody" ? "sources" : "groups";
    const members = (xfg[field] || []).map(String);
    const visibleMembers = bodyId === "xXGroupBody"
      ? members.filter(function (id) {
        const group = (settings.qq_group_openids || []).find(function (item) {
          return String(item.openid) === id;
        });
        return groupInActiveQQBotWorkspace(group);
      })
      : members;
    if (visibleMembers.length !== newIds.length) return false;
    const mset = {};
    visibleMembers.forEach(function (id) { mset[id] = true; });
    if (!newIds.every(function (id) { return mset[String(id)]; })) return false;
    if (bodyId === "xXGroupBody") {
      let index = 0;
      xfg[field] = members.map(function (id) {
        return mset[id] ? String(newIds[index++]) : id;
      });
    } else {
      xfg[field] = newIds.map(String);
    }
    return true;
  }
  if (bodyId === "bilibiliSourceBody" || bodyId === "bilibiliGroupBody") {
    const bfg = getActiveFg(FG_BILIBILI);
    if (!bfg) return false;
    const field = bodyId === "bilibiliSourceBody" ? "sources" : "groups";
    const members = (bfg[field] || []).map(String);
    const visibleMembers = bodyId === "bilibiliGroupBody"
      ? members.filter(function (id) {
        const group = (settings.qq_group_openids || []).find(function (item) {
          return String(item.openid) === id;
        });
        return groupInActiveQQBotWorkspace(group);
      })
      : members;
    if (visibleMembers.length !== newIds.length) return false;
    const mset = {};
    visibleMembers.forEach(function (id) { mset[id] = true; });
    if (!newIds.every(function (id) { return mset[String(id)]; })) return false;
    if (bodyId === "bilibiliGroupBody") {
      let index = 0;
      bfg[field] = members.map(function (id) {
        return mset[id] ? String(newIds[index++]) : id;
      });
    } else {
      bfg[field] = newIds.map(String);
    }
    return true;
  }
  if (bodyId === "youtubeSourceBody" || bodyId === "youtubeGroupBody") {
    // YouTube 转发组成员排序：直接重排当前组的 sources/groups（不动全局注册实体）
    const yfg = getActiveFg(FG_YOUTUBE);
    if (!yfg) return false;
    const field = bodyId === "youtubeSourceBody" ? "sources" : "groups";
    const members = (yfg[field] || []).map(String);
    const visibleMembers = bodyId === "youtubeGroupBody"
      ? members.filter(function (id) {
        const group = (settings.qq_group_openids || []).find(function (item) {
          return String(item.openid) === id;
        });
        return groupInActiveQQBotWorkspace(group);
      })
      : members;
    if (visibleMembers.length !== newIds.length) return false;
    const mset = {};
    visibleMembers.forEach(function (id) { mset[id] = true; });
    if (!newIds.every(function (id) { return mset[String(id)]; })) return false;
    if (bodyId === "youtubeGroupBody") {
      let index = 0;
      yfg[field] = members.map(function (id) {
        return mset[id] ? String(newIds[index++]) : id;
      });
    } else {
      yfg[field] = newIds.map(String);
    }
    return true;
  }
  if (bodyId === "chanBody") {
    arr = settings.discord_channels;
    memberSet = memberIdSet(getActiveFg(FG_DISCORD) && getActiveFg(FG_DISCORD).channels);
  } else if (bodyId === "groupBody") {
    arr = settings.qq_group_openids;
    memberSet = {};
    (getActiveFg(FG_DISCORD) && getActiveFg(FG_DISCORD).groups || []).forEach(function (id) {
      const group = (settings.qq_group_openids || []).find(function (item) {
        return String(item.openid) === String(id);
      });
      if (groupInActiveQQBotWorkspace(group)) memberSet[String(id)] = true;
    });
  } else if (bodyId === "userBody" || bodyId === "xUserBody") {
    // X → QQ 页的白名单表与 Discord 页共用同一份数组，全量排序
    arr = settings.qq_user_openids;
    memberSet = memberIdSet(arr && arr.map(function (u) { return u.openid; }));
  } else {
    return false;
  }
  if (!arr || !memberSet) return false;
  const getId = function (o) { return String(o.openid !== undefined ? o.openid : o.id); };
  // 校验：newIds 必须与当前可见成员一一对应（含数量一致），防止脏数据
  const members = arr.filter(function (o) { return memberSet[getId(o)]; });
  if (members.length !== newIds.length) return false;
  const byId = {};
  members.forEach(function (o) { byId[getId(o)] = o; });
  const ordered = newIds.map(function (id) { return byId[String(id)]; }).filter(Boolean);
  if (ordered.length !== newIds.length) return false;
  // 重排：成员按新顺序，非成员保持原相对位置（在原数组的成员槽位依次填入新顺序）
  let mi = 0;
  const result = [];
  arr.forEach(function (o) {
    if (memberSet[getId(o)]) result.push(ordered[mi++]);
    else result.push(o);
  });
  if (bodyId === "chanBody") settings.discord_channels = result;
  else if (bodyId === "groupBody") settings.qq_group_openids = result;
  else settings.qq_user_openids = result;
  return true;}

// {id1: true, id2: true, ...} —— 用于判断某实体是否为当前区域的成员
function memberIdSet(arr) {
  const m = {};
  (arr || []).forEach(function (id) { m[String(id)] = true; });
  return m;
}

return {applyDndOrder, memberIdSet};
}
