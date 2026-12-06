function createConfirmDialog({clearScheduledPicker, localizeUserError, SVG_PEN, SVG_ORIGINAL_OFF}) {
let confirmAction = null;
function setConfirmAction(action) { confirmAction = action; }
async function acceptConfirm() {
  const action = confirmAction;
  hideConfirm();
  if (action) await action();
}
function setConfirmButtons(okText, showCancel, cancelText, showOk) {
  const ok = document.getElementById("confirmOk");
  ok.textContent = window.wrelayExact(okText);
  ok.classList.toggle("danger", /删除|清空|移出/.test(okText));
  ok.dataset.saveForm = String(okText === "保存");
  ok.style.display = showOk === false ? "none" : "";
  const cancel = document.getElementById("confirmCancel");
  cancel.hidden = !showCancel;
  cancel.textContent = window.wrelayExact(cancelText || "取消");
}

function showAlert(title, message, opts) {
  clearScheduledPicker();
  document.getElementById("confirmTitle").textContent = window.wrelayExact(title);
  const body = document.getElementById("confirmBody");
  body.innerHTML = "";
  const p = document.createElement("div");
  p.style.whiteSpace = "pre-wrap";
  if (opts && opts.emptyState) p.className = "registration-empty-state";
  p.textContent = window.wrelayExact(localizeUserError(message));
  body.appendChild(p);
  setConfirmButtons("确定", false);
  setConfirmAction(null);
  document.getElementById("confirmModal").style.display = "flex";
}

function showConfirmDlg(title, message, onOk, okText) {
  clearScheduledPicker();
  const alreadyOpen = getComputedStyle(document.getElementById("confirmModal")).display !== "none";
  document.getElementById("confirmTitle").textContent = window.wrelayExact(title);
  const body = document.getElementById("confirmBody");
  body.innerHTML = "";
  const p = document.createElement("div");
  p.style.whiteSpace = "pre-wrap";
  p.textContent = window.wrelayExact(localizeUserError(message));
  body.appendChild(p);
  setConfirmButtons(okText || "确定", true);
  setConfirmAction(onOk);
  document.getElementById("confirmModal").style.display = "flex";
  window.dismissWRelayTooltip?.();
  if (alreadyOpen) document.getElementById("confirmCancel").focus();
}

function showConfirmSelect(title, items, labelFn, onOkSelected, opts) {
  clearScheduledPicker();
  opts = opts || {};
  const defaultChecked = opts.defaultChecked;
  const groupBy = opts.groupBy || null;
  document.getElementById("confirmTitle").textContent = window.wrelayT(title);
  const body = document.getElementById("confirmBody");
  body.innerHTML = "";
  const rows = [];
  function renderRow(it) {
    const row = document.createElement("label");
    if (opts.cardRows) row.className = "registry-picker-row";
    else row.style.cssText = "display:flex;align-items:center;gap:8px;cursor:pointer;padding:2px 0;";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = typeof defaultChecked === "function" ? !!defaultChecked(it) : defaultChecked !== false;
    cb.style.width = "16px";
    cb.style.height = "16px";
    const span = document.createElement("span");
    span.className = opts.cardRows ? "registry-picker-info" : "mono";
    span.style.flex = "1";
    span.style.minWidth = "0";
    const labelLink = typeof opts.labelLinkFn === "function" ? opts.labelLinkFn(it) : "";
    const detail = opts.cardRows && typeof opts.detailFn === "function" ? String(opts.detailFn(it) || "") : "";
    let displayLabel = String(labelFn(it));
    if (detail && displayLabel.endsWith(detail + ")")) displayLabel = displayLabel.slice(0, -(detail.length + 2)).trim();
    else if (detail && displayLabel.endsWith(detail)) displayLabel = displayLabel.slice(0, -detail.length).replace(/\s*·\s*$/, "").trim();
    if (!displayLabel) displayLabel = detail;
    const name = document.createElement("span");
    if (opts.cardRows) name.className = "registry-picker-name";
    if (labelLink) {
      const link = document.createElement("a");
      link.className = "x-account-link";
      link.href = labelLink;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = displayLabel;
      link.title = window.wrelayT("打开 X 主页");
      link.addEventListener("click", function (e) { e.stopPropagation(); });
      name.appendChild(link);
    } else {
      name.textContent = displayLabel;
    }
    name.title = displayLabel;
    span.appendChild(name);
    if (detail && detail !== displayLabel) {
      const secondary = document.createElement("span");
      secondary.className = "registry-picker-detail";
      secondary.textContent = detail;
      secondary.title = detail;
      span.appendChild(secondary);
    }
    row.appendChild(cb);
    row.appendChild(span);
    if (opts.onRowEdit) {
      const edit = document.createElement("button");
      edit.type = "button";
      edit.innerHTML = SVG_PEN;
       edit.className = "sec rowicon registry-edit-icon";
      edit.title = window.wrelayT("编辑群资料");
      edit.setAttribute("aria-label", window.wrelayT("编辑群资料"));
      edit.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); opts.onRowEdit(it); });
      row.appendChild(edit);
    }
    if (opts.onRowDelete) {
      // 删除按钮贴近窗口右边缘；转发组选择窗使用垃圾桶图标。
      const del = document.createElement("button");
      del.type = "button";
      del.innerHTML = opts.rowDeleteIcon || SVG_ORIGINAL_OFF;
      del.className = "danger rowicon";
      del.style.flex = "none";
      del.title = window.wrelayT("删除注册记录");
      del.setAttribute("aria-label", window.wrelayT("删除注册记录"));
      del.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        opts.onRowDelete(it);
      });
      row.appendChild(del);
    }
    body.appendChild(row);
    rows.push({it: it, cb: cb});
  }
  if (groupBy) {
    // 按分组字段聚合渲染：每个分组标题下方列出该组条目（保持组首次出现顺序）
    const order = [];
    const groups = {};
    items.forEach(function (it) {
      const g = String(groupBy(it) || "其他");
      if (!Object.prototype.hasOwnProperty.call(groups, g)) {
        groups[g] = [];
        order.push(g);
      }
      groups[g].push(it);
    });
    order.forEach(function (g) {
      const gh = document.createElement("div");
      gh.className = "sel-group-title";
      gh.textContent = g;
      body.appendChild(gh);
      groups[g].forEach(renderRow);
    });
  } else {
    items.forEach(renderRow);
  }
  setConfirmButtons(opts.okText || "确认添加", true);
  setConfirmAction(function () {
    const selected = rows.filter(function (b) { return b.cb.checked; }).map(function (b) { return b.it; });
    return onOkSelected(selected);
  });
  document.getElementById("confirmModal").style.display = "flex";
}

function hideConfirm() {
  document.getElementById("confirmModal").style.display = "none";
  clearScheduledPicker();
  setConfirmAction(null);
  setConfirmButtons("确定", true);
}

return {setConfirmAction, acceptConfirm, setConfirmButtons, showAlert, showConfirmDlg, showConfirmSelect, hideConfirm};
}
