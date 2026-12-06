function createYoutubeCredentials({jget, jpost, postBotLifecycle, collectCredentialRows, renderCredentialRows, markYoutubeApiUnhealthy, renderPageCredentialShortcut}) {
let youtubeKeyDraft = [], youtubeKeyRevision = "";
function openYoutubeApiKeyModal() {
  const modal = document.getElementById("youtubeApiKeyModal");
  if (!modal) return;
  youtubeKeyDraft = [];
  modal.style.display = "flex";
  refreshYoutubeApiKeyState();
  modal.querySelector(".modal-x")?.focus();
}

function closeYoutubeApiKeyModal() {
  const modal = document.getElementById("youtubeApiKeyModal");
  if (modal) modal.style.display = "none";
  youtubeKeyDraft = []; document.getElementById("youtubeApiKeyEntries").replaceChildren();
}

async function refreshYoutubeApiKeyState() {
  const status = document.getElementById("youtubeApiKeyStatus");
  if (!status) return;
  status.textContent = window.wrelayT("检查配置中…");
  try {
    const result = await jget("/api/youtube/api-key");
    if (!result.ok) throw new Error(result.msg || window.wrelayT("无法读取配置状态"));
    youtubeKeyRevision = result.revision; youtubeKeyDraft = (result.entries || []).map(item => ({...item, key: ""}));
    if (!youtubeKeyDraft.length) youtubeKeyDraft.push({id: "", enabled: true, key: ""});
    renderCredentialRows(document.getElementById("youtubeApiKeyEntries"), youtubeKeyDraft, "key", "API Key");
    status.textContent = "";
  } catch (_error) {
    status.textContent = window.wrelayT("无法读取配置状态");
  }
}

document.getElementById("youtubeApiKeySave")?.addEventListener("click", async function () {
  const status = document.getElementById("youtubeApiKeyStatus");
  const button = this;
  youtubeKeyDraft = collectCredentialRows(document.getElementById("youtubeApiKeyEntries"), "key");
  button.disabled = true;
  if (status) status.textContent = window.wrelayT("正在保存…");
  try {
    const saved = await jpost("/api/youtube/api-key", {entries: youtubeKeyDraft, revision: youtubeKeyRevision});
    if (!saved.ok) {
      if (status) status.textContent = saved.msg || window.wrelayT("保存失败，请重试");
      return;
    }
    markYoutubeApiUnhealthy();
    renderPageCredentialShortcut();
    youtubeKeyDraft = []; document.getElementById("youtubeApiKeyEntries").replaceChildren();
    if (status) status.textContent = window.wrelayT("已保存，正在重启机器人…");
    let restarted;
    try { restarted = await postBotLifecycle("/api/bot/restart"); } catch (_error) { restarted = {ok: false}; }
    await refreshYoutubeApiKeyState();
    if (!restarted?.ok && status) status.textContent = window.wrelayT("Key 已保存；机器人重启失败，请从总览手动重启。");
    else if (status) status.textContent = window.wrelayT("Key 已保存，机器人正在重启。");
  } catch (_error) {
    if (status) status.textContent = window.wrelayT("保存失败，请检查面板连接后重试。");
  } finally {
    button.disabled = false;
  }
});
return {openYoutubeApiKeyModal, closeYoutubeApiKeyModal};
}
