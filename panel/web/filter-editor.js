function createFilterEditor({filterSupportedTypes, FILTER_X_POST_TYPES, FILTER_BILIBILI_POST_TYPES, SVG_ORIGINAL_OFF, showConfirmDlg, getFilterEditScope, getManualRelayScopeMeta, getSettings, createFilterDraft, renderFilterScopeTabs}) {
let state = {filterUsernames: [], filterKeywords: [], filterMessageTypes: [], filterXPostTypes: [], filterBilibiliPostTypes: [], filterBilibiliSourceKind: "up"};
function getState() { return state; }
function setDraft(draft) {
  state = {filterUsernames: draft.usernames, filterKeywords: draft.keywords, filterMessageTypes: draft.messageTypes,
    filterXPostTypes: draft.xPostTypes, filterBilibiliPostTypes: draft.bilibiliPostTypes, filterBilibiliSourceKind: draft.bilibiliSourceKind};
}

function filterItemsOf(kind) {
  return kind === "usernames" ? getState().filterUsernames : getState().filterKeywords;
}

function filterListIdOf(kind) {
  return kind === "usernames" ? "filterUsernameList" : "filterKeywordList";
}

function filterInputIdOf(kind) {
  return kind === "usernames" ? "filterUsernameInput" : "filterKeywordInput";
}

// 用户名 / 关键词列表渲染（每项右侧 × 可删除）
function renderFilterList(kind) {
  const wrap = document.getElementById(filterListIdOf(kind));
  const items = filterItemsOf(kind);
  wrap.innerHTML = "";
  items.forEach(function (item, i) {
    const chip = document.createElement("span");
    chip.className = "flt-chip";
    const label = document.createElement("span");
    label.textContent = item;
    label.title = item;
    const del = document.createElement("button");
    del.type = "button";
    del.className = "flt-chip-x";
    del.innerHTML = SVG_ORIGINAL_OFF;
    del.title = window.wrelayT("删除这条筛选规则");
    del.setAttribute("aria-label", del.title);
    del.addEventListener("click", function () {
      showConfirmDlg(window.wrelayT("删除筛选规则"), window.wrelayT("删除这条筛选规则？保存后生效。"), function () {
        items.splice(i, 1);
        renderFilterList(kind);
      }, "删除");
    });
    chip.appendChild(label);
    chip.appendChild(del);
    wrap.appendChild(chip);
  });
}

// 「确认」添加：去首尾空白、禁止重复（用户名/关键词匹配均不区分大小写），
// 添加后清空输入框
function addFilterItem(kind) {
  const items = filterItemsOf(kind);
  const input = document.getElementById(filterInputIdOf(kind));
  const value = input.value.trim();
  if (!value) return;
  const lower = value.toLowerCase();
  const dup = items.some(function (it) { return it.toLowerCase() === lower; });
  if (dup) {
    input.select();
    return;
  }
  items.push(value);
  input.value = "";
  renderFilterList(kind);
  input.focus();
}

function makeFilterCheckbox(type, selected, onChange, disabled) {
  const label = document.createElement("label");
  label.className = "content-filter-check" + (disabled ? " disabled" : "");
  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = selected;
  input.disabled = !!disabled;
  input.addEventListener("change", function () {
    if (onChange(input.checked) === false) input.checked = !input.checked;
  });
  label.append(input, document.createTextNode(window.wrelayT(type)));
  return label;
}

// 消息类型只渲染当前链路实际支持的选项，并统一用 Steam 来源编辑中的勾选框胶囊。
function renderFilterTypes() {
  const wrap = document.getElementById("filterTypeList");
  wrap.innerHTML = "";
  const supported = filterSupportedTypes();
  supported.filter(t => t !== "链接").concat(supported.includes("链接") ? ["链接"] : []).forEach(function (t) {
    wrap.appendChild(makeFilterCheckbox(t, getState().filterMessageTypes.indexOf(t) >= 0, function (checked) {
      const idx = getState().filterMessageTypes.indexOf(t);
      if (checked && idx < 0) getState().filterMessageTypes.push(t);
      else if (!checked && idx >= 0) getState().filterMessageTypes.splice(idx, 1);
    }));
  });
}

function renderFilterXPostTypes() {
  const wrap = document.getElementById("filterXPostTypeList");
  if (!wrap) return;
  wrap.innerHTML = "";
  // 与 Bilibili 投稿类型一致：不支持的类型置灰禁用，且至少保留一种。
  const supported = filterXPostSupportedTypes();
  FILTER_X_POST_TYPES.forEach(function (t) {
    const isSupported = supported.indexOf(t) >= 0;
    wrap.appendChild(makeFilterCheckbox(t, getState().filterXPostTypes.indexOf(t) >= 0, function (checked) {
      const idx = getState().filterXPostTypes.indexOf(t);
      if (!checked && idx >= 0) {
        if (getState().filterXPostTypes.length === 1) return false;
        getState().filterXPostTypes.splice(idx, 1);
      } else if (checked && idx < 0) {
        getState().filterXPostTypes.push(t);
      }
      return true;
    }, !isSupported));
  });
}

// X 来源支持的推文类型：三种都可筛（RSS 同时提供原创、转发与引用内容）。
function filterXPostSupportedTypes() {
  return FILTER_X_POST_TYPES;
}

function renderFilterBilibiliPostTypes() {
  const wrap = document.getElementById("filterBilibiliPostTypeList");
  if (!wrap) return;
  wrap.innerHTML = "";
  const supported = getState().filterBilibiliSourceKind === "up" ? FILTER_BILIBILI_POST_TYPES : ["视频"];
  FILTER_BILIBILI_POST_TYPES.forEach(function (t) {
    const isSupported = supported.indexOf(t) >= 0;
    wrap.appendChild(makeFilterCheckbox(t, getState().filterBilibiliPostTypes.indexOf(t) >= 0, function (checked) {
      const idx = getState().filterBilibiliPostTypes.indexOf(t);
      if (!checked && idx >= 0) {
        if (getState().filterBilibiliPostTypes.length === 1) return false;
        getState().filterBilibiliPostTypes.splice(idx, 1);
      } else if (checked && idx < 0) {
        getState().filterBilibiliPostTypes.push(t);
      }
      return true;
    }, !isSupported));
  });
}

function syncFilterTranslationInputs() {
  const enabled = document.getElementById("filterTranslationEnabled");
  const append = document.getElementById("filterTranslationAppendOriginal");
  const datetime = document.getElementById("filterTranslationShowDatetime");
  if (!enabled || !append || !datetime) return;
  append.disabled = !enabled.checked;
  datetime.disabled = !enabled.checked;
  append.closest(".content-filter-check")?.classList.toggle("disabled", append.disabled);
  datetime.closest(".content-filter-check")?.classList.toggle("disabled", datetime.disabled);
}

function prepareFilterModal(config, label) {
  const c = config || {};
  const filterEditScope = getFilterEditScope();
  const MANUAL_RELAY_SCOPE_META = getManualRelayScopeMeta();
  document.getElementById("filterModal").classList.toggle("manual-relay-filter-modal", !!MANUAL_RELAY_SCOPE_META[filterEditScope]);
  document.getElementById("filterTypeHint").textContent = MANUAL_RELAY_SCOPE_META[filterEditScope]
    ? window.wrelayT("（只对当前授权用户生效；未选择时不转发任何类型）")
    : window.wrelayT("（未选择时转发全部类型；与推文/投稿类型同时启用时需同时符合）");
  document.getElementById("filterChanName").textContent = label;
  // 受众筛选（用户名/关键词）只在 Discord 频道与 X/Bilibili/YouTube 来源弹窗出现。
  const showAudienceFields = ["channel", "xsource", "bsource", "youtubeSource"].includes(filterEditScope);
  const audienceFields = document.getElementById("filterAudienceFields");
  if (audienceFields) audienceFields.style.display = showAudienceFields ? "flex" : "none";
  const usernameField = document.getElementById("filterUsernameField");
  if (usernameField) usernameField.style.display = filterEditScope === "channel" ? "flex" : "none";
  const keywordField = document.getElementById("filterKeywordField");
  if (keywordField) keywordField.style.display = showAudienceFields ? "flex" : "none";
  const keywordTitle = document.getElementById("filterKeywordTitle");
  if (keywordTitle) keywordTitle.firstChild.textContent = filterEditScope === "xsource" ? window.wrelayT("关键词/话题 ") : window.wrelayT("关键词筛选 ");
  const keywordInput = document.getElementById("filterKeywordInput");
  if (keywordInput) keywordInput.setAttribute("aria-label", filterEditScope === "xsource" ? window.wrelayT("关键词或话题") : window.wrelayT("关键词"));
  // 消息类型筛选对所有 scope 都可用：Discord 频道与手动转发用六类型集合，
  // X 用文字/图片/视频，Bilibili 用文字/图片/链接/视频。
  // 曾误写成只允许 channel/xsource/bsource，导致手动转发（relay/xrelay/birelay）
  // 弹窗整块消息类型区域被隐藏，只剩标题和按钮。
  const messageTypeFields = document.getElementById("filterMessageTypeFields");
  if (messageTypeFields) {
    messageTypeFields.style.display = "block";
    // 没有受众筛选区时它就是内容区第一块，顶部间距交给 .modal-body 的 padding；
    // 否则会再叠加 14px margin，标题与内容之间多出一段空白。
    messageTypeFields.style.marginTop = showAudienceFields ? "14px" : "0";
  }
  const xPostTypeFields = document.getElementById("filterXPostTypeFields");
  if (xPostTypeFields) xPostTypeFields.style.display = filterEditScope === "xsource" ? "block" : "none";
  const quoteMediaField = document.getElementById("filterXQuoteMediaField");
  if (quoteMediaField) quoteMediaField.style.display = ["xsource", "xrelay"].includes(filterEditScope) ? "block" : "none";
  document.getElementById("filterXQuoteMedia").checked = c.include_quote_media === true;
  const bilibiliPostTypeFields = document.getElementById("filterBilibiliPostTypeFields");
  if (bilibiliPostTypeFields) bilibiliPostTypeFields.style.display = filterEditScope === "bsource" ? "block" : "none";
  const translationFields = document.getElementById("filterTranslationFields");
  const isSourceFilter = ["channel", "xsource", "bsource", "youtubeSource"].includes(filterEditScope);
  if (translationFields) translationFields.style.display = isSourceFilter ? "block" : "none";
  document.getElementById("filterTranslationEnabled").checked = c.translation_enabled === true;
  document.getElementById("filterTranslationAppendOriginal").checked = c.translation_append_original !== false;
  document.getElementById("filterTranslationShowDatetime").checked = c.translation_show_datetime === true;
  syncFilterTranslationInputs();
  const draft = createFilterDraft(c, filterEditScope);
  setDraft(draft);
  renderFilterScopeTabs();
  renderFilterList("usernames");
  renderFilterList("keywords");
  renderFilterTypes();
  renderFilterXPostTypes();
  renderFilterBilibiliPostTypes();
  renderFilterScopeTabs();
  document.getElementById("filterModal").style.display = "flex";
}

function initFilterControls(saveFilter) {
  document.getElementById("filterUsernameAdd").addEventListener("click", function () { addFilterItem("usernames"); });
  document.getElementById("filterKeywordAdd").addEventListener("click", function () { addFilterItem("keywords"); });
  document.getElementById("filterTranslationEnabled").addEventListener("change", syncFilterTranslationInputs);
  document.getElementById("filterUsernameInput").addEventListener("keydown", function (event) {
    if (event.key === "Enter") { event.preventDefault(); addFilterItem("usernames"); }
  });
  document.getElementById("filterKeywordInput").addEventListener("keydown", function (event) {
    if (event.key === "Enter") { event.preventDefault(); addFilterItem("keywords"); }
  });
  document.getElementById("filterSave").addEventListener("click", saveFilter);
}
return {getState, setDraft, renderFilterList, addFilterItem, renderFilterTypes, renderFilterXPostTypes, renderFilterBilibiliPostTypes, syncFilterTranslationInputs, prepareFilterModal, initFilterControls};
}
