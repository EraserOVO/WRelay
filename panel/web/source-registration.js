function createSourceRegistration({getSettings, getWorkspaceEpoch, setConfirmAction, setConfirmButtons, showAlert, saveAndReload, xSourceKey, bilibiliSourceId, normalizeYoutubeChannelValue, youtubeSourceId, jpost, showConfirmSelect, renderSettings, openRegistrationReview}) {
function openXSourceRegister() {
  const epoch = getWorkspaceEpoch();
  document.getElementById("confirmTitle").textContent = window.wrelayT("注册 X 转发账号");
  const body = document.getElementById("confirmBody");
  body.innerHTML = "";
  function field(labelText, placeholder) {
    const wrap = document.createElement("div");
    wrap.style.marginBottom = "10px";
    const label = document.createElement("div");
    label.className = "bf-limit-label";
    label.textContent = window.wrelayT(labelText);
    const input = document.createElement("input");
    input.type = "text";
    input.placeholder = placeholder;
    input.style.width = "100%";
    wrap.appendChild(label);
    wrap.appendChild(input);
    body.appendChild(wrap);
    return input;
  }
  const input = field("X 账号", "");
  const nameInput = field("显示名称（可选）", "");
  setConfirmButtons("注册", true);
  setConfirmAction(async function () {
    if (epoch !== getWorkspaceEpoch()) return;
    const settings = getSettings();
    const handle = input.value.trim().replace(/^@/, "");
    if (!handle) { showAlert(window.wrelayT("注册新源"), window.wrelayT("请先填写 X 账号")); return; }
    if (!Array.isArray(settings.x_rss_sources)) settings.x_rss_sources = [];
    const dup = settings.x_rss_sources.some(function (s) {
      return xSourceKey(s.source).toLowerCase() === handle.toLowerCase();
    });
    if (dup) { showAlert(window.wrelayT("注册新源"), window.wrelayT("该账号已在源列表中")); return; }
    settings.x_rss_sources.push({
      source: handle, name: nameInput.value.trim(), enabled: true,
      translation_enabled: true, translation_append_original: true, translation_show_datetime: false,
    });
    await saveAndReload();
  });
  document.getElementById("confirmModal").style.display = "flex";
}

function openBilibiliSourceRegister() {
  const epoch = getWorkspaceEpoch();
  const body = document.getElementById("bilibiliSourceModalBody");
  body.innerHTML = "";
  const form = document.createElement("div");
  form.className = "bilibili-source-form-grid";

  const kindWrap = document.createElement("div");
  kindWrap.className = "bilibili-source-field";
  const kindLabel = document.createElement("div");
  kindLabel.className = "bilibili-source-field-label";
  kindLabel.textContent = window.wrelayT("来源范围");
  const kind = document.createElement("select");
  kind.innerHTML = window.wrelayMarkup('<option value="up">UP 主投稿（UID）</option><option value="tag">标签搜索</option><option value="keyword">关键词搜索</option>');
  kindWrap.appendChild(kindLabel);
  kindWrap.appendChild(kind);
  form.appendChild(kindWrap);
  const valueWrap = document.createElement("div");
  valueWrap.className = "bilibili-source-field";
  const valueLabel = document.createElement("div");
  valueLabel.className = "bilibili-source-field-label";
  const valueInput = document.createElement("input");
  valueInput.type = "text";
  valueInput.autocomplete = "off";
  valueInput.addEventListener("keydown", function (event) {
    if (event.key === "Enter") {
      event.preventDefault();
      document.getElementById("bilibiliSourceSave").click();
    }
  });
  valueWrap.appendChild(valueLabel);
  valueWrap.appendChild(valueInput);
  form.appendChild(valueWrap);
  function updateValuePrompt() {
    const prompts = {
      up: ["UP 主 UID", "12345678"],
      tag: ["标签名称", ""],
      keyword: ["搜索关键词", ""],
    };
    const prompt = prompts[kind.value] || prompts.up;
    valueLabel.textContent = window.wrelayT(prompt[0]);
    valueInput.placeholder = prompt[1];
  }
  kind.addEventListener("change", updateValuePrompt);
  updateValuePrompt();

  body.appendChild(form);
  async function saveSource() {
    if (epoch !== getWorkspaceEpoch()) return;
    const settings = getSettings();
    const type = kind.value;
    const value = valueInput.value.trim();
    if (!value) { showAlert(window.wrelayT("注册 Bilibili 来源"), window.wrelayT("请填写对应的 UID、标签名称或关键词")); return; }
    if (type === "up" && !/^\d+$/.test(value)) {
      showAlert(window.wrelayT("注册 Bilibili 来源"), window.wrelayT("UP 主来源需要填写数字 UID"));
      return;
    }
    if (!Array.isArray(settings.bilibili_sources)) settings.bilibili_sources = [];
    const duplicate = settings.bilibili_sources.some(function (source) {
      return String(source.kind || "up") === type && String(source.value || "").toLowerCase() === value.toLowerCase();
    });
    if (duplicate) { showAlert(window.wrelayT("注册 Bilibili 来源"), window.wrelayT("该来源已经在列表中")); return; }
    settings.bilibili_sources.push({
      id: bilibiliSourceId(type, value),
      kind: type,
      value: value,
      enabled: true,
      filter_bilibili_post_types: ["视频"],
      translation_enabled: false,
      translation_append_original: true,
      translation_show_datetime: false,
    });
    closeBilibiliSourceModal();
    await saveAndReload();
  }
  document.getElementById("bilibiliSourceModalTitle").textContent = window.wrelayT("注册 Bilibili 来源");
  document.getElementById("bilibiliSourceSave").onclick = saveSource;
  document.getElementById("bilibiliSourceModal").style.display = "flex";
}

function closeBilibiliSourceModal() {
  document.getElementById("bilibiliSourceModal").style.display = "none";
}

function openYoutubeSourceRegister() {
  const epoch = getWorkspaceEpoch();
  const body = document.getElementById("youtubeSourceModalBody");
  body.innerHTML = "";
  const form = document.createElement("div");
  form.className = "bilibili-source-form-grid";

  const valueWrap = document.createElement("div");
  valueWrap.className = "bilibili-source-field";
  const valueLabel = document.createElement("div");
  valueLabel.className = "bilibili-source-field-label";
  valueLabel.textContent = window.wrelayT("频道链接、用户名或频道 ID");
  const valueInput = document.createElement("input");
  valueInput.type = "text";
  valueInput.autocomplete = "off";
  valueInput.placeholder = "@example";
  valueWrap.appendChild(valueLabel);
  valueWrap.appendChild(valueInput);
  form.appendChild(valueWrap);

  const nameWrap = document.createElement("div");
  nameWrap.className = "bilibili-source-field";
  const nameLabel = document.createElement("div");
  nameLabel.className = "bilibili-source-field-label";
  nameLabel.textContent = window.wrelayT("显示名称（留空使用频道地址）");
  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.autocomplete = "off";
  nameWrap.appendChild(nameLabel);
  nameWrap.appendChild(nameInput);
  form.appendChild(nameWrap);

  body.appendChild(form);

  [valueInput, nameInput].forEach(function (input) {
    input.addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        document.getElementById("youtubeSourceSave").click();
      }
    });
  });
  async function saveSource() {
    if (epoch !== getWorkspaceEpoch()) return;
    const settings = getSettings();
    const value = normalizeYoutubeChannelValue(valueInput.value);
    if (!value) {
      showAlert(window.wrelayT("注册 YouTube 频道"), window.wrelayT("请输入有效的频道主页链接、@开头的频道用户名或频道 ID"));
      return;
    }
    if (!Array.isArray(settings.youtube_sources)) settings.youtube_sources = [];
    const sourceId = youtubeSourceId(value);
    const duplicate = settings.youtube_sources.some(function (source) {
      return String(source.id || youtubeSourceId(source.value)) === sourceId;
    });
    if (duplicate) { showAlert(window.wrelayT("注册 YouTube 频道"), window.wrelayT("该频道已经在列表中")); return; }
    settings.youtube_sources.push({
      id: sourceId,
      kind: "channel",
      value: value,
      name: nameInput.value.trim() || value,
      enabled: true,
      translation_enabled: true,
      translation_append_original: true,
      translation_show_datetime: false,
    });
    closeYoutubeSourceModal();
    await saveAndReload();
  }
  document.getElementById("youtubeSourceModalTitle").textContent = window.wrelayT("注册 YouTube 频道");
  document.getElementById("youtubeSourceModalContext").textContent = window.wrelayT("填写频道主页链接，或输入 @开头的频道用户名");
  document.getElementById("youtubeSourceSave").onclick = saveSource;
  document.getElementById("youtubeSourceModal").style.display = "flex";
  valueInput.focus();
}

