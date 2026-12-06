const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const names = ['translationConfigModal','translationCredentialsModal','btnTranslationCredentials','tencentSecretId','tencentSecretKey','tencentConfigStatus','translationConfigSave','translationConfigCancel'];
const elements = Object.fromEntries(names.map(name => [name, {style: {}, value: '', focus() { this.focused = true; }}]));
const create = vm.runInNewContext(fs.readFileSync('panel/web/translation-config.js', 'utf8') + '\ncreateTranslationConfig', {document: {getElementById: id => elements[id]}, window: {wrelayT: x => x}, requestAnimationFrame: fn => fn(), Map});
(async () => {
  const profile = {id: 'a', name: 'A', api_key_env: 'KEY'};
  let draft = {profiles: [profile], priority: ['a'], apiKeys: {a: 'secret'}};
  const settings = {}; let calls = [], alerts = [], saved = true, restarted = true, refreshed = 0, throwSave = false;
  const service = create({getSettings: () => settings, getAiProfileDraft: () => draft, getWorkspaceEpoch: () => 1, setAiProfileDraft: x => { draft = x; }, renderAIControls() {}, cloneAiProfileDraft: () => draft, renderAiProfileEditor() {}, activeAiDraftProfile: () => profile, captureAiProfileEditorFields() {}, captureAiApiKeyDraft() {}, localizeUserError: (x, fallback) => x || fallback, showAlert: (title, message) => alerts.push([title,message]), jget: async () => ({ok: true, configured: {WRELAY_TENCENT_SECRET_ID: true, WRELAY_TENCENT_SECRET_KEY: true}}), jpost: async (url, body) => { calls.push(url); return {ok: true}; }, syncLegacyAiConfig() {}, saveAndReload: async () => { if (throwSave) throw new Error("offline"); return saved; }, postBotLifecycle: async () => ({ok: restarted}), refreshStatus: async () => refreshed++});
  await service.openTranslationCredentialsModal(); assert(elements.tencentConfigStatus.textContent.includes('已配置'));
  draft.profiles.push({id: 'b', name: 'B', api_key_env: 'KEY'}); draft.apiKeys.b = 'different'; await service.saveTranslationConfig(); assert.strictEqual(calls.length, 0); assert.strictEqual(alerts.length, 1);
  draft.profiles.pop(); delete draft.apiKeys.b; saved = false; await service.saveTranslationConfig(); assert.deepStrictEqual(calls, ['/api/translation/env','/api/translation/ai-env']); assert.strictEqual(elements.translationConfigSave.disabled, false); assert.strictEqual(refreshed, 0);
  saved = true; throwSave = true; await service.saveTranslationConfig(); assert.strictEqual(elements.translationConfigSave.disabled, false); assert.strictEqual(alerts.length, 2); throwSave = false; restarted = false; await service.saveTranslationConfig(); assert.strictEqual(alerts.length, 3); assert.strictEqual(settings.ai_active_profile, 'a'); assert.strictEqual(draft !== null, true);
  restarted = true; await service.saveTranslationConfig(); assert.strictEqual(draft, null); assert.strictEqual(refreshed, 1); assert.strictEqual(elements.translationConfigModal.style.display, 'flex');
})().catch(error => { console.error(error); process.exitCode = 1; });
