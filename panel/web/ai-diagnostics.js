function createAiDiagnostics({getAiProfileDraft, localizeUserError, renderAiModelPriorityList, escapeHtml}) {
function aiProfileTestPayload(profile) {
  return {
    base_url: profile.base_url || "",
    model: profile.model || "",
    api_key_env: profile.api_key_env || "",
    api_key: (getAiProfileDraft().apiKeys || {})[String(profile.id)] || "",
    timeout_seconds: profile.timeout_seconds,
  };
}

function recordAiTestResult(profile, result, fallbackMessage) {
  const model = String((result && result.model) || profile.model || "").trim();
  const ok = !!(result && result.ok);
  const message = ok
    ? String(result.msg || ("AI API 检测成功（" + model + "）"))
    : localizeUserError((result && result.msg) || fallbackMessage, "检测失败");
  profile.last_test = {
    ok: ok,
    model: model,
    message: message,
    at: Date.now(),
    diagnostic: result && result.diagnostic ? Object.assign({}, result.diagnostic) : null,
  };
  if (ok) profile.last_tested_model = model;
  renderAiModelPriorityList();
  return message;
}

function fallbackAiTestDiagnostic(profile, test) {
  const message = String((test && test.message) || "");
  if (message.includes("无法连接")) {
    return {
      category: "network",
      detail: "无法连接 AI API",
    };
  }
  if (message.includes("未返回检测结果")) {
    return {
      category: "empty_content",
      detail: "AI API 返回内容为空",
    };
  }
  return {
    category: test && test.ok ? "success" : "unknown",
    detail: test && test.ok ? "检测成功" : "检测失败",
  };
}

function aiTestDiagnosticLabel(category) {
  return {
    success: "请求成功",
    config: "配置错误",
    network: "网络连接",
    http: "HTTP 错误",
    invalid_json: "响应 JSON",
    response_format: "响应格式",
    empty_content: "响应内容",
    unknown: "未分类错误",
  }[String(category || "unknown")] || "检测诊断";
}

function renderAiTestDiagnostic(profile, test) {
  const diagnostic = test && test.diagnostic && typeof test.diagnostic === "object"
    ? test.diagnostic
    : fallbackAiTestDiagnostic(profile, test);
  const detail = String(diagnostic.detail || "").trim();
  const parts = ["类型：" + aiTestDiagnosticLabel(diagnostic.category)];
  if (detail) parts.push("原因：" + detail);
  return parts.map(function (part) { return escapeHtml(part); }).join(" · ");
}

return {aiProfileTestPayload, recordAiTestResult, fallbackAiTestDiagnostic, aiTestDiagnosticLabel, renderAiTestDiagnostic};
}
