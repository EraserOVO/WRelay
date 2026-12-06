const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const ids = ['aiProfileEditorSummary','aiProfileName','aiBaseUrl','aiModel','aiApiKeyEnv','aiApiKey','aiProfileDelete','aiApiTestStatus','aiProfileEditorDetails'];
const nodes = Object.fromEntries(ids.map(id => [id, {value: '', textContent: ''}]));
const create = vm.runInNewContext(fs.readFileSync('panel/web/ai-profile-editor.js', 'utf8') + '\ncreateAiProfileEditor', {document: {getElementById: id => nodes[id]}, window: {wrelayT: x => x}, Date});
let draft = null, confirmation, renders = 0, epoch = 1;
const original = {id: 'a', name: 'A', model: 'model', base_url: 'url', api_key_env: 'bad-secret!', last_test: {ok: true}};
const editor = create({getWorkspaceEpoch: () => epoch, getSettings: () => ({ai_profile_priority: ['missing', 'a']}), aiProfilesForDisplay: () => [original], currentAiProfileId: () => 'a', renderAiModelPriorityList: () => renders++, showConfirmDlg: (a,b,cb) => { confirmation = cb; }});
draft = editor.cloneAiProfileDraft(); editor.setAiProfileDraft(draft); assert.strictEqual(draft.apiKeys.a, 'bad-secret!'); assert.strictEqual(draft.profiles[0].api_key_env, 'WRELAY_AI_API_KEY'); assert.strictEqual(original.api_key_env, 'bad-secret!');
editor.renderAiProfileEditor(); assert.strictEqual(nodes.aiModel.value, 'model'); nodes.aiModel.value = 'new'; editor.captureAiProfileEditorFields(editor.activeAiDraftProfile()); assert.strictEqual(draft.profiles[0].last_test, null);
assert.strictEqual(editor.canHandleAiProfileButton({id: 'other'}), false); editor.handleAiProfileButton({id: 'aiProfileAdd'}); assert.strictEqual(draft.profiles.length, 2); assert.strictEqual(draft.priority.length, 2); assert.strictEqual(nodes.aiProfileEditorDetails.open, true); const added = draft.active;
editor.handleAiProfileButton({id: 'aiProfileDelete'}); assert.strictEqual(draft.profiles.length, 2); confirmation(); assert.strictEqual(draft.profiles.length, 1); assert.strictEqual(draft.active, 'a'); assert.strictEqual(added in draft.apiKeys, false); assert(renders >= 3);

editor.addAiProfile(); editor.deleteAiProfile(); epoch++; confirmation(); assert.strictEqual(draft.profiles.length, 2, 'account switch invalidates confirmation');
editor.deleteAiProfile(); draft.active = 'a'; confirmation(); assert.strictEqual(draft.profiles.length, 2, 'changed selection invalidates confirmation');
draft.active = added; editor.deleteAiProfile(); const previous = draft; draft = editor.cloneAiProfileDraft(); editor.setAiProfileDraft(draft); confirmation(); assert.strictEqual(previous.profiles.length, 2, 'replaced draft invalidates confirmation'); assert.strictEqual(draft.profiles.length, 1);
