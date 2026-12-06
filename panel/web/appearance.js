// 主题与动画偏好只保存在当前浏览器。
const THEME_KEY = "wrelay_theme";
const THEME_DARK = "dark";
const THEME_LIGHT = "light";
const STATUS_SHEEN_KEY = "wrelay_status_sheen";
function isStatusSheenEnabled() {
  try { return localStorage.getItem(STATUS_SHEEN_KEY) !== "0"; } catch (e) { return true; }
}
function applyStatusSheenPreference(enabled) {
  document.body.classList.toggle("status-sheen-disabled", !enabled);
}
function createAppearanceActions({renderStatusSheenToggle}) {
  function canHandleButton(button) { return button.id === "btnStatusSheenToggle"; }
  function handleButton(button) {
    const enabled = button.dataset.on !== "1";
    try { localStorage.setItem(STATUS_SHEEN_KEY, enabled ? "1" : "0"); } catch (err) {}
    applyStatusSheenPreference(enabled);
    renderStatusSheenToggle(enabled);
  }
  function canHandleChange(element) { return element.id === "themeMode"; }
  function handleChange(element) { applyTheme(element.value === THEME_LIGHT ? THEME_LIGHT : THEME_DARK); }
  return {canHandleButton, handleButton, canHandleChange, handleChange};
}
applyStatusSheenPreference(isStatusSheenEnabled());
// 面板默认主题：夜间。只影响"没有保存过主题偏好"的首次打开；
// 用户已保存的 dark/light 偏好始终照常恢复，不会被默认值覆盖
const THEME_DEFAULT = THEME_DARK;
function applyTheme(theme) {
  document.documentElement.dataset.startupTheme = theme === THEME_LIGHT ? THEME_LIGHT : THEME_DARK;
  document.body.classList.toggle("theme-light", theme === THEME_LIGHT);
  const themeMode = document.getElementById("themeMode");
  if (themeMode) themeMode.value = theme === THEME_LIGHT ? THEME_LIGHT : THEME_DARK;
  try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
}
(function initTheme() {
  let t = THEME_DEFAULT;
  try { t = localStorage.getItem(THEME_KEY) || THEME_DEFAULT; } catch (e) {}
  if (t !== THEME_LIGHT && t !== THEME_DARK) t = THEME_DEFAULT;
  applyTheme(t);
})();
