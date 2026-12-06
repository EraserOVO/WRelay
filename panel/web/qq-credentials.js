function createQQCredentials({getPersonalQQConnections, setQQBotAccounts, setQQBotIds, jget, jpost, postBotLifecycle, renderSettings, refreshStatus, showAlert, showConfirmDlg, escapeHtml}) {
let qqBotDraft = [];

function closeQQConfigModal() {
  document.getElementById("qqConfigModal").style.display = "none";
}
function collectQQBotRows() {
  qqBotDraft = qqBotDraft.map(function (bot, index) {
    return {name: document.querySelector('.qq-bot-name[data-i="' + index + '"]').value,
      appid: document.querySelector('.qq-bot-appid[data-i="' + index + '"]').value,
      secret: document.querySelector('.qq-bot-secret[data-i="' + index + '"]').value,
      enabled: document.querySelector('.qq-bot-enabled[data-i="' + index + '"]').checked};
  });
}
function renderQQBotRows() {
  const body = document.getElementById("qqConfigBots");
  body.innerHTML = qqBotDraft.map(function (bot, index) {
    const removeTitle = qqBotDraft.length === 1 && !getPersonalQQConnections().some(item => item.enabled)
      ? "至少保留一个 Bot" : "删除此 Bot";
    return window.wrelayMarkup('<div class="qq-bot-form-row">' +
      '<label class="credential-enabled"><input type="checkbox" class="qq-bot-enabled" data-i="' + index + '"' + (bot.enabled !== false ? ' checked' : '') + ' aria-label="启用此 QQ Bot"></label>' +
      '<label style="font-size:13px;color:var(--muted);">账号名称<input class="qq-bot-name" data-i="' + index + '" maxlength="80" value="' + escapeHtml(bot.name || "") + '" autocomplete="off" style="display:block;width:100%;box-sizing:border-box;margin-top:4px;"></label>' +
      '<label style="font-size:13px;color:var(--muted);">AppID<input class="qq-bot-appid" data-i="' + index + '" value="' + escapeHtml(bot.appid || "") + '" autocomplete="off" spellcheck="false" style="display:block;width:100%;box-sizing:border-box;margin-top:4px;"></label>' +
      '<label style="font-size:13px;color:var(--muted);">AppSecret<input class="qq-bot-secret" data-i="' + index + '" type="password" value="' + escapeHtml(bot.secret || "") + '" autocomplete="new-password" style="display:block;width:100%;box-sizing:border-box;margin-top:4px;"></label>' +
      '<button type="button" class="danger rowicon qq-bot-remove" data-i="' + index + '" aria-label="删除此 Bot" title="' + removeTitle + '"' + (removeTitle === "至少保留一个 Bot" ? " disabled" : "") + '>' + mcIcon("delete-2", 16) + '</button></div>');
  }).join("");
  body.querySelectorAll(".qq-bot-remove").forEach(function (button) {
    button.addEventListener("click", function () {
      showConfirmDlg(window.wrelayT("删除 Bot 配置"), window.wrelayT("从当前编辑列表删除这个 Bot？保存后生效。"), function () {
        collectQQBotRows();
        qqBotDraft.splice(Number(button.dataset.i), 1);
        renderQQBotRows();
      }, "删除");
    });
  });
}
document.getElementById("qqConfigAddBot").addEventListener("click", function () {
  collectQQBotRows();
  qqBotDraft.push({appid: "", name: "", enabled: true});
  renderQQBotRows();
});
async function openQQConfigModal() {
  qqBotDraft = [];
  document.getElementById("qqConfigModal").style.display = "flex";
  let r;
  try {
    r = await jget("/api/bot/qq-config");
  } catch (e) { r = null; }
  if (r && r.ok) {
    const accounts = (r.bots || []).map(function (bot) { return {appid: bot.appid || "", name: bot.name || "", enabled: bot.enabled !== false}; });
    setQQBotAccounts(accounts);
    qqBotDraft = accounts.map(function (bot) { return {...bot}; });
    if (!qqBotDraft.length && !getPersonalQQConnections().some(item => item.enabled)) qqBotDraft = [{appid: ""}];
    renderQQBotRows();
  } else {
    showAlert(window.wrelayT("读取配置失败"), (r && r.msg) || window.wrelayT("无法读取当前 QQ Bot 配置"));
  }
}
async function saveQQConfig() {
  const bots = qqBotDraft.map(function (bot, index) {
    const name = document.querySelector('.qq-bot-name[data-i="' + index + '"]').value.trim();
    const appid = document.querySelector('.qq-bot-appid[data-i="' + index + '"]').value.trim();
    const secret = document.querySelector('.qq-bot-secret[data-i="' + index + '"]').value;
    const enabled = document.querySelector('.qq-bot-enabled[data-i="' + index + '"]').checked;
    return {appid: appid, name: name, secret: secret, enabled: enabled};
  });
  if (bots.some(function (bot) { return !bot.appid; })) { showAlert(window.wrelayT("QQ Bot 配置"), window.wrelayT("AppID 不能为空")); return; }
  const saveBtn = document.getElementById("qqConfigSave");
  saveBtn.disabled = true;
  let r;
  try {
    r = await jpost("/api/bot/qq-config", {bots: bots});
  } catch (e) { r = { ok: false, msg: "保存失败，请重试" }; }
  if (!r || !r.ok) {
    saveBtn.disabled = false;
    showAlert(window.wrelayT("保存失败"), (r && r.msg) || window.wrelayT("保存 QQ Bot 配置失败"));
    return;
  }
  if (Array.isArray(r.bots)) {
    setQQBotAccounts(r.bots.map(function (bot) { return {appid: bot.appid || "", name: bot.name || ""}; }));
  } else {
    setQQBotAccounts(bots.map(function (bot) { return {appid: bot.appid, name: bot.name}; }));
  }
  if (r.restart_required !== false) {
    // 凭据变化后重启使新配置生效；仅改显示名称不重启。
    let rr;
    try {
      rr = await postBotLifecycle("/api/bot/restart");
    } catch (e) { rr = { ok: false }; }
    if (!rr || !rr.ok) {
      saveBtn.disabled = false;
      showAlert(window.wrelayT("配置已保存"), window.wrelayT("配置已保存，但机器人重启失败，请稍后手动重启"));
      return;
    }
  }
  closeQQConfigModal();
  setQQBotIds((r.bot_ids || []).map(String).concat(getPersonalQQConnections().map(item => "personal:" + item.uin)));
  renderSettings();
  await refreshStatus();
}

return {openQQConfigModal, closeQQConfigModal, saveQQConfig};
}
