function createFilterSave({getState, getWorkspaceEpoch, MANUAL_RELAY_SCOPE_META, FILTER_MESSAGE_TYPES, FILTER_X_POST_TYPES, supportedFilterTypes, filterSupportedTypes, findSourceById, showAlert, closeFilterModal, saveAndReload}) {
function saveSourceMessageTypes(source, scope, filterMessageTypes) {
  const supported = supportedFilterTypes(scope, source);
  const selected = filterMessageTypes.filter(function (type) {
    return supported.indexOf(type) >= 0;
  });
  if (selected.length < supported.length) {
    source.filter_message_types = selected;
  } else {
    delete source.filter_message_types;
  }
}

async function saveFilter() {
  const {settings, filterEditScope, filterManualTarget, filterSourceTarget, filterMessageTypes, filterKeywords, filterUsernames, filterXPostTypes, filterBilibiliPostTypes} = getState();
  let undo = null;
  const originalSettings = settings;
  const epoch = getWorkspaceEpoch();
  if (MANUAL_RELAY_SCOPE_META[filterEditScope]) {
    const user = filterManualTarget && (settings.qq_user_openids || []).find(item => String(item.openid) === filterManualTarget.id);
    if (!user || filterManualTarget.epoch !== getWorkspaceEpoch()) {
      showAlert(window.wrelayT("保存失败"), window.wrelayT("用户或账号已变化，请重新打开内容筛选。"));
      return;
    }
    const key = MANUAL_RELAY_SCOPE_META[filterEditScope].key;
    const existed = Object.hasOwn(user, key);
    const previous = user[key];
    undo = () => { if (existed) user[key] = previous; else delete user[key]; };
    // 只保存该链路支持的类型。全选（= 不过滤）时同样落盘为完整支持集，
    // 而不是删除字段：X/Bilibili 的支持集与 Discord 六类型不同，删除字段
    // 会被读成"全部六类启用"，与面板显示不一致。
    const supported = filterSupportedTypes();
    user[key] = {
      ...(previous && Object.hasOwn(previous, "filter_show_link_qr") ? {filter_show_link_qr: previous.filter_show_link_qr} : {}),
      filter_message_types: filterMessageTypes.filter(function (t) {
        return supported.indexOf(t) >= 0;
      }),
    };
    if (filterEditScope === "xrelay") user[key].include_quote_media = document.getElementById("filterXQuoteMedia").checked;
  } else {
    if (!filterSourceTarget || filterSourceTarget.epoch !== getWorkspaceEpoch()) return;
    const c = findSourceById(filterEditScope, filterSourceTarget.id);
    if (!c) {
      showAlert(window.wrelayT("保存失败"), window.wrelayT("该来源已变化，请重新打开内容筛选。"));
      return;
    }
    const fields = ["filter_show_link_qr", "translation_enabled", "translation_append_original", "translation_show_datetime", "include_quote_media", "filter_keywords", "filter_usernames", "filter_message_types", "filter_post_types", "filter_bilibili_post_types", "filter_tags", "filter_title_keywords", "filter_exclude_keywords", "filter_authors"];
    const previous = fields.map(key => ({key, exists: Object.hasOwn(c, key), value: c[key]}));
    undo = () => previous.forEach(({key, exists, value}) => { if (exists) c[key] = value; else delete c[key]; });
    c.translation_enabled = document.getElementById("filterTranslationEnabled").checked;
    c.translation_append_original = document.getElementById("filterTranslationAppendOriginal").checked;
    c.translation_show_datetime = document.getElementById("filterTranslationShowDatetime").checked;
    if (filterEditScope === "xsource") {
      c.include_quote_media = document.getElementById("filterXQuoteMedia").checked;
      c.filter_keywords = filterKeywords.slice();
      saveSourceMessageTypes(c, "xsource", filterMessageTypes);
      if (filterXPostTypes.length > 0 && filterXPostTypes.length < FILTER_X_POST_TYPES.length) {
        c.filter_post_types = filterXPostTypes.slice();
      } else {
        delete c.filter_post_types;
      }
    } else if (filterEditScope === "bsource") {
      c.filter_keywords = filterKeywords.slice();
      saveSourceMessageTypes(c, "bsource", filterMessageTypes);
      c.filter_bilibili_post_types = filterBilibiliPostTypes.slice();
      delete c.filter_tags;
      delete c.filter_title_keywords;
      delete c.filter_exclude_keywords;
      delete c.filter_authors;
    } else if (filterEditScope === "youtubeSource") {
      c.filter_keywords = filterKeywords.slice();
      saveSourceMessageTypes(c, "youtubeSource", filterMessageTypes);
    } else {
      c.filter_usernames = filterUsernames.slice();
      c.filter_keywords = filterKeywords.slice();
      // 全部启用 = 默认状态：不写字段（后端对缺省字段按全部启用处理），
      // 与老配置保持兼容；未全选时才落盘类型列表
      if (filterMessageTypes.length < FILTER_MESSAGE_TYPES.length) {
        c.filter_message_types = filterMessageTypes.slice();
      } else {
        delete c.filter_message_types;
      }
    }
  }
  closeFilterModal();
  let saved = false;
  try { saved = await saveAndReload(); }
  finally { if (!saved && undo && getWorkspaceEpoch() === epoch && getState().settings === originalSettings) undo(); }
}
return {saveFilter};
}
