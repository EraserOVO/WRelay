function createFilterModel() {
const FILTER_MESSAGE_TYPES = ["文字", "图片", "语音", "文件", "链接", "表情"];
const FILTER_X_POST_TYPES = ["原创", "转发", "引用"];
const FILTER_BILIBILI_POST_TYPES = ["视频", "专栏", "动态"];

// 各链路实际支持的消息类型（与 plugins/filter.py 的常量保持一致）。
// Discord 六类齐备；X 为文字/图片/视频；Bilibili 为文字/图片/链接/视频。
// 消息类型只渲染该链路支持的项：不支持的类型不出现，用户看不到也点不到。
// 「视频」是 X/Bilibili 的规范类型名（早期与 Discord 共用「文件」，读取时自动迁移）。
const FILTER_SUPPORTED_MESSAGE_TYPES = {
  channel: FILTER_MESSAGE_TYPES,
  relay: FILTER_MESSAGE_TYPES,
  xsource: ["文字", "图片", "视频"],
  bsource: ["文字", "图片", "链接", "视频"],
  youtubeSource: ["文字", "图片", "链接"],
  xrelay: ["文字", "图片", "视频"],
  birelay: ["文字", "图片", "链接", "视频"],
  steamrelay: ["文字", "图片", "链接"],
};

// 旧配置里 X/Bilibili 的「文件」= 现在的「视频」，加载时迁移，避免打开弹窗
// 显示出一个已选中的无效项。
const FILTER_MESSAGE_TYPE_LEGACY = { "文件": "视频" };

// 当前 scope 支持的消息类型；Bilibili 标签/关键词 source 的投稿集合只有视频，
// 但消息组件筛选仍保持独立（文字/封面/链接/视频可以分别控制）。
function supportedFilterTypes(scope, config) {
  if (scope === "bsource" && String((config || {}).kind || "up") !== "up") {
    return ["文字", "图片", "链接", "视频"];
  }
  return FILTER_SUPPORTED_MESSAGE_TYPES[scope] || FILTER_MESSAGE_TYPES;
}

function selectedFilterMessageTypes(config, scope) {
  const supported = supportedFilterTypes(scope, config);
  const values = config && config.filter_message_types;
  if (!Array.isArray(values)) return supported.slice();
  if (!values.length) return [];
  const migrated = values.map(function (type) {
    return supported.indexOf("视频") >= 0 && type === "文件" ? "视频" : type;
  });
  const selected = supported.filter(function (type) {
    return migrated.indexOf(type) >= 0;
  });
  return selected.length ? selected : supported.slice();
}

function createFilterDraft(config, scope) {
  const c = config || {};
  const kind = String(c.kind || "up");
  let bilibiliPostTypes = Array.isArray(c.filter_bilibili_post_types)
    ? c.filter_bilibili_post_types.filter(function (type) { return FILTER_BILIBILI_POST_TYPES.includes(type); })
    : ["视频"];
  if (!bilibiliPostTypes.length || kind !== "up") bilibiliPostTypes = ["视频"];
  return {
    usernames: (c.filter_usernames || []).slice(),
    keywords: (c.filter_keywords || []).slice(),
    messageTypes: selectedFilterMessageTypes(c, scope),
    xPostTypes: Array.isArray(c.filter_post_types) ? c.filter_post_types.slice() : FILTER_X_POST_TYPES.slice(),
    bilibiliPostTypes,
    bilibiliSourceKind: kind,
  };
}

function filterConfigActive(c, includeAudience, supported, scope) {
  c = c || {};
  if (["xsource", "xrelay"].includes(scope) && c.include_quote_media === true) return true;
  if (includeAudience !== false) {
    if ((c.filter_usernames || []).length) return true;
    if ((c.filter_keywords || []).length) return true;
  }
  const base = supported || FILTER_MESSAGE_TYPES;
  if (Array.isArray(c.filter_message_types)) {
    const actualTypes = supportedFilterTypes(scope, c);
    const selected = selectedFilterMessageTypes(c, scope);
    const explicit = c.filter_message_types.length === 0 || c.filter_message_types.some(function (type) { return String(type).trim(); });
    // 只含不支持的旧值时后端按未筛选处理，不点亮漏斗；显式空列表是全关筛选，应点亮。
    if (explicit && selected.length < actualTypes.length) return true;
  }
  const x = c.filter_post_types;
  return Array.isArray(x) && x.length > 0 && x.length < FILTER_X_POST_TYPES.length;
}

function sourceTranslationActive(source) {
  return source.translation_enabled === true || source.translation_append_original === false || source.translation_show_datetime === true;
}
function sourceFilterActive(source, scope, includeAudience) {
  if (!source) return false;
  const supported = FILTER_SUPPORTED_MESSAGE_TYPES[scope] || FILTER_MESSAGE_TYPES;
  if (sourceTranslationActive(source)) return true;
  if (filterConfigActive(source, includeAudience !== false, supported, scope)) return true;
  if (scope === "xsource") {
    const types = source.filter_post_types;
    return Array.isArray(types) && types.length > 0 && types.length < FILTER_X_POST_TYPES.length;
  }
  if (scope === "bsource") {
    const supportedPosts = source.kind === "up" ? FILTER_BILIBILI_POST_TYPES : ["视频"];
    const posts = Array.isArray(source.filter_bilibili_post_types)
      ? source.filter_bilibili_post_types.filter(function (type) { return supportedPosts.indexOf(type) >= 0; })
      : supportedPosts;
    return posts.length < supportedPosts.length;
  }
  return false;
}
function channelFilterActive(channel) { return !!channel && (sourceTranslationActive(channel) || filterConfigActive(channel)); }
return {FILTER_MESSAGE_TYPES, FILTER_X_POST_TYPES, FILTER_BILIBILI_POST_TYPES, FILTER_SUPPORTED_MESSAGE_TYPES, FILTER_MESSAGE_TYPE_LEGACY, supportedFilterTypes, selectedFilterMessageTypes, createFilterDraft, filterConfigActive, sourceFilterActive, channelFilterActive};
}
