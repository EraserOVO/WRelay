function createTranslationControls({getSettings, pillSwitchMarkup, saveAndReload}) {
function renderAIControls() {
  const settings = getSettings();
  if (!settings) return;
  const translation = settings.translation || {};
  document.getElementById("translationProvider").value = translation.provider || "tencent_tmt";
  document.getElementById("translationFallback").value = translation.fallback_provider || "";
  syncTranslationFallback("translationProvider", "translationFallback");
  const allEnabled = function (items, defaultEnabled) {
    const list = items || [];
    return list.length ? list.every(function (item) {
      return item.translation_enabled === true;
    }) : defaultEnabled;
  };
  renderTranslationToggleFor("btnTranslationDiscord", allEnabled(settings.discord_channels, true), "Discord → QQ 翻译", !(settings.discord_channels || []).length);
  renderTranslationToggleFor("btnTranslationX", allEnabled(settings.x_rss_sources, true), "X → QQ 翻译", !(settings.x_rss_sources || []).length);
  renderTranslationToggleFor("btnTranslationBilibili", allEnabled(settings.bilibili_sources, false), "Bilibili → QQ 翻译", !(settings.bilibili_sources || []).length);
  renderTranslationToggleFor("btnTranslationYoutube", allEnabled(settings.youtube_sources, true), "YouTube → QQ 翻译", !(settings.youtube_sources || []).length);
  renderTranslationToggleFor("btnTranslationSteam", allEnabled(settings.steam_sources, true), "Steam → QQ 翻译", !(settings.steam_sources || []).length);
  renderTranslationToggleFor("btnTranslationManual", translation.enabled === true, "QQ → QQ 手动转发翻译");
}

function aiProfilesForDisplay() {
  const settings = getSettings();
  if (settings && Array.isArray(settings.ai_profiles) && settings.ai_profiles.length) {
    return settings.ai_profiles;
  }
  const ai = (settings && settings.ai) || {};
  return [{
    id: "default",
    name: "默认 AI",
    base_url: ai.base_url || "",
    model: ai.model || "",
    api_key_env: ai.api_key_env || "WRELAY_AI_API_KEY",
    timeout_seconds: Number(ai.timeout_seconds) > 0 ? ai.timeout_seconds : 25,
    max_output_tokens: Number(ai.max_output_tokens) > 0 ? ai.max_output_tokens : 800,
  }];
}

function currentAiProfileId() {
  const settings = getSettings();
  const profiles = aiProfilesForDisplay();
  const active = settings && String(settings.ai_active_profile || "");
  return profiles.some(function (profile) { return String(profile.id) === active; })
    ? active
    : String(profiles[0].id);
}

function syncLegacyAiConfig(profile) {
  const settings = getSettings();
  settings.ai = Object.assign({}, settings.ai || {});
  ["base_url", "model", "api_key_env", "timeout_seconds", "max_output_tokens"].forEach(function (key) {
    if (profile[key] !== undefined) settings.ai[key] = profile[key];
  });
}

function renderTranslationToggleFor(buttonId, on, label, noSources) {
  const btn = document.getElementById(buttonId);
  if (!btn) return;
  btn.disabled = !!noSources;
  const localizedLabel = window.wrelayT(label);
  const stateLabel = localizedLabel + "：" + (on ? window.wrelayT("已开启") : window.wrelayT("已关闭"));
  btn.title = stateLabel;
  btn.setAttribute("aria-label", stateLabel);
  btn.dataset.on = on ? "1" : "0";
  btn.setAttribute("aria-checked", on ? "true" : "false");
  btn.innerHTML = pillSwitchMarkup(localizedLabel, on);
}

function saveAIControls() {
  const settings = getSettings();
  settings.translation = settings.translation || {};
  settings.translation.provider = document.getElementById("translationProvider").value;
  settings.translation.fallback_provider = document.getElementById("translationFallback").value;
  syncLegacyXTranslationConfig();
}

function syncLegacyXTranslationConfig() {
  const settings = getSettings();
  settings.x_translation = Object.assign({}, settings.x_translation || {});
  ["provider", "fallback_provider", "target_language", "append_original", "only_non_chinese"].forEach(function (key) {
    if (settings.translation[key] !== undefined) settings.x_translation[key] = settings.translation[key];
  });
}

// 次选方式不允许与首选方式重复；如果切换首选后原次选被排除，
// 自动回退到“仅原文”（或第一个仍可用的选项）。
function syncTranslationFallback(primaryId, fallbackId) {
  const primary = document.getElementById(primaryId);
  const fallback = document.getElementById(fallbackId);
  if (!primary || !fallback) return;
  if (!fallback._allOptions) {
    fallback._allOptions = Array.from(fallback.options).map(function (option) {
      return option.cloneNode(true);
    });
  }
  const current = fallback.value;
  fallback.innerHTML = "";
  fallback._allOptions.forEach(function (option) {
    if (option.value !== primary.value) fallback.appendChild(option.cloneNode(true));
  });
  const available = Array.from(fallback.options);
  if (available.some(function (option) { return option.value === current; })) {
    fallback.value = current;
  } else if (available.some(function (option) { return option.value === ""; })) {
    fallback.value = "";
  } else if (available.length) {
    fallback.value = available[0].value;
  }
}


const translationToggleFields = {
  btnTranslationDiscord: "discord_channels",
  btnTranslationX: "x_rss_sources",
  btnTranslationBilibili: "bilibili_sources",
  btnTranslationYoutube: "youtube_sources",
  btnTranslationSteam: "steam_sources",
};
function isTranslationToggle(id) { return id === "btnTranslationManual" || Object.hasOwn(translationToggleFields, id); }
async function toggleTranslation(button) {
  const settings = getSettings();
  const enabled = button.dataset.on !== "1";
  if (button.id === "btnTranslationManual") {
    settings.translation = settings.translation || {};
    settings.translation.enabled = enabled;
  } else if (Object.hasOwn(translationToggleFields, button.id)) {
    (settings[translationToggleFields[button.id]] || []).forEach(function (source) { source.translation_enabled = enabled; });
  } else return;
  await saveAndReload();
}

return {renderAIControls, aiProfilesForDisplay, currentAiProfileId, syncLegacyAiConfig, saveAIControls, syncTranslationFallback, isTranslationToggle, toggleTranslation};
}
