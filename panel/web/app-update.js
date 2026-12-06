// 应用更新状态和预览独立管理，请求接口由主页面提供。
function createAppUpdate({isDesktopHost, jget, jpost}) {
let pendingUpdate = null;
let updateActionRunning = false;
let updateCheckRunning = false;
let updateInstallerStarted = false;
let updateDownloadedVersion = "";
let updateProgressPromise = null;
let updateStatusMessage = null;
let updatePreview = false;
let installButtonState = {visible: false, key: "install_update", disabled: false};

function setUpdateStatus(key, values) {
  updateStatusMessage = {key: key, values: values || {}};
  const latestStatus = document.getElementById("updateLatestStatus");
  if (latestStatus) latestStatus.hidden = true;
  const status = document.getElementById("updateStatus");
  if (status) {
    status.textContent = window.wrelayT(key, values || {});
    status.hidden = false;
  }
}

function setLatestUpdateIndicator() {
  updateStatusMessage = null;
  const status = document.getElementById("updateStatus");
  if (status) {
    status.textContent = "";
    status.hidden = true;
  }
  const latestStatus = document.getElementById("updateLatestStatus");
  if (latestStatus) latestStatus.hidden = false;
}

function setInstallButton(visible, key, disabled) {
  const button = document.getElementById("btnInstallUpdate");
  if (!button) return;
  installButtonState = {visible: Boolean(visible), key: key || "install_update", disabled: Boolean(disabled)};
  button.hidden = !installButtonState.visible;
  button.textContent = window.wrelayT(installButtonState.key);
  button.disabled = Boolean(disabled);
}

window.addEventListener("wrelay-language-change", function () {
  if (updateStatusMessage) setUpdateStatus(updateStatusMessage.key, updateStatusMessage.values);
  if (installButtonState.visible) {
    const button = document.getElementById("btnInstallUpdate");
    if (button) button.textContent = window.wrelayT(installButtonState.key);
  }
});

function updateFailureStatus(code, version) {
  if (code === "no_downloadable_package") return setUpdateStatus("update_no_package", {version: version || ""});
  if (code === "installer_verification_failed") return setUpdateStatus("update_verification_failed");
  if (code === "installer_launch_failed") return setUpdateStatus("update_launch_failed");
  if (code === "download_not_ready") return setUpdateStatus("update_not_ready");
  if (code === "release_lookup_failed" || code === "unknown_version") return setUpdateStatus("update_lookup_retry");
  setUpdateStatus("update_retry_later");
}

async function checkForUpdates() {
  const status = document.getElementById("updateStatus");
  if (!status || !isDesktopHost || updatePreview || updateCheckRunning || updateActionRunning || updateInstallerStarted) return;
  updateCheckRunning = true;
  setUpdateStatus("update_checking");
  try {
    const result = await jget("/api/app/update-check");
    if (updatePreview) return;
    if (!result || !result.ok) {
      updateFailureStatus("release_lookup_failed");
      return;
    }
    const latest = String(result.latest_version || "未知");
    if (result.update_available) {
      if (!result.downloadable) {
        pendingUpdate = null;
        setInstallButton(false);
        setUpdateStatus("update_no_package", {version: latest});
      } else {
        pendingUpdate = {latest: latest};
        if (updateDownloadedVersion === latest) {
          setInstallButton(true, "install_update", false);
          setUpdateStatus("update_ready", {version: latest});
        } else {
          setInstallButton(true, "download_update", false);
          setUpdateStatus("update_found", {version: latest});
        }
      }
    } else {
      pendingUpdate = null;
      updateDownloadedVersion = "";
      setInstallButton(false);
      setLatestUpdateIndicator();
    }
  } catch (err) {
    if (!updatePreview) updateFailureStatus("release_lookup_failed");
  } finally {
    updateCheckRunning = false;
  }
}

async function pollUpdateProgress() {
  if (updateProgressPromise) return updateProgressPromise;
  updateProgressPromise = (async function () {
    while (true) {
      let state = null;
      try { state = await jget("/api/app/update-progress"); } catch (err) {}
      if (state && state.ok) {
        const stage = String(state.stage || "");
        const version = String(state.version || (pendingUpdate && pendingUpdate.latest) || "");
        const percent = Number(state.percent);
        if (stage === "done") {
          updateInstallerStarted = true;
          setInstallButton(false);
          setUpdateStatus("update_installer_started");
          return;
        }
        if (stage === "failed") {
          if (state.downloaded) {
            updateDownloadedVersion = version;
            pendingUpdate = {latest: version};
            setInstallButton(true, "install_update", false);
          } else {
            updateDownloadedVersion = "";
            setInstallButton(true, "download_update", false);
          }
          updateFailureStatus(state.error, version);
          return;
        }
        if (state.downloaded) {
          updateDownloadedVersion = version;
          pendingUpdate = {latest: version};
          setInstallButton(true, "install_update", false);
          setUpdateStatus("update_ready", {version: version});
          return;
        }
        if (stage === "downloading") {
          setInstallButton(false);
          setUpdateStatus("update_downloading", {
            version: version,
            percent: Number.isFinite(percent) ? Math.min(100, Math.round(percent)) : 0,
          });
        } else if (stage === "verifying") {
          setInstallButton(false);
          setUpdateStatus("update_verifying");
        } else if (stage === "launching") {
          setInstallButton(false, "install_update", true);
          setUpdateStatus("update_installing");
        } else if (!state.running) {
          return;
        }
      }
      await new Promise(function (resolve) { setTimeout(resolve, 800); });
    }
  })().finally(function () { updateProgressPromise = null; });
  return updateProgressPromise;
}

async function startUpdateDownload(version) {
  if (updateActionRunning) return;
  updateActionRunning = true;
  setInstallButton(true, "download_update", true);
  setUpdateStatus("update_downloading", {version: version, percent: 0});
  try {
    const result = await jpost("/api/app/update-download");
    if (!result || !result.ok) {
      updateFailureStatus(result && result.code, version);
      setInstallButton(true, "download_update", false);
      return;
    }
    if (result.update_available === false) {
      pendingUpdate = null;
      setInstallButton(false);
      setLatestUpdateIndicator();
      return;
    }
    pendingUpdate = {latest: String(result.version || version)};
    if (result.downloaded) {
      await pollUpdateProgress();
      return;
    }
    await pollUpdateProgress();
  } catch (err) {
    updateFailureStatus("download_failed", version);
    setInstallButton(true, "download_update", false);
  } finally {
    updateActionRunning = false;
  }
}

async function startUpdate() {
  if (!pendingUpdate || updateActionRunning) return;
  updateActionRunning = true;
  setInstallButton(true, "install_update", true);
  setUpdateStatus("update_installing");
  try {
    const result = await jpost("/api/app/update-install");
    if (!result || !result.ok) {
      updateFailureStatus(result && result.code, pendingUpdate.latest);
      setInstallButton(true, "install_update", false);
      return;
    }
    await pollUpdateProgress();
  } catch (err) {
    updateFailureStatus("installer_launch_failed", pendingUpdate.latest);
    setInstallButton(true, "install_update", false);
  } finally {
    updateActionRunning = false;
  }
}

async function runUpdateAction() {
  if (updatePreview || !pendingUpdate) return;
  if (updateDownloadedVersion === pendingUpdate.latest) {
    await startUpdate();
  } else {
    await startUpdateDownload(pendingUpdate.latest);
  }
}

async function resumeUpdateProgressIfRunning() {
  try {
    const state = await jget("/api/app/update-progress");
    if (!state || !state.ok) return;
    if (state.version) pendingUpdate = {latest: String(state.version)};
    if (state.running || state.downloaded || state.stage === "done" || state.stage === "failed") {
      await pollUpdateProgress();
    }
  } catch (err) {}
}

function showUpdatePreview() {
  if (isDesktopHost && !updateActionRunning && !updateProgressPromise && !updateInstallerStarted) {
    updatePreview = true;
    setUpdateStatus("update_found", {version: "9.9.9"});
    setInstallButton(true, "download_update", false);
  }
}

function clearUpdatePreview() {
  if (updatePreview) {
    updatePreview = false;
    setInstallButton(false);
    setUpdateStatus("update_checking");
    void checkForUpdates();
  }
}

return {checkForUpdates, runUpdateAction, resumeUpdateProgressIfRunning, showUpdatePreview, clearUpdatePreview};
}
