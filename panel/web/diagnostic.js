function createDiagnostic({statusRequestGuard, jget, getLatestStatus, setLatestStatus, renderStatus, getWorkspace, showAlert}) {
function renderDiagnostic(st) {
  const body = document.getElementById("diagnosticBody");
  if (!body) return;
  const health = (st && st.health) || {};
  const retry = health.retry || {};
  const rows = [
    ["机器人进程", st && st.running ? "运行中" : "未运行", !!(st && st.running)],
    ["Discord 连接", health.discord ? "已连接" : "未连接", !!health.discord],
    ["QQ 连接", health.qq ? "已连接" : "未连接", !!health.qq],
    ["待重试投递", Number(retry.pending_entries || 0) ? String(retry.pending_entries) + " 条" : "无", !Number(retry.pending_entries || 0)],
  ];
  body.innerHTML = "";
  rows.forEach(function (row) {
    const item = document.createElement("div");
    item.className = "diagnostic-row";
    const label = document.createElement("span");
    label.textContent = window.wrelayT(row[0]);
    const value = document.createElement("span");
    value.className = "diagnostic-result " + (row[1] === "无" ? "neutral" : row[2] ? "ok" : "warn");
    value.textContent = row[0] === "待重试投递" && row[1] !== "无"
      ? String(retry.pending_entries) + " " + window.wrelayT("条") : window.wrelayT(row[1]);
    item.append(label, value);
    body.appendChild(item);
  });
}

function workspaceIsCurrent(snapshot) {
  const current = getWorkspace();
  return snapshot.owner === current.owner && snapshot.epoch === current.epoch &&
    (!current.profile || current.profile === current.owner);
}

async function refreshDiagnostic() {
  const workspace = getWorkspace();
  const request = statusRequestGuard.begin();
  try {
    const st = await jget("/api/status");
    if (!workspaceIsCurrent(workspace) || !statusRequestGuard.accept(request)) return;
    setLatestStatus(st);
    renderStatus(st);
    renderDiagnostic(st);
  } catch (err) {
    if (!workspaceIsCurrent(workspace) || !statusRequestGuard.accept(request)) return;
    throw err;
  }
}

async function openDiagnostic() {
  const modal = document.getElementById("diagnosticModal");
  if (!modal) return;
  modal.style.display = "flex";
  const latestStatus = getLatestStatus();
  if (latestStatus) renderDiagnostic(latestStatus);
  try {
    await refreshDiagnostic();
  } catch (err) {
    const body = document.getElementById("diagnosticBody");
    if (body) body.textContent = window.wrelayT("暂时无法读取诊断状态，请稍后刷新。");
  }
}

function closeDiagnosticModal() {
  const modal = document.getElementById("diagnosticModal");
  if (modal) modal.style.display = "none";
}

function canHandleDiagnosticButton(button) {
  return button.id === "btnOpenDiagnostic" || button.id === "btnDiagnosticRefresh";
}

async function handleDiagnosticButton(button) {
  button.disabled = true;
  try {
    if (button.id === "btnOpenDiagnostic") await openDiagnostic();
    else {
      try { await refreshDiagnostic(); }
      catch (err) { showAlert(window.wrelayT("诊断失败"), window.wrelayT("暂时无法读取诊断状态，请稍后重试。")); }
    }
  } finally { button.disabled = false; }
}

return {renderDiagnostic, refreshDiagnostic, openDiagnostic, closeDiagnosticModal, canHandleDiagnosticButton, handleDiagnosticButton};
}
