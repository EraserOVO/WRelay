function createApplicationControls({jget, showAlert}) {
async function loadAppInfo() {
  const versionEl = document.getElementById("appVersion");
  const modalVersionEl = document.getElementById("applicationModalVersion");
  if (!versionEl && !modalVersionEl) return;
  let versionText;
  try {
    const info = await jget("/api/app/info");
    versionText = info && info.version && info.version !== "未知" ? "v" + info.version : window.wrelayT("版本未知");
  } catch (err) {
    versionText = window.wrelayT("版本信息不可用");
  }
  if (versionEl) versionEl.textContent = versionText;
  if (modalVersionEl) modalVersionEl.textContent = versionText;
}

function initApplicationLogo() {
const applicationLogo = document.querySelector(".application-logo-wrap");
if (applicationLogo) {
  applicationLogo.addEventListener("pointermove", function (event) {
    const bounds = applicationLogo.getBoundingClientRect();
    applicationLogo.style.setProperty("--logo-glow-x", ((event.clientX - bounds.left) / bounds.width * 100) + "%");
    applicationLogo.style.setProperty("--logo-glow-y", ((event.clientY - bounds.top) / bounds.height * 100) + "%");
    applicationLogo.classList.add("is-lit");
  });
  applicationLogo.addEventListener("pointerleave", function () {
    applicationLogo.classList.remove("is-lit");
  });
}
}

function openApplicationModal() {
  document.getElementById("applicationModal").style.display = "flex";
  document.querySelector("#applicationModal .modal-x").focus();
}
function closeApplicationModal() {
  document.getElementById("applicationModal").style.display = "none";
  document.getElementById("btnApplicationMore").focus();
}
async function openInstalledApps() {
  const api = window.pywebview && window.pywebview.api;
  let opened = false;
  try { opened = !!(api && api.open_installed_apps && await api.open_installed_apps()); } catch (err) {}
  if (!opened) showAlert(window.wrelayT("uninstall_wrelay"), window.wrelayT("uninstall_help"));
}
return {loadAppInfo, initApplicationLogo, openApplicationModal, closeApplicationModal, openInstalledApps};
}
