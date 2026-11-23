/* 桌面页面通过原生桥调用本机管理逻辑；这里处理窗口偏好和外部链接。 */
function markDesktopHost() {
  if (new URLSearchParams(window.location.search).get("desktop") === "1"
      || (window.pywebview && window.pywebview.api)) {
    document.body.classList.add("desktop-host");
  }
}

function syncWindowTheme() {
  const api = window.pywebview && window.pywebview.api;
  if (api && api.set_window_theme) {
    api.set_window_theme(document.body.classList.contains("theme-light") ? "light" : "dark").catch(function () {});
  }
}
window.addEventListener("pywebviewready", function () {
  markDesktopHost();
  syncWindowTheme();
});
new MutationObserver(syncWindowTheme).observe(document.body, { attributes: true, attributeFilter: ["class"] });
markDesktopHost();

function openExternal(url) {
  if (!/^https?:\/\//i.test(String(url || ""))) return;
  if (window.pywebview && window.pywebview.api) {
    window.pywebview.api.open_external(url);
  } else {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

document.addEventListener("click", function (event) {
  if (event.defaultPrevented) return;
  const link = event.target.closest('a[target="_blank"]');
  if (link && window.pywebview && window.pywebview.api) {
    event.preventDefault();
    openExternal(link.href);
  }
});

// The native close handler reads this persisted preference immediately.
let savedCloseBehavior = "tray";
async function syncDesktopLanguage(language, showError) {
  const api = window.pywebview && window.pywebview.api;
  if (!api || !api.set_ui_language || !["zh-CN", "zh-TW", "en"].includes(language)) return false;
  try {
    const result = await api.set_ui_language(language);
    if (!result || result.ok === false) throw new Error(result && result.msg);
    return true;
  } catch (error) {
    if (showError) showAlert(window.wrelayT("保存失败"), window.wrelayT("无法同步桌面语言偏好"));
    return false;
  }
}

async function loadDesktopPreferences() {
  const select = document.getElementById("closeBehavior");
  const api = window.pywebview && window.pywebview.api;
  if (!select || !api || !api.get_desktop_preferences) return;
  try {
    const preferences = await api.get_desktop_preferences();
    savedCloseBehavior = preferences.close_behavior;
    await syncDesktopLanguage(window.wrelayLanguage(), false);
    select.value = savedCloseBehavior;
    window.refreshWRelaySelectOptions?.(select);
    select.disabled = false;
    select.removeAttribute("title");
  } catch (error) {
    select.title = window.wrelayT("无法读取桌面偏好，请重新打开桌面端");
  }
}
window.addEventListener("pywebviewready", loadDesktopPreferences);
loadDesktopPreferences();
window.addEventListener("wrelay-language-change", event => {
  const detail = event.detail || {};
  void syncDesktopLanguage(detail.language || window.wrelayLanguage(), !!detail.userInitiated);
});
document.getElementById("closeBehavior").addEventListener("change", async function () {
  const api = window.pywebview && window.pywebview.api;
  if (!api || !api.set_close_behavior) return;
  const select = this;
  select.disabled = true;
  try {
    const result = await api.set_close_behavior(select.value);
    if (!result.ok) throw new Error(result.msg || window.wrelayT("无法保存关闭窗口偏好"));
    savedCloseBehavior = result.close_behavior;
    select.value = savedCloseBehavior;
  } catch (error) {
    select.value = savedCloseBehavior;
    showAlert(window.wrelayT("保存失败"), error.message || window.wrelayT("无法保存关闭窗口偏好"));
  } finally {
    select.disabled = false;
  }
});
