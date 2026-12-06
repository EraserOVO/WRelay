function createDiscordTables({getSettings, getChannelNames, renderFgTabs, getActiveFg, FG_DISCORD, groupInActiveQQBotWorkspace, identityName, fgTargetEnabled, discordChannelUrl, channelFilterActive, renderIdCell, syncHeaderAll, escapeHtml, SVG_GRIP, SVG_FUNNEL, SVG_PEN, SVG_TRASH}) {
function renderDiscordTables() {
  const settings = getSettings();
  const channelNames = getChannelNames();
  renderFgTabs(FG_DISCORD);
  const activeFg = getActiveFg(FG_DISCORD);
  const gb = document.getElementById("groupBody");
  gb.innerHTML = "";
  // 只渲染当前转发组的成员；「启用/测试」仍是全局实体状态
  const memberGrps = {};
  if (activeFg) {
    (activeFg.groups || []).forEach(function (o) { memberGrps[String(o)] = true; });
  }
  const grpRows = settings.qq_group_openids.filter(function (g) {
    return memberGrps[String(g.openid)] && groupInActiveQQBotWorkspace(g);
  });
  if (!grpRows.length) {
    gb.innerHTML = window.wrelayMarkup('<tr class="fgempty-row"><td colspan="6" class="fgempty-msg">还未新增群，点击下方「新增」按钮来新增第一个群吧！</td></tr>');
  }
  grpRows.forEach((g) => {
    const tr = document.createElement("tr");
    tr.setAttribute("data-id", String(g.openid));
    const gi = settings.qq_group_openids.indexOf(g);
    // 名称/账号：注册审核通过时写入（无注册信息的手动条目为空），
    // 名称缺省时回退显示身份库自动识别的群名
    const gname = g.name || identityName("groups", g.openid) || "";
    const gacc = g.qq_id || "";
    tr.innerHTML =
      window.wrelayMarkup('<td class="drag-handle" title="拖拽排序">') + SVG_GRIP + '</td>' +
      '<td style="text-align:center"><input type="checkbox" data-kind="forwardGroupTarget" data-fg="discord" data-openid="' + escapeHtml(String(g.openid)) + '"' + (fgTargetEnabled(activeFg, g.openid) ? " checked" : "") + '></td>' +
      '<td>' +
        (gname ? '<div style="color:var(--fg);font-size:12px;word-break:break-all;">' + escapeHtml(gname) + '</div>' : '') +
      '</td>' +
      '<td style="font-size:12px;">' + escapeHtml(gacc) + '</td>' +
      '<td>' + renderIdCell(g.openid) + '</td>' +
      '<td style="text-align:right"><div class="table-actions">' + window.wrelayMarkup('<button class="sec rowicon" data-kind="groupEdit" data-id="' + escapeHtml(String(g.openid)) + '" title="编辑" aria-label="编辑">') + SVG_PEN + window.wrelayMarkup('</button><button class="danger rowicon" title="删除" aria-label="删除" data-kind="fgGroupRemove" data-id="' + escapeHtml(String(g.openid)) + '">') + SVG_TRASH + window.wrelayMarkup('</button></div></td>');
    gb.appendChild(tr);
  });
  const cb = document.getElementById("chanBody");
  cb.innerHTML = "";
  // 只渲染当前转发组的成员
  const memberChans = {};
  if (activeFg) {
    (activeFg.channels || []).forEach(function (id) { memberChans[String(id)] = true; });
  }
  const chanRows = settings.discord_channels.filter(function (c) { return memberChans[String(c.id)]; });
  if (!chanRows.length) {
    cb.innerHTML =
      window.wrelayMarkup('<tr class="fgempty-row"><td colspan="6" class="fgempty-msg">还未新增频道，点击下方「新增」按钮来新增第一个频道吧！</td></tr>');
  }
  chanRows.forEach((c) => {
    const tr = document.createElement("tr");
    tr.setAttribute("data-id", String(c.id));
    const gi = settings.discord_channels.indexOf(c);
    const realName = channelNames[c.id] || c.name || String(c.id);
    const channelUrl = discordChannelUrl(c.id);
    const realNameHtml = channelUrl
      ? '<a class="source-link discord-channel-link" href="' + escapeHtml(channelUrl) + '" target="_blank" rel="noopener noreferrer" title="打开 Discord 频道">' + escapeHtml(realName) + '</a>'
      : escapeHtml(realName);
    tr.innerHTML =
      window.wrelayMarkup('<td class="drag-handle" title="拖拽排序">') + SVG_GRIP + '</td>' +
      '<td style="text-align:center"><input type="checkbox" data-kind="chan" data-i="' + gi + '"' + (c.enabled ? " checked" : "") + '></td>' +
      '<td><span class="chan-name-text">' + escapeHtml(c.name || "") + '</span></td>' +
      '<td class="discord-channel-real-name">' + (realName ? realNameHtml : '') + '</td>' +
      '<td>' + renderIdCell(c.id) + '</td>' +
      '<td><div class="table-actions">' +
        window.wrelayMarkup('<button class="sec rowicon' + (channelFilterActive(c) ? ' filter-active' : '') + '" title="筛选" aria-label="筛选" data-kind="chanFilter">') + SVG_FUNNEL + window.wrelayMarkup('</button>') +
        window.wrelayMarkup('<button class="sec rowicon" title="编辑" aria-label="编辑" data-kind="chanEdit">') + SVG_PEN + '</button>' +
        window.wrelayMarkup('<button class="danger rowicon" title="删除" aria-label="删除" data-kind="fgChanRemove" data-id="' + escapeHtml(String(c.id)) + '">') + SVG_TRASH + window.wrelayMarkup('</button>') +
      '</div></td>';
    cb.appendChild(tr);
  });
  const ub = document.getElementById("userBody");
  if (ub) {
    ub.innerHTML = "";
    if (!(settings.qq_user_openids || []).length) {
      ub.innerHTML = window.wrelayMarkup('<tr class="fgempty-row"><td colspan="6" class="fgempty-msg">还未新增账号，点击下方「新增」按钮来新增第一个账号吧！</td></tr>');
    }
    (settings.qq_user_openids || []).forEach((u) => {
      const ui = settings.qq_user_openids.indexOf(u);   // 原始索引：增删改仍按 settings 数组定位
      const tr = document.createElement("tr");
      tr.setAttribute("data-id", String(u.openid));
      // 名称/账号：注册审核通过时写入（无注册信息的手动条目为空），
      // 名称缺省时回退显示身份库自动识别的昵称
      const uname = u.name || identityName("users", u.openid) || "";
      const uacc = u.qq_id || "";
      tr.innerHTML =
        window.wrelayMarkup('<td class="drag-handle" title="拖拽排序">') + SVG_GRIP + '</td>' +
        '<td style="text-align:center"><input type="checkbox" data-kind="user" data-i="' + ui + '"' + (u.enabled ? " checked" : "") + '></td>' +
        '<td>' +
          (uname ? '<div style="color:var(--fg);font-size:12px;word-break:break-all;">' + escapeHtml(uname) + '</div>' : '') +
        '</td>' +
        '<td style="font-size:12px;">' + escapeHtml(uacc) + '</td>' +
      '<td>' + renderIdCell(u.openid) + '</td>' +
      '<td><div class="table-actions">' +
        window.wrelayMarkup('<button class="sec rowicon" title="编辑" aria-label="编辑" data-kind="userEdit">') + SVG_PEN + '</button>' +
        window.wrelayMarkup('<button class="danger rowicon" title="删除" aria-label="删除" data-kind="userDel">') + SVG_TRASH + '</button>' +
        '</div></td>';
      ub.appendChild(tr);
    });
  }
  // 表头全选框状态仅反映「当前转发组」实际显示的成员（而非全部全局实体），
  // 避免隐藏的非本组成员导致半选误判：全部→勾选，全不→取消，部分→半选，无成员→两者均 false
  syncHeaderAll("groupAllEnabled", grpRows.map(function (group) { return {enabled: fgTargetEnabled(activeFg, group.openid)}; }), "enabled");
  syncHeaderAll("chanAllEnabled", chanRows, "enabled");
  syncHeaderAll("userAllEnabled", settings.qq_user_openids || [], "enabled");
 }
return {renderDiscordTables};
}
