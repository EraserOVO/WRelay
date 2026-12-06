function initDragSort({applyDndOrder, saveAndReload, getSettings, getFgList, isFgRenameActive, FG_X, FG_BILIBILI, FG_YOUTUBE, FG_QQ, FG_DISCORD}) {
// ---------------- 表格行拖拽排序（鼠标事件实现 + 数据数组持久化） ----------------
// 作用区域：Discord 频道/接收群与授权用户，以及 X、Bilibili、YouTube 当前转发组的来源/接收群。
// 拖拽重排对应的全局列表或转发组成员数组，再通过 saveAndReload() 持久化；
// 行只能在同一表格内排序。
let dndState = null;   // {body, tr, id, startX, startY} —— 正在拖拽的源行

document.addEventListener("mousedown", function (e) {
  const handle = e.target.closest(".drag-handle");
  if (!handle) return;                                    // 只允许按住手柄拖拽
  const tr = handle.closest("tr[data-id]");
  if (!tr) return;
  const body = tr.parentElement;
  if (!body || !body.id) return;
  if (body.id === "steamSourceBody" || body.id === "steamGroups") return; // Steam 两张表由草稿保存器处理排序
  e.preventDefault();                                     // 防止文本选择干扰拖动
  dndState = {body: body, tr: tr, id: tr.getAttribute("data-id"), startX: e.clientX, startY: e.clientY};
  tr.classList.add("drag-src");
});

document.addEventListener("mousemove", function (e) {
  if (!dndState) return;
  e.preventDefault();
  // 指针移动超过阈值才算拖拽（区分“单击手柄”）
  if (Math.abs(e.clientX - dndState.startX) < 3 && Math.abs(e.clientY - dndState.startY) < 3) return;
  const body = dndState.body;
  // 清除上次的插入指示
  body.querySelectorAll("tr.drop-before, tr.drop-after").forEach(function (r) {
    r.classList.remove("drop-before", "drop-after");
  });
  // 计算指针下的目标行（限制在同一区域）
  const under = document.elementFromPoint(e.clientX, e.clientY);
  const tr = under ? under.closest("tr[data-id]") : null;
  if (!tr || tr.parentElement !== body || tr === dndState.tr) return;
  const r = tr.getBoundingClientRect();
  const after = e.clientY > r.top + r.height / 2;
  tr.classList.add(after ? "drop-after" : "drop-before");
});

document.addEventListener("mouseup", function (e) {
  if (!dndState) return;
  e.preventDefault();
  const st = dndState;
  dndState = null;
  st.tr.classList.remove("drag-src");
  const body = st.body;
  body.querySelectorAll("tr.drop-before, tr.drop-after").forEach(function (r) {
    r.classList.remove("drop-before", "drop-after");
  });
  // 拖动距离太小视为单击，不重排
  if (Math.abs(e.clientX - st.startX) < 3 && Math.abs(e.clientY - st.startY) < 3) return;
  if (!st.tr.isConnected) return;                          // 行已被重建，放弃
  // 计算目标行（跨区域直接忽略）
  const under = document.elementFromPoint(e.clientX, e.clientY);
  const targetTr = under ? under.closest("tr[data-id]") : null;
  const targetBody = targetTr ? targetTr.parentElement : (under ? under.closest("tbody") : null);
  if (!targetBody || targetBody !== body) return;          // 禁止跨区域拖动
  if (targetTr && targetTr !== st.tr) {
    const r = targetTr.getBoundingClientRect();
    const after = e.clientY > r.top + r.height / 2;
    body.insertBefore(st.tr, after ? targetTr.nextSibling : targetTr);
  } else if (!targetTr && body.lastElementChild && body.lastElementChild !== st.tr) {
    body.appendChild(st.tr);                               // 拖到区域末尾空白处
  } else {
    return;                                                // 落在自己行上，无变化
  }
  // 读取拖拽后的显示顺序，重排对应 settings 数据数组并走现有保存流程
  const ids = [];
  body.querySelectorAll("tr[data-id]").forEach(function (r) { ids.push(r.getAttribute("data-id")); });
  if (!applyDndOrder(body.id, ids)) return;
  saveAndReload();                                         // 现有保存：POST settings + 重渲染
});

// 将拖拽后的显示顺序写回 settings 对应数据数组（成员按新顺序，非成员保持原相对位置）
// ---------------- 转发组 tab 左右拖拽排序（鼠标事件实现 + 数组持久化） ----------------
// 作用区域：各链路页的转发组条（.fgtabs）。
// 按住转发组按钮（.fgtab）左右拖动调整顺序；松手后重排对应 settings 转发组数组并
// saveAndReload() 持久化（刷新后保持）。
let fgDnd = null;   // {wrap, btn, startX, startY} —— 正在拖拽的源转发组按钮
function fgCtxByWrap(wrap) {
  if (wrap && wrap.id === "xFgTabs") return FG_X;
  if (wrap && wrap.id === "bilibiliFgTabs") return FG_BILIBILI;
  if (wrap && wrap.id === "youtubeFgTabs") return FG_YOUTUBE;
  if (wrap && wrap.id === "qqFgTabs") return FG_QQ;
  return FG_DISCORD;
}
document.addEventListener("mousedown", function (e) {
  const btn = e.target.closest(".fgtab");
  if (!btn || btn.dataset.kind !== "fgTab") return;         // 只允许拖转发组按钮
  const wrap = btn.closest(".fgtabs");
  const list = btn.closest(".fgtab-list");
  if (!wrap || !list) return;
  if (isFgRenameActive()) return;                              // 重命名进行中不拖（避免与输入框冲突）
  e.preventDefault();                                      // 防止文本选择干扰拖动
  fgDnd = {wrap: wrap, list: list, btn: btn, startX: e.clientX, startY: e.clientY};
  btn.classList.add("drag-src");
});
document.addEventListener("mousemove", function (e) {
  if (!fgDnd) return;
  e.preventDefault();
  // 指针移动超过阈值才算拖拽（区分“单击切换转发组”）
  if (Math.abs(e.clientX - fgDnd.startX) < 3 && Math.abs(e.clientY - fgDnd.startY) < 3) return;
  const wrap = fgDnd.wrap;
  // 清除上次的插入指示
  wrap.querySelectorAll(".fgtab.drop-before, .fgtab.drop-after").forEach(function (b) {
    b.classList.remove("drop-before", "drop-after");
  });
  // 计算指针下的目标按钮（限制在同一转发组条）
  const under = document.elementFromPoint(e.clientX, e.clientY);
  const tab = under ? under.closest(".fgtab") : null;
  if (!tab || tab.closest(".fgtab-list") !== fgDnd.list || tab === fgDnd.btn) return;
  const r = tab.getBoundingClientRect();
  const after = e.clientX > r.left + r.width / 2;
  tab.classList.add(after ? "drop-after" : "drop-before");
});
document.addEventListener("mouseup", function (e) {
  if (!fgDnd) return;
  e.preventDefault();
  const st = fgDnd;
  fgDnd = null;
  st.btn.classList.remove("drag-src");
  const wrap = st.wrap;
  wrap.querySelectorAll(".fgtab.drop-before, .fgtab.drop-after").forEach(function (b) {
    b.classList.remove("drop-before", "drop-after");
  });
  // 拖动距离太小视为单击（切换转发组），不重排
  if (Math.abs(e.clientX - st.startX) < 3 && Math.abs(e.clientY - st.startY) < 3) return;
  if (!st.btn.isConnected) return;                          // 按钮已被重建，放弃
  // 计算目标按钮（跨转发组条直接忽略）
  const under = document.elementFromPoint(e.clientX, e.clientY);
  const targetTab = under ? under.closest(".fgtab") : null;
  if (targetTab && targetTab.closest(".fgtab-list") === st.list && targetTab !== st.btn) {
    const r = targetTab.getBoundingClientRect();
    const after = e.clientX > r.left + r.width / 2;
    st.list.insertBefore(st.btn, after ? targetTab.nextSibling : targetTab);
  } else if (!targetTab && st.list.lastElementChild && st.list.lastElementChild !== st.btn) {
    st.list.appendChild(st.btn);                            // 拖到条尾空白处
  } else {
    return;                                                 // 落回原位，无变化
  }
  // 读取拖拽后的显示顺序，重排对应 settings 转发组数组并持久化
  const ctx = fgCtxByWrap(wrap);
  const ids = [];
  wrap.querySelectorAll(".fgtab").forEach(function (b) { ids.push(b.dataset.id); });
  const list = getFgList(ctx);
  if (!ids.length || ids.length !== list.length) return;
  const byId = {};
  list.forEach(function (fg) { byId[fg.id] = fg; });
  const ordered = [];
  ids.forEach(function (id) { if (byId[id]) ordered.push(byId[id]); });
  if (ordered.length !== list.length) return;
  getSettings()[ctx.field] = ordered;
  saveAndReload();                                         // 现有保存：POST settings + 重渲染
});

}
