function createXPage({getSettings, renderFgTabs, getActiveFg, FG_X, orderedForwardingGroupItems, xSourceKey, xSourceProfileUrl, xSourceFilterActive, syncHeaderAll, groupInActiveQQBotWorkspace, identityName, fgTargetEnabled, renderIdCell, escapeHtml, SVG_GRIP, SVG_FUNNEL, SVG_PEN, SVG_TRASH}) {
function renderXPage() {
  const settings = getSettings();
  const srcBody = document.getElementById("xSourceBody");
  if (!srcBody || !settings) return;
  renderFgTabs(FG_X);
  const xfg = getActiveFg(FG_X);

  // X 转发账号：只渲染当前 X 转发组的账号成员；「启用」仍是全局注册源状态
  const allSources = Array.isArray(settings.x_rss_sources) ? settings.x_rss_sources : [];
  srcBody.innerHTML = "";
  const srcRows = orderedForwardingGroupItems(
    xfg && xfg.sources, allSources, function (source) { return xSourceKey(source.source); }
  );
  if (!srcRows.length) {
    srcBody.innerHTML = window.wrelayMarkup('<tr class="fgempty-row"><td colspan="5" class="fgempty-msg">还未新增来源，点击下方「＋ 新增」从已注册来源中加入，或先「注册新源」。</td></tr>');
  }
  srcRows.forEach((s) => {
    const i = allSources.indexOf(s);
    const handle = xSourceKey(s.source);
    const name = s.name || handle;
    const profileUrl = xSourceProfileUrl(s.source);
    const tr = document.createElement("tr");
    tr.setAttribute("data-id", handle);
    tr.innerHTML =
      window.wrelayMarkup('<td class="drag-handle" title="拖拽排序">') + SVG_GRIP + '</td>' +
      '<td style="text-align:center"><input type="checkbox" data-kind="xSource" data-i="' + i + '"' + (s.enabled ? " checked" : "") + '></td>' +
      '<td><span class="chan-name-text">' + escapeHtml(name) + '</span></td>' +
      '<td class="mono">' +
        (profileUrl
          ? '<a class="source-link x-account-link" href="' + escapeHtml(profileUrl) + '" target="_blank" rel="noopener noreferrer" title="打开 X 主页">@' + escapeHtml(handle) + '</a>'
          : '@' + escapeHtml(handle)) +
      '</td>' +
      '<td style="text-align:right"><div class="table-actions">' +
        window.wrelayMarkup('<button class="sec rowicon' + (xSourceFilterActive(s) ? ' filter-active' : '') + '" title="筛选" aria-label="筛选" data-kind="xSourceFilter">') + SVG_FUNNEL + window.wrelayMarkup('</button>') +
        window.wrelayMarkup('<button class="sec rowicon" title="编辑" aria-label="编辑" data-kind="xSourceEdit">') + SVG_PEN + '</button>' +
        window.wrelayMarkup('<button class="danger rowicon" data-kind="xFgSourceRemove" data-id="' + escapeHtml(handle) + '" title="删除" aria-label="删除">') + SVG_TRASH + window.wrelayMarkup('</button></div></td>');
    srcBody.appendChild(tr);
  });
  // 表头全选框状态反映当前组成员，勾选/取消只作用于当前 X 转发组来源
  syncHeaderAll("xSourceAllEnabled", srcRows, "enabled");

  // QQ 接收群：只渲染当前 X 转发组的群成员；「启用」仍是全局群状态
  const xgBody = document.getElementById("xXGroupBody");
  const allGroups = settings.qq_group_openids || [];
  xgBody.innerHTML = "";
  const grpRows = orderedForwardingGroupItems(
    xfg && xfg.groups, allGroups, function (group) { return group.openid; }, groupInActiveQQBotWorkspace
  );
  if (!grpRows.length) {
    xgBody.innerHTML = window.wrelayMarkup('<tr class="fgempty-row"><td colspan="6" class="fgempty-msg">还未新增群，点击下方「＋ 新增」来新增第一个群吧！</td></tr>');
  }
  grpRows.forEach((g) => {
    const gi = allGroups.indexOf(g);
    const gname = g.name || identityName("groups", g.openid) || "";
    const gacc = g.qq_id || "";
    const tr = document.createElement("tr");
    tr.setAttribute("data-id", String(g.openid));
    tr.innerHTML =
      window.wrelayMarkup('<td class="drag-handle" title="拖拽排序">') + SVG_GRIP + '</td>' +
      '<td style="text-align:center"><input type="checkbox" data-kind="forwardGroupTarget" data-fg="x" data-openid="' + escapeHtml(String(g.openid)) + '"' + (fgTargetEnabled(xfg, g.openid) ? " checked" : "") + '></td>' +
      '<td>' +
        (gname ? '<div style="color:var(--fg);font-size:12px;word-break:break-all;">' + escapeHtml(gname) + '</div>' : '') +
        (g.enabled !== true ? window.wrelayMarkup('<small class="help-text">全局接收未启用</small>') : '') +
      '</td>' +
      '<td style="font-size:12px;">' + escapeHtml(gacc) + '</td>' +
      '<td>' + renderIdCell(g.openid) + '</td>' +
      '<td style="text-align:right"><div class="table-actions">' + window.wrelayMarkup('<button class="sec rowicon" data-kind="groupEdit" data-id="' + escapeHtml(String(g.openid)) + '" title="编辑" aria-label="编辑">') + SVG_PEN + window.wrelayMarkup('</button><button class="danger rowicon" data-kind="xFgGroupRemove" data-id="' + escapeHtml(String(g.openid)) + '" title="删除" aria-label="删除">') + SVG_TRASH + window.wrelayMarkup('</button></div></td>');
    xgBody.appendChild(tr);
  });
  syncHeaderAll("xGroupAllEnabled", grpRows.map(function (group) { return {enabled: fgTargetEnabled(xfg, group.openid)}; }), "enabled");

  // 白名单：全局数据（settings.qq_user_openids），与 Discord → QQ 页
  // 共用同一份 settings 数组，任一页修改经 saveAndReload 后两边同步重渲染
  const xb = document.getElementById("xUserBody");
  if (xb) {
    xb.innerHTML = "";
    if (!(settings.qq_user_openids || []).length) {
      xb.innerHTML = window.wrelayMarkup('<tr class="fgempty-row"><td colspan="6" class="fgempty-msg">还未新增账号，点击下方「新增」按钮来新增第一个账号吧！</td></tr>');
    }
    (settings.qq_user_openids || []).forEach((u) => {
      const ui = settings.qq_user_openids.indexOf(u);   // 原始索引：增删改仍按 settings 数组定位
      const tr = document.createElement("tr");
      tr.setAttribute("data-id", String(u.openid));
      const uname = u.name || identityName("users", u.openid) || "";
      const uacc = u.qq_id || "";
      tr.innerHTML =
        window.wrelayMarkup('<td class="drag-handle" title="拖拽排序">') + SVG_GRIP + '</td>' +
        '<td style="text-align:center"><input type="checkbox" data-kind="xUser" data-i="' + ui + '"' + (u.enabled ? " checked" : "") + '></td>' +
        '<td>' +
          (uname ? '<div style="color:var(--fg);font-size:12px;word-break:break-all;">' + escapeHtml(uname) + '</div>' : '') +
        '</td>' +
        '<td style="font-size:12px;">' + escapeHtml(uacc) + '</td>' +
        '<td>' + renderIdCell(u.openid) + '</td>' +
        window.wrelayMarkup('<td style="text-align:right"><div class="table-actions"><button class="sec rowicon" data-kind="userEdit" title="编辑" aria-label="编辑">') + SVG_PEN + window.wrelayMarkup('</button><button class="danger rowicon" data-kind="xUserDel" title="删除" aria-label="删除">') + SVG_TRASH + '</button></div></td>';
      xb.appendChild(tr);
    });
    syncHeaderAll("xUserAllEnabled", settings.qq_user_openids || [], "enabled");
  }

  // X RSS 状态卡片的「运行中徽章 + 运行行」由 refreshXStatus 轻量轮询独立刷新；
  // 这里只同步两个配置输入框（正在编辑的输入框不覆盖）
  const baseInput = document.getElementById("xRsshubBase");
  if (baseInput && document.activeElement !== baseInput) {
    baseInput.value = settings.x_rsshub_base || "";
  }
  const intervalInput = document.getElementById("xPollInterval");
  if (intervalInput && document.activeElement !== intervalInput) {
    const v = Number(settings.x_rss_poll_interval);
    intervalInput.value = v > 0 ? v : 300;
  }
}

return {renderXPage};
}
