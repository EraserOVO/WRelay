function createRegistrationReview({jget, jpost, getWorkspaceEpoch, setSettings, renderSettings, refreshIdentities, showAlert, setConfirmButtons, escapeHtml, SVG_ORIGINAL_ON, SVG_ORIGINAL_OFF}) {
let regReviewKind = null;
let reviewSession = null;
function markSession(session) {
  const marker = document.createElement("span");
  marker.hidden = true;
  document.getElementById("confirmBody").appendChild(marker);
  session.marker = marker;
}
function isCurrent(session) {
  const body = document.getElementById("confirmBody");
  return reviewSession === session && session.epoch === getWorkspaceEpoch() &&
    document.getElementById("confirmModal").style.display === "flex" && body.contains(session.marker);
}

async function openRegistrationReview(kind) {
  regReviewKind = kind;
  const session = reviewSession = {kind, epoch: getWorkspaceEpoch()};
  // 隐藏"确定"，显示"关闭"（审核按钮在每条申请右侧）
  setConfirmButtons("", true, "关闭", false);
  document.getElementById("confirmTitle").textContent = window.wrelayT("加载中…");
  document.getElementById("confirmBody").innerHTML = "";
  document.getElementById("confirmModal").style.display = "flex";
  markSession(session);
  let data = null;
  try {
    data = await jget("/api/registrations");
  } catch (err) { /* 接口不可用时按空列表展示 */ }
  if (isCurrent(session)) renderRegistrationReview(data, session);
}

function renderRegistrationReview(data, session) {
  const body = document.getElementById("confirmBody");
  const items = (data && data[regReviewKind]) || [];
  document.getElementById("confirmTitle").textContent =
    (regReviewKind === "groups" ? window.wrelayT("群注册审核") : window.wrelayT("用户注册审核"))
    + (items.length ? "（" + items.length + window.wrelayT(" 条待审）") : "");
  body.innerHTML = "";
  if (!items.length) {
    const empty = document.createElement("div");
    empty.className = "registration-empty-state";
    empty.textContent = window.wrelayT("暂无待审核申请");
    body.appendChild(empty);
  }
  let codeFilter = null;
  let noMatch = null;
  if (items.length) {
    const filterHint = document.createElement("div");
    filterHint.style.cssText = "font-size:12px;color:var(--muted);margin:0 0 6px;";
    filterHint.textContent = window.wrelayT("输入申请人提供的识别码，可快速定位待审核记录。");
    body.appendChild(filterHint);
    codeFilter = document.createElement("input");
    codeFilter.type = "search";
    codeFilter.setAttribute("aria-label", window.wrelayT("按申请识别码筛选"));
    codeFilter.style.cssText = "width:100%;box-sizing:border-box;margin:0 0 8px;";
    body.appendChild(codeFilter);
    noMatch = document.createElement("div");
    noMatch.className = "registration-empty-state";
    noMatch.style.display = "none";
    noMatch.textContent = window.wrelayT("暂无匹配的申请");
    body.appendChild(noMatch);
  }
  const reviewRows = [];
  items.forEach(function (it) {
    const label = regReviewKind === "groups"
      ? (it.qq_id || it.group_name
        ? "群号 " + (it.qq_id || "未提供") + " · " + (it.group_name || "未提供群名")
        : "群注册申请（按当前群身份提交）")
      : (it.qq_id || it.nickname
        ? "QQ " + (it.qq_id || "未提供") + " · " + (it.nickname || "未提供昵称")
        : "用户注册申请（按当前账号身份提交）");
    const row = document.createElement("div");
    row.className = "registration-review-row";
    row.dataset.applicationCode = String(it.application_code || "")
      .replace(/[^a-z0-9]/gi, "").toUpperCase();
    const info = document.createElement("div");
    info.className = "registration-review-info";
    info.innerHTML =
      '<div>' + escapeHtml(label) + (it.bot_id ? '' : ' · 历史申请，归属未知，审核将加入当前账号') + '</div>' +
      window.wrelayMarkup('<div style="font-size:12px;color:var(--name-green);">申请识别码：') + escapeHtml(it.application_code || "旧申请需重新提交") + '</div>' +
      '<div class="mono" style="font-size:11px;color:var(--muted);word-break:break-all;">' + escapeHtml(it.openid) + '</div>';
    row.appendChild(info);
    const ok = document.createElement("button");
    ok.className = "sec rowicon";
    ok.innerHTML = SVG_ORIGINAL_ON;
    ok.title = window.wrelayT("通过审核");
    ok.setAttribute("aria-label", window.wrelayT("通过审核"));
    ok.style.cssText = "color:var(--name-green);border-color:var(--ok-border);";
    ok.addEventListener("click", function () { reviewRegistration(it.openid, "approve", session); });
    const no = document.createElement("button");
    no.className = "danger rowicon";
    no.innerHTML = SVG_ORIGINAL_OFF;
    no.title = window.wrelayT("拒绝审核");
    no.setAttribute("aria-label", window.wrelayT("拒绝审核"));
    no.addEventListener("click", function () { reviewRegistration(it.openid, "reject", session); });
    row.appendChild(ok);
    row.appendChild(no);
    body.appendChild(row);
    reviewRows.push(row);
  });
  if (codeFilter) {
    codeFilter.addEventListener("input", function () {
      const query = codeFilter.value.replace(/[^a-z0-9]/gi, "").toUpperCase();
      let visibleCount = 0;
      reviewRows.forEach(function (row) {
        const matches = !query || row.dataset.applicationCode.includes(query);
        row.hidden = !matches;
        if (matches) visibleCount += 1;
      });
      noMatch.style.display = visibleCount ? "none" : "block";
    });
  }
  markSession(session);
}

async function reviewRegistration(openid, action, session) {
  if (!isCurrent(session)) return;
  const r = await jpost("/api/registrations/review", {kind: session.kind, openid: openid, action: action});
  if (!isCurrent(session)) return;
  if (!r.ok) {
    showAlert(window.wrelayT("审核失败"), r.msg || window.wrelayT("操作失败"));
    return;
  }
  if (r.settings) {
    setSettings(r.settings);
    renderSettings();
    await refreshIdentities();
    if (!isCurrent(session)) return;
  }
  const list = await jget("/api/registrations");
  // 审核过程中弹窗被关闭（如弹出了失败提示）则不再重绘
  if (isCurrent(session)) {
    renderRegistrationReview(list, session);
  }
}

function canHandleRegistrationReviewButton(button) { return button.id === "btnSync" || button.id === "btnSyncUsers"; }
async function handleRegistrationReviewButton(button) {
  if (button.id === "btnSync") await openRegistrationReview("groups");
  else if (button.id === "btnSyncUsers") await openRegistrationReview("users");
}
return {openRegistrationReview, canHandleRegistrationReviewButton, handleRegistrationReviewButton};
}
