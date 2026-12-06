// 网络代理窗口通过注入的请求和提示接口与主页面交互。
function createNetworkProxy({jget, jpost, postBotLifecycle, refreshStatus, showAlert}) {
const NETWORK_PROXY_FIELDS = {
  discord: "networkProxyDiscord",
  x: "networkProxyX",
  rsshub: "networkProxyRsshub",
  bilibili: "networkProxyBilibili",
  youtube: "networkProxyYoutube",
  steam: "networkProxySteam",
  translation: "networkProxyTranslation",
};
const networkProxyTestRequests = new WeakMap();
let networkProxyModalSession = 0;
function closeNetworkProxyModal() {
  networkProxyModalSession += 1;
  document.getElementById("networkProxyModal").style.display = "none";
}
function setNetworkProxyTestStatus(service, message, state) {
  const fieldId = NETWORK_PROXY_FIELDS[service];
  const status = fieldId && document.getElementById(fieldId + "Status");
  if (!status) return;
  status.textContent = message || "";
  status.classList.toggle("success", state === "success");
  status.classList.toggle("failure", state === "failure");
}
async function openNetworkProxyModal() {
  const session = ++networkProxyModalSession;
  const modal = document.getElementById("networkProxyModal");
  const saveButton = document.getElementById("networkProxySave");
  const detectButton = document.getElementById("networkProxyDetectSystem");
  const detectStatus = document.getElementById("networkProxySystemStatus");
  modal.style.display = "flex";
  saveButton.disabled = true;
  detectButton.disabled = true;
  if (detectStatus) {
    detectStatus.textContent = "";
    detectStatus.classList.remove("success", "failure");
  }
  const testButtons = modal.querySelectorAll("[data-proxy-test]");
  for (const button of testButtons) {
    networkProxyTestRequests.delete(button);
    button.disabled = true;
    setNetworkProxyTestStatus(button.dataset.proxyTest, "", "");
  }
  let result;
  try { result = await jget("/api/network-proxy"); } catch (_error) { result = null; }
  if (session !== networkProxyModalSession) return;
  if (!result || !result.ok || !result.proxies) {
    showAlert(window.wrelayT("读取代理设置失败"), (result && result.msg) || window.wrelayT("无法读取当前代理设置"));
    return;
  }
  for (const [service, id] of Object.entries(NETWORK_PROXY_FIELDS)) {
    const input = document.getElementById(id);
    if (input) input.value = result.proxies[service] || "";
  }
  for (const button of testButtons) button.disabled = false;
  detectButton.disabled = false;
  saveButton.disabled = false;
}
async function testNetworkProxy(service, button) {
  const input = document.getElementById(NETWORK_PROXY_FIELDS[service]);
  const proxy = input ? input.value.trim() : "";
  if (!proxy) {
    setNetworkProxyTestStatus(service, "请先填写代理地址", "failure");
    input?.focus();
    return false;
  }
  const request = {session: networkProxyModalSession};
  networkProxyTestRequests.set(button, request);
  button.disabled = true;
  setNetworkProxyTestStatus(service, "正在检测…", "");
  let result;
  try {
    result = await jpost("/api/network-proxy/test", {service: service, proxy: proxy});
  } catch (_error) { result = null; }
  if (request.session !== networkProxyModalSession || networkProxyTestRequests.get(button) !== request) return false;
  networkProxyTestRequests.delete(button);
  button.disabled = false;
  if (input.value.trim() !== proxy) {
    setNetworkProxyTestStatus(service, "", "");
    return false;
  }
  const success = !!(result && result.ok);
  setNetworkProxyTestStatus(
    service,
    (result && result.msg) || "连接检测失败，请检查代理地址和网络",
    success ? "success" : "failure"
  );
  return success;
}
for (const [service, fieldId] of Object.entries(NETWORK_PROXY_FIELDS)) {
  document.getElementById(fieldId)?.addEventListener("input", function () {
    setNetworkProxyTestStatus(service, "", "");
  });
}
async function detectSystemNetworkProxy(button) {
  const session = networkProxyModalSession;
  const modal = document.getElementById("networkProxyModal");
  const status = document.getElementById("networkProxySystemStatus");
  const saveButton = document.getElementById("networkProxySave");
  if (saveButton.disabled) return;
  button.disabled = true;
  saveButton.disabled = true;
  status.textContent = window.wrelayT("正在读取 Windows 系统代理…");
  status.classList.remove("success", "failure");
  let result;
  try { result = await jget("/api/network-proxy/detect-system"); }
  catch (_error) { result = null; }
  if (session !== networkProxyModalSession) return;
  saveButton.disabled = false;
  if (!result || !result.ok || !result.proxy) {
    status.textContent = (result && result.msg) || window.wrelayT("读取系统代理失败，请检查 Clash Verge 状态。");
    status.classList.add("failure");
    button.disabled = false;
    return;
  }
  const fields = Object.values(NETWORK_PROXY_FIELDS).map(id => document.getElementById(id));
  for (const field of fields) field.value = result.proxy;
  status.textContent = window.wrelayT("已填入全部 ") + fields.length + window.wrelayT(" 项代理，正在检测连接…");
  const checks = await Promise.all(Array.from(modal.querySelectorAll("[data-proxy-test]"), function (testButton) {
    return testNetworkProxy(testButton.dataset.proxyTest, testButton);
  }));
  if (session !== networkProxyModalSession) return;
  const passed = checks.filter(Boolean).length;
  if (fields.some(field => field.value.trim() !== result.proxy)) {
    status.textContent = window.wrelayT("部分代理地址已修改，请检测修改后的地址。");
  } else if (passed === fields.length) {
    status.textContent = window.wrelayT("全部 ") + fields.length + window.wrelayT(" 项连接检测通过。点击「保存并重启机器人」应用设置。");
    status.classList.add("success");
  } else {
    status.textContent = window.wrelayT("已填入全部 ") + fields.length + window.wrelayT(" 项代理，") + passed + window.wrelayT(" 项检测通过。请查看各行结果。");
    status.classList.add("failure");
  }
  button.disabled = false;
}
async function saveNetworkProxy() {
  const modal = document.getElementById("networkProxyModal");
  const saveButton = document.getElementById("networkProxySave");
  const proxies = {};
  for (const [service, id] of Object.entries(NETWORK_PROXY_FIELDS)) {
    const input = document.getElementById(id);
    proxies[service] = input ? input.value.trim() : "";
  }
  saveButton.disabled = true;
  let result;
  try { result = await jpost("/api/network-proxy/save", {proxies: proxies}); }
  catch (_error) { result = null; }
  if (!result || !result.ok) {
    saveButton.disabled = false;
    showAlert(window.wrelayT("保存代理设置失败"), (result && result.msg) || window.wrelayT("保存失败，请稍后重试"));
    return;
  }
  if (!result.changed && modal.dataset.restartPending !== "1") {
    saveButton.disabled = false;
    closeNetworkProxyModal();
    return;
  }
  let restarted;
  try { restarted = await postBotLifecycle("/api/bot/restart"); } catch (_error) { restarted = {ok: false}; }
  saveButton.disabled = false;
  if (!restarted || !restarted.ok) {
    modal.dataset.restartPending = "1";
    showAlert(window.wrelayT("代理设置已保存"), window.wrelayT("机器人重启失败；代理设置将在机器人下次启动时生效，请稍后手动重启。"));
    return;
  }
  delete modal.dataset.restartPending;
  closeNetworkProxyModal();
  await refreshStatus();
}

function canHandleNetworkProxyButton(button) {
  return ["btnNetworkProxy", "networkProxyDetectSystem", "networkProxySave"].includes(button.id) || !!button.dataset.proxyTest;
}
async function handleNetworkProxyButton(button) {
  if (button.id === "btnNetworkProxy") await openNetworkProxyModal();
  else if (button.id === "networkProxyDetectSystem") await detectSystemNetworkProxy(button);
  else if (button.id === "networkProxySave") await saveNetworkProxy();
  else if (button.dataset.proxyTest) await testNetworkProxy(button.dataset.proxyTest, button);
}
return {openNetworkProxyModal, closeNetworkProxyModal, testNetworkProxy, detectSystemNetworkProxy, saveNetworkProxy, canHandleNetworkProxyButton, handleNetworkProxyButton};
}
