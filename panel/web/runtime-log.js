function createRuntimeLog({copyTextToClipboard, showConfirmDlg, showAlert, jpost, refreshStatus}) {
  let logFollow = true;
  let logAutoScroll = true;
  function renderToggle() {
    const button = document.getElementById("btnLogAutoScroll");
    if (!button) return;
    button.dataset.on = logAutoScroll ? "1" : "0";
    button.setAttribute("aria-pressed", logAutoScroll ? "true" : "false");
    button.setAttribute("aria-checked", logAutoScroll ? "true" : "false");
    const label = button.querySelector(".pill-switch-label");
    const text = window.wrelayT("自动滚动：") + (logAutoScroll ? window.wrelayT("开") : window.wrelayT("关"));
    if (label) label.textContent = text; else button.textContent = text;
    button.title = text;
    button.setAttribute("aria-label", text);
  }
  function shouldFollowLog() { return logAutoScroll && logFollow; }
  function scrollToBottom() { const log = document.getElementById("log"); log.scrollTop = log.scrollHeight; }
  function open() {
    document.getElementById("runtimeLogModal").style.display = "flex";
    if (shouldFollowLog()) scrollToBottom();
  }
  function toggleAutoScroll() {
    logAutoScroll = !logAutoScroll;
    if (logAutoScroll) { logFollow = true; scrollToBottom(); }
    renderToggle();
  }
  async function copy(btn) {
    const originalText = btn.textContent;
    try { await copyTextToClipboard(document.getElementById("log").textContent); btn.textContent = window.wrelayT("已复制"); }
    catch (err) { btn.textContent = window.wrelayT("复制失败"); }
    setTimeout(function () { btn.textContent = originalText; }, 1100);
  }
  function clear() {
    showConfirmDlg(window.wrelayT("清空运行日志"), window.wrelayT("确定清空运行日志？清空后无法恢复。"), async function () {
      const r = await jpost("/api/bot/log/clear");
      if (!r.ok) showAlert("清空失败", r.msg || "清空失败");
      await refreshStatus();
    }, "清空");
  }
  renderToggle();
  document.getElementById("log").addEventListener("scroll", function () {
    const el = document.getElementById("log");
    logFollow = el.scrollTop + el.clientHeight >= el.scrollHeight - 30;
  });
  function canHandleButton(button) {
    return ["btnOpenRuntimeLog", "btnLogAutoScroll", "btnCopyLog", "btnClearLog"].includes(button.id);
  }
  async function handleButton(button) {
    if (button.id === "btnOpenRuntimeLog") open();
    else if (button.id === "btnLogAutoScroll") toggleAutoScroll();
    else if (button.id === "btnCopyLog") await copy(button);
    else if (button.id === "btnClearLog") clear();
  }
  return {shouldFollowLog, open, toggleAutoScroll, copy, clear, canHandleButton, handleButton};
}
