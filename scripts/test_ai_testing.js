const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const elements = Object.fromEntries(['aiApiTest','aiApiTestAll','aiApiTestStatus'].map(id => [id, {}]));
const create = vm.runInNewContext(fs.readFileSync('panel/web/ai-testing.js', 'utf8') + '\ncreateAiTesting', {document: {getElementById: id => elements[id]}, window: {wrelayT: x => x}, Date});
(async () => {
  const profile = {id: 'one', model: 'm', base_url: 'url', api_key_env: 'KEY'};
  let settings = {ai_profiles: [{...profile}]};
  let draft = {profiles: [profile], priority: ['one'], apiKeys: {}};
  const calls = [];
  let offline = false, renders = 0;
  const service = create({getSettings: () => settings, setSettings: value => { settings = value; }, getAiProfileDraft: () => draft, getWorkspaceEpoch: () => 1,
    jpost: async (url, body) => { calls.push([url, body]); if (offline && url.endsWith('ai-test')) throw Error('offline'); return {ok: true, model: 'm'}; },
    aiProfileTestPayload: p => ({model: p.model}), recordAiTestResult: (p, result) => { p.last_test = {ok: result.ok, model: p.model}; return result.ok ? '成功' : '失败'; },
    activeAiDraftProfile: () => profile, captureAiProfileEditorFields() {}, renderAiModelPriorityList: () => renders++});
  let result = await service.testAiProfile(profile); assert.strictEqual(result.persisted, true); assert.strictEqual(settings.ai_profiles[0].last_test.ok, true); assert.strictEqual(calls.length, 2);
  draft.apiKeys.one = 'temporary'; result = await service.testAiProfile(profile); assert.strictEqual(result.persisted, false); assert.strictEqual(calls.length, 3);
  draft.apiKeys.one = ''; profile.model = 'changed'; result = await service.testAiProfile(profile); assert.strictEqual(result.persisted, false);
  profile.model = 'm'; offline = true; result = await service.testAiProfile(profile); assert.strictEqual(result.result.ok, false); assert.strictEqual(settings.ai_profiles[0].last_test.ok, false);
  offline = false; assert.strictEqual(service.canHandleAiTestButton({id: 'other'}), false); assert.strictEqual(service.canHandleAiTestButton({id: 'aiApiTest'}), true); await service.handleAiTestButton({id: 'aiApiTest'}); assert.strictEqual(elements.aiApiTest.disabled, false); assert.strictEqual(elements.aiApiTestAll.disabled, false); assert.strictEqual(elements.aiApiTestStatus.textContent, '成功');
  await service.handleAiTestButton({id: 'aiApiTestAll'}); assert.strictEqual(draft.last_batch_test.success, 1); assert.strictEqual(draft.last_batch_test.total, 1); assert.strictEqual(renders, 1);
})().catch(error => { console.error(error); process.exitCode = 1; });
