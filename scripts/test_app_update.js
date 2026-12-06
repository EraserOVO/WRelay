const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../panel/web/app-update.js"), "utf8");
function fixture(desktop = true) {
  const elements = Object.fromEntries(["updateStatus", "updateLatestStatus", "btnInstallUpdate"].map(id => [id, {hidden: true, disabled: false, textContent: ""}]));
  const listeners = {};
  const calls = [];
  let translatePrefix = "";
  let get = async () => ({ok: true, update_available: false});
  let post = async () => ({ok: true});
  const ctx = vm.createContext({
    document: {getElementById: id => elements[id]},
    window: {wrelayT: (key, values) => translatePrefix + key + (values && values.version ? ":" + values.version : ""),
      addEventListener: (name, callback) => { listeners[name] = callback; }},
    setTimeout: callback => { callback(); },
  });
  vm.runInContext(source, ctx);
  const api = ctx.createAppUpdate({isDesktopHost: desktop,
    jget: url => { calls.push(url); return get(url); },
    jpost: url => { calls.push(url); return post(url); },
  });
  return {api, elements, calls, listeners, setGet: fn => { get = fn; }, setPost: fn => { post = fn; },
    translate: value => { translatePrefix = value; }};
}

async function run() {
  const f = fixture();
  const {api, elements, calls} = f;
  await api.checkForUpdates();
  assert.equal(elements.updateLatestStatus.hidden, false);
  assert.equal(elements.btnInstallUpdate.hidden, true);
  f.setGet(async () => ({ok: true, update_available: true, downloadable: false, latest_version: "2.0"}));
  await api.checkForUpdates();
  assert.equal(elements.updateStatus.textContent, "update_no_package:2.0");
  assert.equal(elements.btnInstallUpdate.hidden, true);
  f.setGet(async () => ({ok: true, update_available: true, downloadable: true, latest_version: "2.0"}));
  await api.checkForUpdates();
  assert.equal(elements.updateStatus.textContent, "update_found:2.0");
  assert.equal(elements.btnInstallUpdate.textContent, "download_update");
  f.translate("translated:");
  f.listeners["wrelay-language-change"]();
  assert.equal(elements.btnInstallUpdate.textContent, "translated:download_update");

  const progress = [{ok: true, stage: "downloading", running: true, percent: 45, version: "2.0"},
    {ok: true, stage: "verifying", running: true, version: "2.0"},
    {ok: true, downloaded: true, running: false, version: "2.0"}];
  f.setGet(async url => url.endsWith("update-progress") ? progress.shift() : {ok: true, update_available: true, downloadable: true, latest_version: "2.0"});
  f.setPost(async () => ({ok: true, version: "2.0"}));
  await api.runUpdateAction();
  assert(calls.includes("/api/app/update-download"));
  assert.equal(elements.btnInstallUpdate.textContent, "translated:install_update");
  assert.equal(elements.updateStatus.textContent, "translated:update_ready:2.0");
  f.setGet(async () => ({ok: true, stage: "failed", downloaded: true, version: "2.0", error: "installer_launch_failed"}));
  await api.runUpdateAction();
  assert(calls.includes("/api/app/update-install"));
  assert.equal(elements.updateStatus.textContent, "translated:update_launch_failed");
  assert.equal(elements.btnInstallUpdate.disabled, false);
  f.setGet(async () => ({ok: true, stage: "done", version: "2.0"}));
  await api.runUpdateAction();
  assert.equal(elements.updateStatus.textContent, "translated:update_installer_started");
  assert.equal(elements.btnInstallUpdate.hidden, true);
  const count = calls.length;
  api.showUpdatePreview();
  await api.checkForUpdates();
  assert.equal(calls.length, count, "installer start suppresses checks and preview");

  const preview = fixture();
  preview.api.showUpdatePreview();
  assert.equal(preview.elements.updateStatus.textContent, "update_found:9.9.9");
  await preview.api.runUpdateAction();
  assert.equal(preview.calls.length, 0, "preview never downloads");
  preview.api.clearUpdatePreview();
  await Promise.resolve();
  await Promise.resolve();
  assert(preview.calls.includes("/api/app/update-check"));

  const resume = fixture();
  resume.setGet(async () => ({ok: true, downloaded: true, version: "3.0"}));
  await resume.api.resumeUpdateProgressIfRunning();
  assert.equal(resume.elements.updateStatus.textContent, "update_ready:3.0");
  assert.equal(resume.elements.btnInstallUpdate.textContent, "install_update");
  const browser = fixture(false);
  browser.api.showUpdatePreview();
  await browser.api.checkForUpdates();
  assert.equal(browser.calls.length, 0);

  const concurrent = fixture();
  let resolveCheck;
  concurrent.setGet(() => new Promise(resolve => { resolveCheck = resolve; }));
  const firstCheck = concurrent.api.checkForUpdates();
  await concurrent.api.checkForUpdates();
  assert.equal(concurrent.calls.length, 1, "concurrent checks do not start another request");
  concurrent.api.showUpdatePreview();
  resolveCheck({ok: true, update_available: false});
  await firstCheck;
  assert.equal(concurrent.elements.updateStatus.textContent, "update_found:9.9.9", "in-flight result does not overwrite the preview");

  const failure = fixture();
  failure.setGet(async () => ({ok: false}));
  await failure.api.checkForUpdates();
  assert.equal(failure.elements.updateStatus.textContent, "update_lookup_retry");
  failure.setGet(async () => ({ok: true, update_available: true, downloadable: true, latest_version: "4.0"}));
  await failure.api.checkForUpdates();
  failure.setPost(async () => ({ok: false, code: "installer_verification_failed"}));
  await failure.api.runUpdateAction();
  assert.equal(failure.elements.updateStatus.textContent, "update_verification_failed");
  assert.equal(failure.elements.btnInstallUpdate.disabled, false);
  console.log("PASS - application update checks, progress, preview and recovery");
}
run().catch(error => { console.error(error); process.exitCode = 1; });
