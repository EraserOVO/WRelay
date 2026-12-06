const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const ctx = vm.createContext({}); vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/ai-diagnostics.js"), "utf8"), ctx);
let renders = 0; const api = ctx.createAiDiagnostics({getAiProfileDraft: () => ({apiKeys: {"1": "dummy"}}), localizeUserError: x => x,
  renderAiModelPriorityList: () => { renders++; }, escapeHtml: x => String(x).replace(/</g, "&lt;")});
const profile = {id: "1", model: "model", timeout_seconds: 10}; assert.equal(api.aiProfileTestPayload(profile).api_key, "dummy");
api.recordAiTestResult(profile, {ok: true, model: "model"}); assert.equal(profile.last_tested_model, "model"); assert.equal(renders, 1);
api.recordAiTestResult(profile, {ok: false, msg: "无法连接"}); assert.equal(api.fallbackAiTestDiagnostic(profile, profile.last_test).category, "network");
assert.match(api.renderAiTestDiagnostic(profile, {diagnostic: {category: "http", detail: "<error>"}}), /&lt;error>/);
console.log("PASS - AI diagnostic payload and result rendering");
