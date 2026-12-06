function createRegisteredItemPicker({FG_DISCORD, FG_X, FG_BILIBILI, FG_YOUTUBE, FG_QQ, removeFgMember, getSettings, getWorkspaceEpoch, groupInActiveQQBotWorkspace, identityName, bilibiliSourceId, youtubeSourceId, xSourceKey, xSourceProfileUrl, youtubeChannelUrl, getActiveFg, showAlert, showConfirmSelect, toggleFgMember, saveAndReload, SVG_TRASH, editGroupDetails, hideConfirm, showConfirmDlg}) {
function fgCandidate(kind) {
  // kind → 已注册实体列表 / 条目 id / 展示文案（各转发组共用）
  if (kind === "group") {
    return {
      all: getSettings().qq_group_openids.filter(groupInActiveQQBotWorkspace),
      idOf: function (g) { return String(g.openid); },
      labelOf: function (g) {
        const gname = g.name || g.remark || identityName("groups", g.openid) || "";
        return (gname + " " + g.openid).trim();
      },
    };
  }
  if (kind === "chan") {
    return {
      all: getSettings().discord_channels,
      idOf: function (c) { return String(c.id); },
      labelOf: function (c) { return ((c.name || "") + " " + c.id).trim(); },
    };
  }
  if (kind === "biliSource") {
    return {
      all: getSettings().bilibili_sources || [],
      idOf: function (source) {
        return String(source.id || bilibiliSourceId(source.kind || "up", source.value || ""));
      },
      labelOf: function (source) {
        const kindText = source.kind === "up" ? "UP主" : source.kind === "tag" ? "标签" : "关键词";
        return ((source.value || "") + " · " + kindText).trim();
      },
    };
  }
  if (kind === "youtubeSource") {
    return {
      all: getSettings().youtube_sources || [],
      idOf: function (source) {
        return String(source.id || youtubeSourceId(source.value));
      },
      labelOf: function (source) {
        return ((source.name || source.value || "") + (source.name && source.value ? " · " + source.value : "")).trim();
      },
    };
  }
  // source（X 转发账号）：组内以 key（去 @ handle）为标识
  return {
    all: getSettings().x_rss_sources,
    idOf: function (s) { return xSourceKey(s.source); },
    labelOf: function (s) {
      const handle = xSourceKey(s.source);
      return ((s.name || handle) + " @" + handle).trim();
    },
  };
}
function openFgAddPicker(ctx, kind) {
  const epoch = getWorkspaceEpoch();
  // 「从已注册项新增」：从全局已注册实体中选择加入当前转发组
  const fg = getActiveFg(ctx);
  if (!fg) return;
  const field = ctx.memberField[kind] || ctx.memberField.source;
  const cand = fgCandidate(kind);
  const memberSet = {};
  (fg[field] || []).forEach(function (id) { memberSet[String(id)] = true; });
  const candidates = cand.all.filter(function (item) {
    return !memberSet[cand.idOf(item)];
  });
  if (!candidates.length) {
    showAlert(
      window.wrelayT("从已注册项新增"),
      window.wrelayT("暂无可添加的项目"),
      {emptyState: true}
    );
    return;
  }
  showConfirmSelect(
    "从已注册项新增",
    candidates,
    cand.labelOf,
    async function (selected) {
      if (epoch !== getWorkspaceEpoch()) return;
      selected.forEach(function (item) {
        toggleFgMember(fg, cand.idOf(item), field, true);
      });
      await saveAndReload();
    },
    {
      defaultChecked: false,
      cardRows: true,
      detailFn: function (item) {
        if (kind === "chan") return String(item.id || "");
        if (kind === "group") return String(item.openid || "");
        if (kind === "source") return "@" + xSourceKey(item.source);
        return "";
      },
      rowDeleteIcon: SVG_TRASH,
      onRowEdit: kind === "group" ? function (item) { if (epoch === getWorkspaceEpoch()) editGroupDetails(item); } : null,
      labelLinkFn: kind === "source"
        ? function (item) { return xSourceProfileUrl(item.source); }
        : kind === "youtubeSource"
          ? function (item) { return youtubeChannelUrl(item.value); }
          : null,
      onRowDelete: function (item) {
        if (epoch !== getWorkspaceEpoch()) return;
        deleteRegisteredItem(kind, item, function () { openFgAddPicker(ctx, kind); });
      },
    }
  );
}

// 白名单「＋ 新增」：从已注册用户中选择加入白名单（勾选 = 放行 enabled）
function openUserAddPicker() {
  const epoch = getWorkspaceEpoch();
  const candidates = (getSettings().qq_user_openids || []).filter(function (u) { return u.enabled !== true; });
  if (!candidates.length) {
    showAlert(window.wrelayT("从已注册项新增"), window.wrelayT("暂无可添加的用户"), {emptyState: true});
    return;
  }
  showConfirmSelect(
    "从已注册项新增",
    candidates,
    function (u) {
      const uname = u.name || u.remark || identityName("users", u.openid) || "";
      return (uname + " " + u.openid).trim();
    },
    async function (selected) {
      if (epoch !== getWorkspaceEpoch()) return;
      selected.forEach(function (u) { u.enabled = true; });
      await saveAndReload();
    },
    {
      defaultChecked: false,
      cardRows: true,
      detailFn: function (u) { return String(u.openid || ""); },
      onRowDelete: function (u) { if (epoch === getWorkspaceEpoch()) deleteRegisteredItem("user", u); },
    }
  );
}

// 「从已注册项新增」窗口行尾垃圾桶：删除该条目的注册记录（从全局实体列表移除；
// 保存时面板 _normalize_forwarding_groups 会剔除它在各转发组中的悬空引用）。
// 与表格行内"删除"（仅移出当前转发组、保留全局实体）严格区分。删除后需重新走
// 注册流程（重新扫描 / 重新注册审核）才能再次加入转发组或白名单。
function deleteRegisteredItem(kind, item, reopenPicker) {
  const epoch = getWorkspaceEpoch();
  const isGroup = kind === "group";
  const isChan = kind === "chan";
  const isSource = kind === "source";
  const isBilibiliSource = kind === "biliSource";
  const isYoutubeSource = kind === "youtubeSource";
  const id = String(
    isChan ? item.id
      : isSource ? xSourceKey(item.source)
        : isBilibiliSource ? (item.id || bilibiliSourceId(item.kind || "up", item.value || ""))
          : isYoutubeSource ? (item.id || youtubeSourceId(item.value))
            : item.openid
  );
  const name = isGroup
    ? (item.name || item.remark || identityName("groups", item.openid) || "")
    : isChan
      ? (item.name || "")
      : isSource
        ? (item.name || xSourceKey(item.source) || "")
        : isBilibiliSource
          ? (item.value || "")
          : isYoutubeSource
            ? (item.name || item.value || "")
            : (item.name || item.remark || identityName("users", item.openid) || "");
  const label = ((name || "") + " " + id).trim();
  const kindName = isGroup ? "群" : isChan ? "频道" : isSource || isBilibiliSource || isYoutubeSource ? "来源" : "用户";
  hideConfirm();
  showConfirmDlg(window.wrelayT("删除注册记录"),
    window.wrelayT("确定删除「") + label + window.wrelayT("」的注册记录？\n删除后将从已注册列表移除，并从所属转发组中移出；如需使用请重新注册。"),
    async function () {
      if (epoch !== getWorkspaceEpoch()) return;
      if (isGroup) {
        const idx = getSettings().qq_group_openids.findIndex(function (o) { return String(o.openid) === id; });
        if (idx >= 0) getSettings().qq_group_openids.splice(idx, 1);
      } else if (isChan) {
        const idx = getSettings().discord_channels.findIndex(function (o) { return String(o.id) === id; });
        if (idx >= 0) getSettings().discord_channels.splice(idx, 1);
      } else if (isSource) {
        const idx = getSettings().x_rss_sources.findIndex(function (o) { return xSourceKey(o.source) === id; });
        if (idx >= 0) getSettings().x_rss_sources.splice(idx, 1);
      } else if (isBilibiliSource) {
        const idx = (getSettings().bilibili_sources || []).findIndex(function (o) {
          return String(o.id || bilibiliSourceId(o.kind || "up", o.value || "")) === id;
        });
        if (idx >= 0) getSettings().bilibili_sources.splice(idx, 1);
      } else if (isYoutubeSource) {
        const idx = (getSettings().youtube_sources || []).findIndex(function (o) {
          return String(o.id || youtubeSourceId(o.value)) === id;
        });
        if (idx >= 0) getSettings().youtube_sources.splice(idx, 1);
      } else {
        const idx = getSettings().qq_user_openids.findIndex(function (o) { return String(o.openid) === id; });
        if (idx >= 0) getSettings().qq_user_openids.splice(idx, 1);
      }
      await saveAndReload();
      // 删除后重开选择窗口：默认回到原页面自己的「从已注册项新增」
      if (reopenPicker) reopenPicker();
      else if (kind === "user") openUserAddPicker();
    }, "删除");
}
const addActions = {
  btnAddXFgSource: [FG_X, "source"], btnAddXFgGroup: [FG_X, "group"],
  btnAddBilibiliFgSource: [FG_BILIBILI, "biliSource"], btnAddBilibiliFgGroup: [FG_BILIBILI, "group"],
  btnAddYoutubeFgSource: [FG_YOUTUBE, "youtubeSource"], btnAddYoutubeFgGroup: [FG_YOUTUBE, "group"],
  btnAddQQFgGroup: [FG_QQ, "group"], btnAddFgChan: [FG_DISCORD, "chan"], btnAddFgGroup: [FG_DISCORD, "group"],
};
const removeActions = {
  xFgSourceRemove: [FG_X, "sources"], xFgGroupRemove: [FG_X, "groups"],
  biliFgSourceRemove: [FG_BILIBILI, "sources"], biliFgGroupRemove: [FG_BILIBILI, "groups"],
  youtubeFgSourceRemove: [FG_YOUTUBE, "sources"], youtubeFgGroupRemove: [FG_YOUTUBE, "groups"],
  qqFgGroupRemove: [FG_QQ, "groups"], fgGroupRemove: [FG_DISCORD, "groups"], fgChanRemove: [FG_DISCORD, "channels"],
};
function canHandleMemberAction(button) {
  return Object.hasOwn(addActions, button.id) || Object.hasOwn(removeActions, button.dataset.kind) || button.id === "btnAddXUser" || button.id === "btnAddUser";
}
function handleMemberAction(button) {
  if (button.id === "btnAddXUser" || button.id === "btnAddUser") return openUserAddPicker();
  if (Object.hasOwn(addActions, button.id)) return openFgAddPicker(...addActions[button.id]);
  if (Object.hasOwn(removeActions, button.dataset.kind)) return removeFgMember(removeActions[button.dataset.kind][0], button.dataset.id, removeActions[button.dataset.kind][1]);
}
return {openFgAddPicker, openUserAddPicker, canHandleMemberAction, handleMemberAction};
}
