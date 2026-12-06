function createForwardContexts() {
const FG_DISCORD = {
  key: "discord",
  field: "forwarding_groups",
  memberField: {chan: "channels", group: "groups"},
  emptyMembers: ["channels", "groups"],
  storageKey: "wrelay_active_fg",
  idPrefix: "fg_",
  tabsId: "fgTabs",
  addBtnId: "btnAddFg",
  activeId: null,
};
const FG_X = {
  key: "x",
  field: "x_forwarding_groups",
  memberField: {source: "sources", group: "groups"},
  emptyMembers: ["sources", "groups"],
  storageKey: "wrelay_active_xfg",
  idPrefix: "xfg_",
  tabsId: "xFgTabs",
  addBtnId: "btnAddXFg",
  activeId: null,
};
const FG_BILIBILI = {
  key: "bilibili",
  field: "bilibili_forwarding_groups",
  memberField: {biliSource: "sources", source: "sources", group: "groups"},
  emptyMembers: ["sources", "groups"],
  storageKey: "wrelay_active_bilibili_fg",
  idPrefix: "bilibili_fg_",
  tabsId: "bilibiliFgTabs",
  addBtnId: "btnAddBilibiliFg",
  activeId: null,
};
const FG_YOUTUBE = {
  key: "youtube",
  field: "youtube_forwarding_groups",
  memberField: {youtubeSource: "sources", source: "sources", group: "groups"},
  emptyMembers: ["sources", "groups"],
  storageKey: "wrelay_active_youtube_fg",
  idPrefix: "youtube_fg_",
  tabsId: "youtubeFgTabs",
  addBtnId: "btnAddYoutubeFg",
  activeId: null,
};
const FG_QQ = {
  key: "qq",
  field: "qq_forwarding_groups",
  memberField: {group: "groups"},
  emptyMembers: ["groups"],
  storageKey: "wrelay_active_qqfg",
  idPrefix: "qqfg_",
  tabsId: "qqFgTabs",
  addBtnId: "btnAddQQFg",
  activeId: null,
};
const FG_CTX = {discord: FG_DISCORD, x: FG_X, bilibili: FG_BILIBILI, youtube: FG_YOUTUBE, qq: FG_QQ};
try { FG_DISCORD.activeId = localStorage.getItem(FG_DISCORD.storageKey); } catch (e) { FG_DISCORD.activeId = null; }
try { FG_X.activeId = localStorage.getItem(FG_X.storageKey); } catch (e) { FG_X.activeId = null; }
try { FG_BILIBILI.activeId = localStorage.getItem(FG_BILIBILI.storageKey); } catch (e) { FG_BILIBILI.activeId = null; }
try { FG_YOUTUBE.activeId = localStorage.getItem(FG_YOUTUBE.storageKey); } catch (e) { FG_YOUTUBE.activeId = null; }
try { FG_QQ.activeId = localStorage.getItem(FG_QQ.storageKey); } catch (e) { FG_QQ.activeId = null; }
return {FG_DISCORD, FG_X, FG_BILIBILI, FG_YOUTUBE, FG_QQ, FG_CTX};
}

function createForwardGroups({getSettings, getWorkspaceEpoch, renderSettings, showConfirmDlg, saveAndReload}) {
function getFgList(ctx) {
  const settings = getSettings();
  if (!settings) return [];
  // 新增链路的旧配置可能尚未含有对应字段；先挂回 settings，
  // 否则对临时空数组 push 后会在保存前丢失，表现为“添加转发组无反应”。
  if (!Array.isArray(settings[ctx.field])) settings[ctx.field] = [];
  return settings[ctx.field];
}
function forwardingGroupIsEmpty(ctx, fg) {
  return !!fg && ctx.emptyMembers.every(function (field) {
    const members = fg[field];
    return members == null || (Array.isArray(members) && members.length === 0);
  });
}
function getActiveFg(ctx) {
  const list = getFgList(ctx);
  if (!list.length) return null;
  let fg = null;
  if (ctx.activeId) {
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === ctx.activeId) { fg = list[i]; break; }
    }
  }
  if (!fg) {
    // 当前 id 失效（组被删除/首次访问）：回退第一个组并固定记录
    fg = list[0];
    ctx.activeId = fg.id;
    try { localStorage.setItem(ctx.storageKey, ctx.activeId); } catch (e) {}
  }
  return fg;
}
function setActiveFg(ctx, id) {
  ctx.activeId = id;
  try { localStorage.setItem(ctx.storageKey, id); } catch (e) {}
  renderSettings();
}
function fgTargetEnabled(fg, id) {
  return !((fg && fg.disabled_groups) || []).map(String).includes(String(id));
}
function setFgTargetEnabled(fg, id, enabled) {
  if (!fg) return;
  const value = String(id);
  const disabled = new Set((fg.disabled_groups || []).map(String));
  if (enabled) disabled.delete(value); else disabled.add(value);
  fg.disabled_groups = Array.from(disabled);
}
function toggleFgMember(fg, id, field, on) {
  // 只修改当前组的成员集合（channels/sources/groups）；id 统一转字符串存储
  if (!fg) return;
  const idStr = String(id);
  const arr = fg[field] || [];
  const idx = arr.indexOf(idStr);
  if (on && idx < 0) arr.push(idStr);
  if (!on && idx >= 0) arr.splice(idx, 1);
  if (field === "groups") {
    fg.disabled_groups = (fg.disabled_groups || []).map(String).filter(function (value) { return value !== idStr; });
  }
}
function removeFgMember(ctx, id, field) {
  // 只把实体从当前转发组移除（脱组）：不删全局实体、不影响其他组
  const fg = getActiveFg(ctx);
  if (!fg) return;
  const idStr = String(id);
  if (!(fg[field] || []).some(value => String(value) === idStr)) return;
  const groupId = fg.id;
  const epoch = getWorkspaceEpoch();
  showConfirmDlg(window.wrelayT("移出当前转发组"), window.wrelayT("将此成员移出「") + fg.name + window.wrelayT("」？注册记录及其他组不受影响。"), async function () {
    if (epoch !== getWorkspaceEpoch()) return;
    const current = getFgList(ctx).find(item => item.id === groupId);
    if (!current || !(current[field] || []).some(value => String(value) === idStr)) return;
    current[field] = current[field].filter(value => String(value) !== idStr);
    if (field === "groups") current.disabled_groups = (current.disabled_groups || []).map(String).filter(value => value !== idStr);
    await saveAndReload();
  }, "移出");
}
function setSourceMembersEnabled(ctx, sources, idOf, enabled) {
  const group = getActiveFg(ctx);
  const members = {};
  (group && group.sources || []).forEach(function (id) { members[String(id)] = true; });
  (sources || []).forEach(function (source) {
    if (members[idOf(source)]) source.enabled = enabled;
  });
}
return {getFgList, forwardingGroupIsEmpty, getActiveFg, setActiveFg, fgTargetEnabled, setFgTargetEnabled, toggleFgMember, removeFgMember, setSourceMembersEnabled};
}
