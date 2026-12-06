function createForwardTabs({getFgList, getActiveFg, setActiveFg, FG_CTX, FG_DISCORD, FG_X, FG_BILIBILI, FG_YOUTUBE, FG_QQ, forwardingGroupIsEmpty, showConfirmDlg, MAX_FG, isDesktopHost, getWorkspaceEpoch, showAlert, saveAndReload, renderSettings, createGroupRenameInput, SVG_PAUSE, SVG_PLAY, SVG_PEN, SVG_TRASH}) {
function renderFgTabs(ctx) {
  const wrap = document.getElementById(ctx.tabsId);
  if (!wrap) return;
  // 重命名进行中：跳过本上下文的 tab 区重建，保留重命名输入框与已输入内容
  // （30 秒周期 refreshIdentities 等触发的 renderSettings 不会销毁输入框；
  // 其余区域照常刷新，finish 后自动恢复正常渲染）
  if (fgRenameActive && fgRenameCtxKey === ctx.key) return;
  const list = getFgList(ctx);
  getActiveFg(ctx);   // 顺带校正 activeId（失效则回退并持久化）
  wrap.innerHTML = "";
  const tabList = document.createElement("div");
  tabList.className = "fgtab-list";
  const actionRail = document.createElement("div");
  actionRail.className = "fgtab-actions";
  wrap.appendChild(tabList);
  const keepActionRailOutsideScrollableTabs = isDesktopHost && ["x", "bilibili", "youtube", "qq"].includes(ctx.key);
  const ordered = list.slice();
  ordered.forEach(function (fg) {
    const isActive = fg.id === ctx.activeId;
    const enabled = fg.enabled !== false;
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = "fgtab" + (isActive ? " active" : "") + (enabled ? "" : " paused");
    tab.dataset.kind = "fgTab";
    tab.dataset.ctx = ctx.key;
    tab.dataset.id = fg.id;
    tab.title = enabled ? fg.name : fg.name + window.wrelayT("（已暂停）");
    const tabName = document.createElement("span");
    tabName.className = "fgtab-name";
    tabName.textContent = fg.name;
    tab.appendChild(tabName);
    if (!enabled) {
      const paused = document.createElement("span");
      paused.className = "fgtab-state";
      paused.textContent = window.wrelayT("暂停");
      tab.appendChild(paused);
    }
    tabList.appendChild(tab);
    if (isActive) {
      // 暂停/恢复、重命名/删除只对当前组可用（与 tab 并列，避免按钮嵌套）
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "fg-toggle rowicon" + (enabled ? "" : " paused");
      toggle.dataset.kind = "fgToggle";
      toggle.dataset.ctx = ctx.key;
      toggle.dataset.id = fg.id;
      toggle.title = enabled ? window.wrelayT("暂停该转发组") : window.wrelayT("恢复该转发组");
      toggle.setAttribute("aria-label", toggle.title);
      toggle.innerHTML = enabled ? SVG_PAUSE : SVG_PLAY;
      actionRail.appendChild(toggle);
      const rename = document.createElement("button");
      rename.type = "button";
      rename.className = "fgctrl rowicon";
      rename.dataset.kind = "fgRename";
      rename.dataset.ctx = ctx.key;
      rename.dataset.id = fg.id;
      rename.title = window.wrelayT("重命名转发组");
      rename.setAttribute("aria-label", rename.title);
      rename.innerHTML = SVG_PEN;
      actionRail.appendChild(rename);
      const canDelete = list.length > 1 || (ctx.key === "qq" && (fg.groups || []).length <= 1);
      if (canDelete) {
        const del = document.createElement("button");
        del.type = "button";
        del.className = "fgctrl rowicon fg-delete";
        del.dataset.kind = "fgDel";
        del.dataset.ctx = ctx.key;
        del.dataset.id = fg.id;
        del.title = window.wrelayT("删除转发组");
        del.setAttribute("aria-label", del.title);
        del.innerHTML = SVG_TRASH;   // 与成员行内删除按钮同一白色垃圾桶图标
        actionRail.appendChild(del);
      }
    }
  });
  let addButton = null;
  // 达到上限(30)后直接不显示新增按钮，删除一个后自动恢复
  if (list.length < MAX_FG) {
    const add = document.createElement("button");
    add.type = "button";
    add.className = "fgtab-add";
    add.id = ctx.addBtnId;
    add.title = window.wrelayT("添加转发组");
    add.setAttribute("aria-label", window.wrelayT("添加转发组"));
    add.innerHTML = mcIcon("add", 16);
    addButton = add;
  }
  if (addButton) tabList.appendChild(addButton);
  if (actionRail.childElementCount) {
    (keepActionRailOutsideScrollableTabs ? wrap : tabList).appendChild(actionRail);
  }
}
async function addForwardingGroup(ctx) {
  const list = getFgList(ctx);
  if (list.length >= MAX_FG) { showAlert(window.wrelayT("添加转发组"), window.wrelayT("最多 ") + MAX_FG + window.wrelayT(" 个转发组")); return; }
  // 空组：不复制任何成员；名称自动取未占用的「转发组N」（从 1 起找）
  let n = 1;
  const names = {};
  list.forEach(function (g) { names[g.name] = true; });
  while (names["转发组" + n]) n++;
  const fg = {
    id: ctx.idPrefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name: "转发组" + n,
    enabled: true,
    disabled_groups: [],
  };
  ctx.emptyMembers.forEach(function (f) { fg[f] = []; });
  list.push(fg);
  ctx.activeId = fg.id;
  try { localStorage.setItem(ctx.storageKey, fg.id); } catch (e) {}
  return await saveAndReload();
}
let fgRenameActive = false;
let fgRenameCtxKey = null;   // 正在重命名的转发组上下文 key（discord / x）
function startFgRename(ctx, groupId) {
  const fg = getFgList(ctx).find(item => item.id === groupId);
  // 转发组重命名
  if (!fg || fgRenameActive) return;
  const wrap = document.getElementById(ctx.tabsId);
  const tabs = Array.prototype.slice.call(wrap.querySelectorAll(".fgtab"));
  const tabBtn = tabs.find(function (b) { return b.dataset.id === fg.id; });
  if (!tabBtn) return;
  const epoch = getWorkspaceEpoch();
  fgRenameActive = true;
  fgRenameCtxKey = ctx.key;
  const input = createGroupRenameInput(tabBtn, fg.name, "重命名转发组");
  tabBtn.replaceWith(input);
  input.focus();
  input.select();
  let done = false;
  const finish = function (commit) {
    if (done) return;
    done = true;
    fgRenameActive = false;
    fgRenameCtxKey = null;
    const v = input.value.trim();
    if (epoch !== getWorkspaceEpoch()) return;
    const current = getFgList(ctx).find(item => item.id === groupId);
    if (commit && current && v && v !== current.name) {
      current.name = v;
      saveAndReload();
    } else {
      renderSettings();
    }
  };
  input.addEventListener("keydown", function (ev) {
    if (ev.key === "Enter") { ev.preventDefault(); finish(true); }
    else if (ev.key === "Escape") { ev.preventDefault(); finish(false); }
  });
  input.addEventListener("blur", function () { finish(true); });
}

async function toggleForwardingGroup(ctx, groupId) {
  const fg = getFgList(ctx).find(item => item.id === groupId);
  if (!fg) return;
  fg.enabled = fg.enabled === false;
  await saveAndReload();
}

async function deleteForwardingGroup(ctx, groupId) {
  const fg = getFgList(ctx).find(item => item.id === groupId);
  if (!fg) return;
  const epoch = getWorkspaceEpoch();
  const removeGroup = async function () {
    if (epoch !== getWorkspaceEpoch()) return;
    const list = getFgList(ctx);
    const index = list.findIndex(item => item.id === groupId);
    if (index < 0) return;
    list.splice(index, 1);
    if (ctx.activeId === groupId) {
      const next = list[Math.max(0, index - 1)] || null;
      ctx.activeId = next ? next.id : null;
      try { localStorage.setItem(ctx.storageKey, ctx.activeId || ""); } catch (e) {}
    }
    await saveAndReload();
  };
  if (forwardingGroupIsEmpty(ctx, fg)) await removeGroup();
  else showConfirmDlg(window.wrelayT("删除转发组"), window.wrelayT("确定删除转发组「") + fg.name + window.wrelayT("」？成员关系会移除，但") + (ctx.key === "x" || ctx.key === "youtube" ? window.wrelayT("来源和群") : ctx.key === "qq" ? window.wrelayT("群") : window.wrelayT("频道和群")) + window.wrelayT("本身不会删除。"), removeGroup, "删除");
}

const addGroupButtons = {btnAddFg: FG_DISCORD, btnAddXFg: FG_X, btnAddBilibiliFg: FG_BILIBILI, btnAddYoutubeFg: FG_YOUTUBE, btnAddQQFg: FG_QQ};
function isForwardTabAction(button) {
  return ["fgTab", "fgToggle", "fgRename", "fgDel"].includes(button.dataset.kind) || Object.hasOwn(addGroupButtons, button.id);
}
async function handleForwardTabAction(button) {
  const kind = button.dataset.kind;
  if (kind === "fgTab") setActiveFg(FG_CTX[button.dataset.ctx] || FG_DISCORD, button.dataset.id);
  else if (kind === "fgToggle") await toggleForwardingGroup(FG_CTX[button.dataset.ctx] || FG_DISCORD, button.dataset.id);
  else if (kind === "fgRename") { const ctx = FG_CTX[button.dataset.ctx]; if (ctx) startFgRename(ctx, button.dataset.id); }
  else if (kind === "fgDel") { const ctx = FG_CTX[button.dataset.ctx]; if (ctx) await deleteForwardingGroup(ctx, button.dataset.id); }
  else if (Object.hasOwn(addGroupButtons, button.id)) {
    if (button.id === "btnAddBilibiliFg" || button.id === "btnAddYoutubeFg") await addForwardingGroup(addGroupButtons[button.id]);
    else void addForwardingGroup(addGroupButtons[button.id]);
  }
}

function resetFgRename() { fgRenameActive = false; fgRenameCtxKey = null; }
function isFgRenameActive() { return fgRenameActive; }
return {renderFgTabs, addForwardingGroup, startFgRename, resetFgRename, isFgRenameActive, toggleForwardingGroup, deleteForwardingGroup, isForwardTabAction, handleForwardTabAction};
}
