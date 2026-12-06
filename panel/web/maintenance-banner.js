// 维护提醒的位置和拖动状态独立于维护数据及显示时机。
function createMaintenanceBanner() {
const MAINTENANCE_BANNER_POSITION_KEY = "wrelay.maintenance-banner-position.v1";
let maintenanceBannerPositionRestored = false;
function setMaintenanceBannerPosition(left, top, persist) {
  const banner = document.getElementById("maintenanceBanner");
  if (!banner || getComputedStyle(banner).display === "none") return;
  let rect = banner.getBoundingClientRect();
  const margin = 8;
  const rootRect = document.documentElement.getBoundingClientRect();
  const viewportRight = Math.min(window.innerWidth, rootRect.right);
  const sidebar = document.querySelector(".desktop-sidebar");
  const sidebarRight = sidebar && getComputedStyle(sidebar).display !== "none"
    ? sidebar.getBoundingClientRect().right : 0;
  const minLeft = Math.max(margin, sidebarRight + margin);
  const viewportHeight = document.documentElement.clientHeight || window.innerHeight;
  const maxWidth = Math.max(0, viewportRight - minLeft - margin);
  if (rect.width > maxWidth) {
    banner.style.width = maxWidth + "px";
    rect = banner.getBoundingClientRect();
  }
  const maxLeft = Math.max(minLeft, viewportRight - rect.width - margin);
  const maxTop = Math.max(margin, viewportHeight - rect.height - margin);
  const position = {
    left: Math.min(maxLeft, Math.max(minLeft, Number(left) || minLeft)),
    top: Math.min(maxTop, Math.max(margin, Number(top) || margin)),
  };
  banner.style.left = position.left + "px";
  banner.style.top = position.top + "px";
  banner.style.right = "auto";
  banner.style.bottom = "auto";
  if (persist) {
    try { localStorage.setItem(MAINTENANCE_BANNER_POSITION_KEY, JSON.stringify(position)); } catch (error) { /* Storage may be disabled. */ }
  }
}

function restoreMaintenanceBannerPosition() {
  if (maintenanceBannerPositionRestored) return;
  const banner = document.getElementById("maintenanceBanner");
  if (!banner || getComputedStyle(banner).display === "none") return;
  maintenanceBannerPositionRestored = true;
  let position = null;
  try {
    const saved = JSON.parse(localStorage.getItem(MAINTENANCE_BANNER_POSITION_KEY) || "null");
    if (saved && Number.isFinite(Number(saved.left)) && Number.isFinite(Number(saved.top))) {
      position = {left: Number(saved.left), top: Number(saved.top)};
    }
  } catch (error) { /* Ignore an unavailable or invalid saved position. */ }
  requestAnimationFrame(function () {
    const rect = banner.getBoundingClientRect();
    const target = position || {left: rect.left, top: rect.top};
    setMaintenanceBannerPosition(target.left, target.top, false);
  });
}

function initMaintenanceBannerDrag() {
  const banner = document.getElementById("maintenanceBanner");
  const handle = banner && banner.querySelector("h2");
  if (!banner || !handle) return;
  let drag = null;
  function moveDrag(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    setMaintenanceBannerPosition(
      drag.startLeft + event.clientX - drag.startX,
      drag.startTop + event.clientY - drag.startY,
      false
    );
  }
  function finishDrag(event) {
    if (!drag || (event && Number.isFinite(event.pointerId) && event.pointerId !== drag.pointerId)) return;
    drag = null;
    banner.classList.remove("is-dragging");
    const rect = banner.getBoundingClientRect();
    setMaintenanceBannerPosition(rect.left, rect.top, true);
  }
  handle.addEventListener("pointerdown", function (event) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    let rect = banner.getBoundingClientRect();
    setMaintenanceBannerPosition(rect.left, rect.top, false);
    rect = banner.getBoundingClientRect();
    banner.style.left = rect.left + "px";
    banner.style.top = rect.top + "px";
    banner.style.right = "auto";
    banner.style.bottom = "auto";
    drag = {pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, startLeft: rect.left, startTop: rect.top};
    banner.classList.add("is-dragging");
    try { handle.setPointerCapture(event.pointerId); } catch (error) { /* Pointer capture is not available in every host. */ }
    event.preventDefault();
  });
  window.addEventListener("pointermove", moveDrag, true);
  window.addEventListener("pointerup", finishDrag, true);
  window.addEventListener("pointercancel", finishDrag, true);
  window.addEventListener("blur", function () { finishDrag(null); });
  window.addEventListener("resize", function () {
    if (drag || !banner.style.left || getComputedStyle(banner).display === "none") return;
    const rect = banner.getBoundingClientRect();
    setMaintenanceBannerPosition(rect.left, rect.top, true);
  });
  if (window.ResizeObserver) {
    new ResizeObserver(function () {
      if (drag || !banner.style.left || getComputedStyle(banner).display === "none") return;
      const rect = banner.getBoundingClientRect();
      setMaintenanceBannerPosition(rect.left, rect.top, false);
    }).observe(banner);
  }
}

