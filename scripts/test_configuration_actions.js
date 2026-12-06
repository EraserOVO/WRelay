const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const context = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../panel/web/configuration-actions.js'), 'utf8'), context);
const calls = [];
const names = ['openQQConfigModal', 'saveQQConfig', 'openDiscordConfigModal', 'saveDiscordConfig', 'openYoutubeApiKeyModal', 'openTranslationConfigModal', 'openTranslationCredentialsModal', 'closeTranslationCredentialsModal', 'saveTranslationConfig', 'syncTranslationFallback', 'saveAIControls', 'saveAndReload'];
const deps = Object.fromEntries(names.map(name => [name, (...args) => { calls.push([name, ...args]); }]));
let resolveOpen;
deps.openTranslationCredentialsModal = () => { calls.push(['openTranslationCredentialsModal']); return new Promise(resolve => { resolveOpen = resolve; }); };
const actions = context.createConfigurationActions(deps);
(async () => {
  for (const [id, expected] of [
    ['btnQQConfig', 'openQQConfigModal'], ['qqConfigSave', 'saveQQConfig'],
    ['btnDiscordConfig', 'openDiscordConfigModal'], ['discordConfigShortcut', 'openDiscordConfigModal'],
    ['discordConfigSave', 'saveDiscordConfig'], ['btnYoutubeApiKeyConfig', 'openYoutubeApiKeyModal'],
    ['youtubeApiKeyShortcut', 'openYoutubeApiKeyModal'], ['btnTranslationConfig', 'openTranslationConfigModal'],
    ['translationConfigCancel', 'closeTranslationCredentialsModal'], ['translationConfigSave', 'saveTranslationConfig'],
  ]) {
    assert.equal(actions.canHandleConfigurationButton({id}), true);
    await actions.handleConfigurationButton({id});
    assert.deepEqual(calls.splice(0), [[expected]]);
  }
  assert.equal(actions.canHandleConfigurationButton({id: 'unknown'}), false);
  const pending = actions.handleConfigurationButton({id: 'btnTranslationCredentials'});
  assert.deepEqual(calls.splice(0), [['openTranslationCredentialsModal']]);
  resolveOpen(); await pending;
  assert.equal(actions.canHandleConfigurationChange({id: 'translationProvider'}), true);
  assert.equal(actions.canHandleConfigurationChange({id: 'translationFallback'}), true);
  assert.equal(actions.canHandleConfigurationChange({id: 'themeMode'}), false);
  await actions.handleConfigurationChange({id: 'translationProvider'});
  assert.deepEqual(calls.splice(0), [['syncTranslationFallback', 'translationProvider', 'translationFallback'], ['saveAIControls'], ['saveAndReload']]);
  await actions.handleConfigurationChange({id: 'translationFallback'});
  assert.deepEqual(calls.splice(0), [['saveAIControls'], ['saveAndReload']]);
  console.log('PASS - configuration button routing and translation change coordination');
})().catch(error => { console.error(error); process.exitCode = 1; });