function closeYoutubeSourceModal() {
  document.getElementById("youtubeSourceModal").style.display = "none";
}

// 「从全部可读频道注册」：整合原「同步可读频道」——扫描 Bot 可读的频道，
// 弹窗勾选后登记为全局频道（默认未启用，只进入已注册项、不自动加入当前转发组）。
async function scanReadableChannels(btn) {
  const epoch = getWorkspaceEpoch();
  if (btn) btn.disabled = true;
  let r;
  try {
    r = await jpost("/api/channels/refresh");
  } finally {
    if (btn) btn.disabled = false;
  }
  if (epoch !== getWorkspaceEpoch()) return;
  if (!r.ok) { showAlert(window.wrelayT("扫描失败"), r.msg || window.wrelayT("扫描失败")); return; }
  const list = (r.audit && r.audit.readable) || [];
  const known = {};
  getSettings().discord_channels.forEach(function (c) { known[String(c.id)] = true; });
  const pending = list.filter(function (ch) { return !known[String(ch.id)]; });
  if (!pending.length) { showAlert(window.wrelayT("注册结果"), window.wrelayT("暂无可注册的新频道"), {emptyState: true}); return; }
  showConfirmSelect("全部可读频道", pending, function (ch) { return ch.name + " (" + ch.id + ")"; }, async function (selected) {
    if (epoch !== getWorkspaceEpoch()) return;
    if (!selected.length) { showAlert(window.wrelayT("注册结果"), window.wrelayT("未选择任何频道")); return; }
    let added = 0;
    selected.forEach(function (ch) {
      const id = String(ch.id);
      if (known[id]) return;
      getSettings().discord_channels.push({
        id: id, name: String(ch.name || "").replace(/^#/, ""), enabled: false,
        translation_enabled: true, translation_append_original: true, translation_show_datetime: false,
      });
      known[id] = true;
      added++;
    });
    if (added) {
      await saveAndReload();
    } else {
      renderSettings();
    }
    showAlert(window.wrelayT("注册结果"), window.wrelayT("已注册 ") + added + window.wrelayT(" 个新频道（默认未启用）"));
  }, {defaultChecked: false, cardRows: true, detailFn: function (ch) { return String(ch.id || ""); }, groupBy: function (ch) { return ch.guild; }});
}

const registrationButtonIds = new Set(["btnAddXSource", "btnAddBilibiliSource", "btnAddYoutubeSource", "btnSyncXGroups", "btnSyncBilibiliGroups", "btnSyncYoutubeGroups", "btnSyncQQGroups", "btnSyncXUsers", "btnScanChannels"]);
function canHandleRegistrationButton(id) { return registrationButtonIds.has(id); }
async function handleRegistrationButton(btn) {
  if (btn.id === "btnAddXSource") openXSourceRegister();
  else if (btn.id === "btnAddBilibiliSource") openBilibiliSourceRegister();
  else if (btn.id === "btnAddYoutubeSource") openYoutubeSourceRegister();
  else if (btn.id === "btnScanChannels") void scanReadableChannels(btn);
  else if (btn.id === "btnSyncXUsers") await openRegistrationReview("users");
  else if (canHandleRegistrationButton(btn.id)) await openRegistrationReview("groups");
}

return {openXSourceRegister, openBilibiliSourceRegister, closeBilibiliSourceModal, openYoutubeSourceRegister, closeYoutubeSourceModal, scanReadableChannels, canHandleRegistrationButton, handleRegistrationButton};
}
