const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const services = ["discord", "x", "rsshub", "bilibili", "youtube", "steam", "translation"];
const ids = ["Discord", "X", "Rsshub", "Bilibili", "Youtube", "Steam", "Translation"];
const elements = new Map();
function element(id) {
  if (!elements.has(id)) {
    const classes = new Set();
    elements.set(id, {
      value: "", textContent: "", disabled: false, dataset: {}, style: {}, handlers: {},
      classList: {
        toggle(name, on) { on ? classes.add(name) : classes.delete(name); },
        add(name) { classes.add(name); }, remove(...names) { names.forEach(name => classes.delete(name)); },
        contains(name) { return classes.has(name); },
      },
      addEventListener(type, handler) { this.handlers[type] = handler; },
      focus() { this.focused = true; },
    });
  }
  return elements.get(id);
}
const buttons = services.map(service => ({dataset: {proxyTest: service}, disabled: false}));
element("networkProxyModal").querySelectorAll = () => buttons;
const context = vm.createContext({
  document: {getElementById: element},
  window: {wrelayT: value => value},
});
vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/network-proxy.js"), "utf8"), context);
let getImpl = async () => ({ok: true, proxies: {discord: "http://old:80"}});
let postImpl = async () => ({ok: true, msg: "OK"});
let restartResult = {ok: true};
let restarts = 0, refreshes = 0;
const alerts = [], posts = [];
const proxy = context.createNetworkProxy({
  jget: url => getImpl(url),
  jpost: (url, body) => { posts.push({url, body}); return postImpl(url, body); },
  postBotLifecycle: async url => { assert.equal(url, "/api/bot/restart"); restarts++; return restartResult; },
  refreshStatus: async () => { refreshes++; },
  showAlert: (...args) => alerts.push(args),
});
const input = name => element("networkProxy" + name);
const status = name => element("networkProxy" + name + "Status");
function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return {promise, resolve};
}

async function run() {
  assert.equal(proxy.canHandleNetworkProxyButton({id: "other", dataset: {}}), false);
  assert.equal(proxy.canHandleNetworkProxyButton({id: "", dataset: {proxyTest: "discord"}}), true);
  await proxy.handleNetworkProxyButton({id: "btnNetworkProxy", dataset: {}});
  assert.equal(element("networkProxyModal").style.display, "flex");
  assert.equal(input("Discord").value, "http://old:80");
  assert.equal(element("networkProxySave").disabled, false);
  input("Discord").value = " ";
  assert.equal(await proxy.testNetworkProxy("discord", buttons[0]), false);
  assert.equal(input("Discord").focused, true);
  assert.equal(status("Discord").textContent, "请先填写代理地址");
  input("Discord").handlers.input();
  assert.equal(status("Discord").textContent, "");

  input("Discord").value = "http://proxy:1";
  const pending = deferred();
  postImpl = () => pending.promise;
  const checking = proxy.testNetworkProxy("discord", buttons[0]);
  assert.equal(buttons[0].disabled, true);
  input("Discord").value = "http://new:2";
  pending.resolve({ok: true, msg: "stale"});
  assert.equal(await checking, false);
  assert.equal(status("Discord").textContent, "");
  assert.equal(buttons[0].disabled, false);

  const oldOpen = deferred();
  getImpl = () => oldOpen.promise;
  const opening = proxy.openNetworkProxyModal();
  proxy.closeNetworkProxyModal();
  oldOpen.resolve({ok: true, proxies: {discord: "http://obsolete:3"}});
  await opening;
  assert.equal(input("Discord").value, "http://new:2");
  assert.equal(element("networkProxyModal").style.display, "none");

  getImpl = async url => url.endsWith("detect-system") ? {ok: true, proxy: "http://system:8"} : {ok: true, proxies: {}};
  postImpl = async (url, body) => ({ok: body.service !== "steam", msg: body.service === "steam" ? "offline" : "OK"});
  await proxy.openNetworkProxyModal();
  await proxy.detectSystemNetworkProxy(element("networkProxyDetectSystem"));
  ids.forEach(id => assert.equal(input(id).value, "http://system:8"));
  assert.match(element("networkProxySystemStatus").textContent, /6 项检测通过/);
  assert.equal(status("Steam").classList.contains("failure"), true);
  assert.equal(status("Discord").classList.contains("success"), true);

  postImpl = async () => ({ok: true, changed: false});
  await proxy.saveNetworkProxy();
  assert.equal(restarts, 0);
  assert.equal(element("networkProxyModal").style.display, "none");
  await proxy.openNetworkProxyModal();
  input("Discord").value = "  http://save:9  ";
  postImpl = async () => ({ok: true, changed: true});
  restartResult = {ok: false};
  await proxy.saveNetworkProxy();
  assert.equal(posts.at(-1).body.proxies.discord, "http://save:9");
  assert.equal(element("networkProxyModal").dataset.restartPending, "1");
  assert.equal(alerts.at(-1)[0], "代理设置已保存");
  postImpl = async () => ({ok: true, changed: false});
  restartResult = {ok: true};
  await proxy.saveNetworkProxy();
  assert.equal(restarts, 2);
  assert.equal(refreshes, 1);
  assert.equal(element("networkProxyModal").dataset.restartPending, undefined);
  assert.equal(element("networkProxyModal").style.display, "none");

  getImpl = async () => ({ok: false, msg: "read failed"});
  await proxy.openNetworkProxyModal();
  assert.equal(element("networkProxySave").disabled, true);
  assert.equal(alerts.at(-1)[1], "read failed");
  getImpl = async url => url.endsWith("detect-system") ? {ok: false, msg: "no system proxy"} : {ok: true, proxies: {}};
  await proxy.openNetworkProxyModal();
  await proxy.handleNetworkProxyButton(Object.assign(element("networkProxyDetectSystem"), {id: "networkProxyDetectSystem"}));
  assert.equal(element("networkProxySystemStatus").textContent, "no system proxy");
  assert.equal(element("networkProxySave").disabled, false);
  postImpl = async () => ({ok: false, msg: "save failed"});
  await proxy.saveNetworkProxy();
  assert.equal(alerts.at(-1)[1], "save failed");
  assert.equal(element("networkProxySave").disabled, false);
  assert.equal(restarts, 2);
  console.log("PASS - network proxy modal, stale requests, detection and restart");
}
run().catch(error => { console.error(error); process.exitCode = 1; });