initMaintenanceBannerDrag();
return {restoreMaintenanceBannerPosition};
}

function createMaintenanceStatus({jget, restoreMaintenanceBannerPosition}) {
  let maintenanceEnabled = true, maintenanceDismissedUntil = 0, maintenancePreview = false;
  const MAINTENANCE_DISMISS_MS = 10 * 60 * 1000;
async function refreshMaintenance() {
  try {
    const st = await jget("/api/maintenance/status");
    if (!st.ok) return;
    maintenanceEnabled = st.enabled;
    const alerts = Array.isArray(st.alerts) ? st.alerts : [];
    const last = st.last_backup_ts ? new Date(st.last_backup_ts * 1000).toLocaleString() : "尚未成功备份";
    const maintenanceStatus = document.getElementById("maintenanceStatus");
    if (maintenanceStatus) maintenanceStatus.textContent = alerts.length ? window.wrelayT("有 ") + alerts.length + window.wrelayT(" 项维护提醒，请查看") : (st.enabled ? window.wrelayT("自动备份已开启 · 最近备份 ") + last : window.wrelayT("自动备份已关闭"));
    const toggle = document.getElementById("btnAutoBackupToggle");
    toggle.querySelector(".pill-switch-label").textContent = st.enabled ? window.wrelayT("已开启") : window.wrelayT("已关闭");
    toggle.dataset.on = st.enabled ? "1" : "0";
    toggle.setAttribute("aria-pressed", String(st.enabled));
    toggle.setAttribute("aria-checked", String(st.enabled));
    const detail = document.getElementById("maintenanceDetail");
    detail.textContent = alerts.length ? alerts.map(function (a) { return a.message; }).join("\n") : window.wrelayT("维护检查正常。最近备份：") + last;
    detail.classList.toggle("has-alert", alerts.length > 0);
    const banner = document.getElementById("maintenanceBanner");
    if (!alerts.length) maintenanceDismissedUntil = 0;
    if (!maintenancePreview) {
      banner.style.display = alerts.length && Date.now() >= maintenanceDismissedUntil ? "" : "none";
      document.getElementById("maintenanceBannerText").textContent = alerts.length ? alerts[0].message : "";
    }
    restoreMaintenanceBannerPosition();
  } catch (error) { /* Retry on the next refresh. */ }
}

  function showPreview() {
    maintenancePreview = true;
    const banner = document.getElementById("maintenanceBanner");
    document.getElementById("maintenanceBannerText").textContent = window.wrelayT("测试提醒：拖动标题栏，检查位置和窗口边缘。");
    banner.style.display = "";
    restoreMaintenanceBannerPosition();
  }
  function clearPreview() {
    if (!maintenancePreview) return;
    maintenancePreview = false;
    const banner = document.getElementById("maintenanceBanner");
    if (banner) banner.style.display = "none";
    refreshMaintenance();
  }
  function install() {
    document.getElementById("btnMaintenanceDismiss").addEventListener("click", function () {
      if (maintenancePreview) { clearPreview(); return; }
      maintenanceDismissedUntil = Date.now() + MAINTENANCE_DISMISS_MS;
      document.getElementById("maintenanceBanner").style.display = "none";
    });
  }
  return {getEnabled: () => maintenanceEnabled, refreshMaintenance, showPreview, clearPreview, install};
}
