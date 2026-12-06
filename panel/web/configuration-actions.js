function createConfigurationActions({openQQConfigModal, saveQQConfig, openDiscordConfigModal, saveDiscordConfig, openYoutubeApiKeyModal, openTranslationConfigModal, openTranslationCredentialsModal, closeTranslationCredentialsModal, saveTranslationConfig, syncTranslationFallback, saveAIControls, saveAndReload}) {
  const buttonActions = new Map([
    ["btnQQConfig", () => { openQQConfigModal(); }],
    ["qqConfigSave", () => { saveQQConfig(); }],
    ["btnDiscordConfig", () => { openDiscordConfigModal(); }],
    ["discordConfigShortcut", () => { openDiscordConfigModal(); }],
    ["discordConfigSave", () => { saveDiscordConfig(); }],
    ["btnYoutubeApiKeyConfig", () => { openYoutubeApiKeyModal(); }],
    ["youtubeApiKeyShortcut", () => { openYoutubeApiKeyModal(); }],
    ["btnTranslationConfig", () => { openTranslationConfigModal(); }],
    ["btnTranslationCredentials", () => openTranslationCredentialsModal()],
    ["translationConfigCancel", () => { closeTranslationCredentialsModal(); }],
    ["translationConfigSave", () => { saveTranslationConfig(); }],
  ]);
  function canHandleConfigurationButton(button) { return buttonActions.has(button.id); }
  function handleConfigurationButton(button) { return buttonActions.get(button.id)?.(); }
  function canHandleConfigurationChange(element) { return element.id === "translationProvider" || element.id === "translationFallback"; }
  async function handleConfigurationChange(element) {
    if (element.id === "translationProvider") syncTranslationFallback("translationProvider", "translationFallback");
    saveAIControls();
    await saveAndReload();
  }
  return {canHandleConfigurationButton, handleConfigurationButton, canHandleConfigurationChange, handleConfigurationChange};
}
