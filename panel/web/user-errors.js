// 只翻译用户可见的错误提示；运行日志区域 renderStatus() 保留原文，便于排查。
function localizeUserError(message, fallback) {
  const text = String(message || "").trim();
  if (!text) return fallback || "操作失败";
  const statusMatch = text.match(/\bHTTP(?:\s+Error)?\s+(\d{3})\b/i);
  const status = statusMatch ? statusMatch[1] : "";
  const lower = text.toLowerCase();
  if (lower.includes("no_available_workers") || lower.includes("no available workers")) {
    const prefix = text.includes("AI API 返回 HTTP") && status
      ? "AI API 返回 HTTP " + status + "："
      : status ? "接口返回 HTTP " + status + "：" : "";
    return prefix + "服务商暂时不可用，没有可用的服务节点（所有线路均已熔断或不健康），请稍后重试";
  }
  const replacements = [
    [/Error from provider self-deploy:?/gi, "服务商自托管服务错误："],
    [/No available workers \(all circuits open or unhealthy\)/gi, "没有可用的服务节点（所有线路均已熔断或不健康）"],
    [/Service Unavailable/gi, "服务不可用"],
    [/Bad Gateway/gi, "网关错误"],
    [/Gateway Timeout/gi, "网关超时"],
    [/Unauthorized/gi, "未授权"],
    [/Forbidden/gi, "禁止访问"],
    [/Not Found/gi, "未找到资源"],
    [/Bad Request/gi, "请求参数错误"],
    [/model is not supported/gi, "模型不受支持"],
    [/invalid model/gi, "模型无效"],
    [/invalid api key/gi, "API 密钥无效"],
    [/authentication failed/gi, "认证失败"],
    [/connection refused/gi, "连接被拒绝"],
    [/connection reset/gi, "连接被重置"],
    [/read timed out/gi, "读取超时"],
    [/ReadTimeout/gi, "读取超时"],
    [/timed out/gi, "请求超时"],
    [/timeout/gi, "超时"],
    [/connection error/gi, "连接错误"],
    [/ConnectError/gi, "连接错误"],
    [/ConnectionError/gi, "连接错误"],
    [/JSONDecodeError/gi, "响应 JSON 解析失败"],
    [/No such file or directory/gi, "文件或目录不存在"],
    [/Permission denied/gi, "没有权限"],
    [/Request failed/gi, "请求失败"],
    [/HTTP Error/gi, "HTTP 错误"],
  ];
  let translated = text;
  replacements.forEach(function (item) {
    translated = translated.replace(item[0], item[1]);
  });
  const untranslated = translated.replace(/\b(?:AI|API|HTTP|TMT)\b/gi, "");
  if (translated.includes("AI API 返回 HTTP") && /[A-Za-z]/.test(untranslated)) {
    return "AI API 返回 HTTP " + (status || "未知") + "：服务商返回了无法识别的错误，请检查配置或稍后重试";
  }
  if (/[A-Za-z]/.test(untranslated)) {
    const prefixMatch = translated.match(/^(启动失败|启动重启进程失败|执行失败|请求异常|调用失败|保存失败|恢复失败)/);
    if (prefixMatch) return prefixMatch[1] + "，请稍后重试";
  }
  if (!/[\u3400-\u9fff]/.test(translated) && /[A-Za-z]/.test(translated)) {
    return status ? "接口返回 HTTP " + status : (fallback || "请求失败");
  }
  return translated;
}
