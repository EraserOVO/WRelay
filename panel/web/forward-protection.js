function createForwardProtection({getSettings, getWorkspaceEpoch, setConfirmAction, setConfirmButtons, saveAndReload}) {
function openBilibiliProtectionModal() {
  const epoch = getWorkspaceEpoch();
  const protection = Object.assign({
    min_send_interval: 60,
    hourly_limit: 10,
    backlog_limit: 10,
    overflow_policy: "latest",
  }, (getSettings() && getSettings().bilibili_protection) || {});
  const body = document.getElementById("confirmBody");
  if (!body) return;

  body.innerHTML = "";
  const form = document.createElement("div");
  form.className = "bilibili-protection-modal-form";

  function addNumberField(row, id, label, value, unit, min, max) {
    const wrapper = document.createElement("label");
    wrapper.className = "bilibili-protection-modal-field";
    const labelText = document.createElement("span");
    labelText.textContent = window.wrelayT(label);
    const control = document.createElement("span");
    const input = document.createElement("input");
    input.id = id;
    input.type = "number";
    input.min = String(min);
    input.max = String(max);
    input.step = "1";
    input.value = String(value);
    const unitText = document.createElement("span");
    unitText.textContent = window.wrelayT(unit);
    control.appendChild(input);
    control.appendChild(unitText);
    wrapper.appendChild(labelText);
    wrapper.appendChild(control);
    row.appendChild(wrapper);
  }

  const firstRow = document.createElement("div");
  firstRow.className = "bilibili-protection-modal-row";
  addNumberField(firstRow, "bilibiliProtectionMinSendInterval", "最短发送间隔", Number(protection.min_send_interval) >= 0 ? Number(protection.min_send_interval) : 60, "秒", 0, 86400);
  addNumberField(firstRow, "bilibiliProtectionHourlyLimit", "每小时最多", Number(protection.hourly_limit) > 0 ? Number(protection.hourly_limit) : 10, "条", 1, 10000);
  form.appendChild(firstRow);

  const secondRow = document.createElement("div");
  secondRow.className = "bilibili-protection-modal-row";
  addNumberField(secondRow, "bilibiliProtectionBacklogLimit", "每个来源积压上限", Number(protection.backlog_limit) > 0 ? Number(protection.backlog_limit) : 10, "条", 1, 1000);
  form.appendChild(secondRow);

  const policy = document.createElement("label");
  policy.className = "bilibili-protection-modal-policy";
  const policyText = document.createElement("span");
  policyText.textContent = window.wrelayT("超出时");
  const select = document.createElement("select");
  select.id = "bilibiliProtectionOverflowPolicy";
  [
    ["latest", "保留最新、跳过旧投稿"],
    ["oldest", "保留最旧、跳过新投稿"],
  ].forEach(function (item) {
    const option = document.createElement("option");
    option.value = item[0];
    option.textContent = window.wrelayT(item[1]);
    select.appendChild(option);
  });
  select.value = protection.overflow_policy === "oldest" ? "oldest" : "latest";
  policy.appendChild(policyText);
  policy.appendChild(select);
  form.appendChild(policy);

  const hint = document.createElement("div");
  hint.style.cssText = "font-size:12px;color:var(--muted);line-height:1.5;";
  hint.textContent = window.wrelayT("保护参数按全部 Bilibili 来源合计生效；积压上限按每个来源计算。");
  form.appendChild(hint);
  body.appendChild(form);

  document.getElementById("confirmTitle").textContent = window.wrelayT("Bilibili 转发保护");
  setConfirmButtons("保存", true);
  setConfirmAction(async function () {
    if (epoch !== getWorkspaceEpoch()) return;
    let minInterval = parseInt(document.getElementById("bilibiliProtectionMinSendInterval").value, 10);
    let hourlyLimit = parseInt(document.getElementById("bilibiliProtectionHourlyLimit").value, 10);
    let backlogLimit = parseInt(document.getElementById("bilibiliProtectionBacklogLimit").value, 10);
    if (!(minInterval >= 0)) minInterval = 60;
    if (minInterval > 86400) minInterval = 86400;
    if (!(hourlyLimit > 0)) hourlyLimit = 10;
    if (hourlyLimit > 10000) hourlyLimit = 10000;
    if (!(backlogLimit > 0)) backlogLimit = 10;
    if (backlogLimit > 1000) backlogLimit = 1000;
    getSettings().bilibili_protection = {
      min_send_interval: minInterval,
      hourly_limit: hourlyLimit,
      backlog_limit: backlogLimit,
      overflow_policy: document.getElementById("bilibiliProtectionOverflowPolicy").value === "oldest" ? "oldest" : "latest",
    };
    await saveAndReload();
  });
  document.getElementById("confirmModal").style.display = "flex";
}

function openYoutubeProtectionModal() {
  const epoch = getWorkspaceEpoch();
  const protection = Object.assign({
    min_send_interval: 60,
    hourly_limit: 10,
    backlog_limit: 10,
    overflow_policy: "latest",
  }, (getSettings() && getSettings().youtube_protection) || {});
  const body = document.getElementById("confirmBody");
  if (!body) return;

  body.innerHTML = "";
  const form = document.createElement("div");
  form.className = "bilibili-protection-modal-form";

  function addNumberField(row, id, label, value, unit, min, max) {
    const wrapper = document.createElement("label");
    wrapper.className = "bilibili-protection-modal-field";
    const labelText = document.createElement("span");
    labelText.textContent = window.wrelayT(label);
    const control = document.createElement("span");
    const input = document.createElement("input");
    input.id = id;
    input.type = "number";
    input.min = String(min);
    input.max = String(max);
    input.step = "1";
    input.value = String(value);
    const unitText = document.createElement("span");
    unitText.textContent = window.wrelayT(unit);
    control.appendChild(input);
    control.appendChild(unitText);
    wrapper.appendChild(labelText);
    wrapper.appendChild(control);
    row.appendChild(wrapper);
  }

  const firstRow = document.createElement("div");
  firstRow.className = "bilibili-protection-modal-row";
  addNumberField(firstRow, "youtubeProtectionMinSendInterval", "最短发送间隔", Number(protection.min_send_interval) >= 0 ? Number(protection.min_send_interval) : 60, "秒", 0, 86400);
  addNumberField(firstRow, "youtubeProtectionHourlyLimit", "每小时最多", Number(protection.hourly_limit) > 0 ? Number(protection.hourly_limit) : 10, "条", 1, 10000);
  form.appendChild(firstRow);

  const secondRow = document.createElement("div");
  secondRow.className = "bilibili-protection-modal-row";
  addNumberField(secondRow, "youtubeProtectionBacklogLimit", "每个来源积压上限", Number(protection.backlog_limit) > 0 ? Number(protection.backlog_limit) : 10, "条", 1, 1000);
  form.appendChild(secondRow);

  const policy = document.createElement("label");
  policy.className = "bilibili-protection-modal-policy";
  const policyText = document.createElement("span");
  policyText.textContent = window.wrelayT("超出时");
  const select = document.createElement("select");
  select.id = "youtubeProtectionOverflowPolicy";
  [
    ["latest", "保留最新、跳过旧视频"],
    ["oldest", "保留最旧、跳过新视频"],
  ].forEach(function (item) {
    const option = document.createElement("option");
    option.value = item[0];
    option.textContent = window.wrelayT(item[1]);
    select.appendChild(option);
  });
  select.value = protection.overflow_policy === "oldest" ? "oldest" : "latest";
  policy.appendChild(policyText);
  policy.appendChild(select);
  form.appendChild(policy);

  const hint = document.createElement("div");
  hint.style.cssText = "font-size:12px;color:var(--muted);line-height:1.5;";
  hint.textContent = window.wrelayT("保护参数按全部 YouTube 来源合计生效；积压上限按每个来源计算。");
  form.appendChild(hint);
  body.appendChild(form);

  document.getElementById("confirmTitle").textContent = window.wrelayT("YouTube 转发保护");
  setConfirmButtons("保存", true);
  setConfirmAction(async function () {
    if (epoch !== getWorkspaceEpoch()) return;
    let minInterval = parseInt(document.getElementById("youtubeProtectionMinSendInterval").value, 10);
    let hourlyLimit = parseInt(document.getElementById("youtubeProtectionHourlyLimit").value, 10);
    let backlogLimit = parseInt(document.getElementById("youtubeProtectionBacklogLimit").value, 10);
    if (!(minInterval >= 0)) minInterval = 60;
    if (minInterval > 86400) minInterval = 86400;
    if (!(hourlyLimit > 0)) hourlyLimit = 10;
    if (hourlyLimit > 10000) hourlyLimit = 10000;
    if (!(backlogLimit > 0)) backlogLimit = 10;
    if (backlogLimit > 1000) backlogLimit = 1000;
    getSettings().youtube_protection = {
      min_send_interval: minInterval,
      hourly_limit: hourlyLimit,
      backlog_limit: backlogLimit,
      overflow_policy: document.getElementById("youtubeProtectionOverflowPolicy").value === "oldest" ? "oldest" : "latest",
    };
    await saveAndReload();
  });
  document.getElementById("confirmModal").style.display = "flex";
}

function openXProtectionModal() {
  const epoch = getWorkspaceEpoch();
  const protection = Object.assign({
    min_send_interval: 5,
    hourly_limit: 300,
    backlog_limit: 100,
    overflow_policy: "latest",
  }, (getSettings() && getSettings().x_protection) || {});
  const body = document.getElementById("confirmBody");
  if (!body) return;

  body.innerHTML = "";
  const form = document.createElement("div");
  form.className = "bilibili-protection-modal-form";

  function addNumberField(row, id, label, value, unit, min, max) {
    const wrapper = document.createElement("label");
    wrapper.className = "bilibili-protection-modal-field";
    const labelText = document.createElement("span");
    labelText.textContent = window.wrelayT(label);
    const control = document.createElement("span");
    const input = document.createElement("input");
    input.id = id;
    input.type = "number";
    input.min = String(min);
    input.max = String(max);
    input.step = "1";
    input.value = String(value);
    const unitText = document.createElement("span");
    unitText.textContent = window.wrelayT(unit);
    control.appendChild(input);
    control.appendChild(unitText);
    wrapper.appendChild(labelText);
    wrapper.appendChild(control);
    row.appendChild(wrapper);
  }

  const firstRow = document.createElement("div");
  firstRow.className = "bilibili-protection-modal-row";
  addNumberField(firstRow, "xProtectionMinSendInterval", "最短发送间隔", Number(protection.min_send_interval) >= 0 ? Number(protection.min_send_interval) : 5, "秒", 0, 86400);
  addNumberField(firstRow, "xProtectionHourlyLimit", "每小时最多", Number(protection.hourly_limit) > 0 ? Number(protection.hourly_limit) : 300, "条", 1, 10000);
  form.appendChild(firstRow);

  const secondRow = document.createElement("div");
  secondRow.className = "bilibili-protection-modal-row";
  addNumberField(secondRow, "xProtectionBacklogLimit", "每个来源积压上限", Number(protection.backlog_limit) > 0 ? Number(protection.backlog_limit) : 100, "条", 1, 1000);
  form.appendChild(secondRow);

  const policy = document.createElement("label");
  policy.className = "bilibili-protection-modal-policy";
  const policyText = document.createElement("span");
  policyText.textContent = window.wrelayT("超出时");
  const select = document.createElement("select");
  select.id = "xProtectionOverflowPolicy";
  [
    ["latest", "保留最新、跳过旧推文"],
    ["oldest", "保留最旧、跳过新推文"],
  ].forEach(function (item) {
    const option = document.createElement("option");
    option.value = item[0];
    option.textContent = window.wrelayT(item[1]);
    select.appendChild(option);
  });
  select.value = protection.overflow_policy === "oldest" ? "oldest" : "latest";
  policy.appendChild(policyText);
  policy.appendChild(select);
  form.appendChild(policy);

  const hint = document.createElement("div");
  hint.style.cssText = "font-size:12px;color:var(--muted);line-height:1.5;";
  hint.textContent = window.wrelayT("限速按全部 X 来源合计；积压按每个来源计算。默认 5 秒间隔、每小时 300 条、每源 100 条。");
  form.appendChild(hint);
  body.appendChild(form);

  document.getElementById("confirmTitle").textContent = window.wrelayT("X 投递保护");
  setConfirmButtons("保存", true);
  setConfirmAction(async function () {
    if (epoch !== getWorkspaceEpoch()) return;
    let minInterval = parseInt(document.getElementById("xProtectionMinSendInterval").value, 10);
    let hourlyLimit = parseInt(document.getElementById("xProtectionHourlyLimit").value, 10);
    let backlogLimit = parseInt(document.getElementById("xProtectionBacklogLimit").value, 10);
    if (!(minInterval >= 0)) minInterval = 5;
    if (minInterval > 86400) minInterval = 86400;
    if (!(hourlyLimit > 0)) hourlyLimit = 300;
    if (hourlyLimit > 10000) hourlyLimit = 10000;
    if (!(backlogLimit > 0)) backlogLimit = 100;
    if (backlogLimit > 1000) backlogLimit = 1000;
    getSettings().x_protection = {
      min_send_interval: minInterval,
      hourly_limit: hourlyLimit,
      backlog_limit: backlogLimit,
      overflow_policy: document.getElementById("xProtectionOverflowPolicy").value === "oldest" ? "oldest" : "latest",
    };
    await saveAndReload();
  });
  document.getElementById("confirmModal").style.display = "flex";
}

function canHandleProtectionButton(button) {
  return ["btnBilibiliProtection", "btnYoutubeProtection", "btnXProtection"].includes(button.id);
}
function handleProtectionButton(button) {
  if (button.id === "btnBilibiliProtection") openBilibiliProtectionModal();
  else if (button.id === "btnYoutubeProtection") openYoutubeProtectionModal();
  else if (button.id === "btnXProtection") openXProtectionModal();
}
return {openBilibiliProtectionModal, openYoutubeProtectionModal, openXProtectionModal, canHandleProtectionButton, handleProtectionButton};
}
