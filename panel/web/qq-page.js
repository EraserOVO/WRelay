function createQQPage({getSettings, renderFgTabs, getActiveFg, FG_QQ, groupInActiveQQBotWorkspace, identityName, fgTargetEnabled, renderIdCell, syncHeaderAll, escapeHtml, SVG_GRIP, SVG_PEN, SVG_TRASH}) {
function renderQQPage() {
  const settings = getSettings();
  const groupBody = document.getElementById("qqFgGroupBody");
  if (!groupBody || !settings) return;
  renderFgTabs(FG_QQ);
  const qfg = getActiveFg(FG_QQ);
  const allGroups = settings.qq_group_openids || [];
  const memberGroups = {};
  if (qfg) {
    (qfg.groups || []).forEach(function (openid) { memberGroups[String(openid)] = true; });
  }
  const groupRows = allGroups.filter(function (group) {
    return memberGroups[String(group.openid)] && groupInActiveQQBotWorkspace(group);
  });
  groupBody.innerHTML = "";
  if (!groupRows.length) {
    groupBody.innerHTML = window.wrelayMarkup('<tr class="fgempty-row"><td colspan="6" class="fgempty-msg">还未新增群，点击下方「＋ 新增」来新增第一个群吧！</td></tr>');
  }
  groupRows.forEach(function (group) {
    const index = allGroups.indexOf(group);
    const name = group.name || identityName("groups", group.openid) || "";
    const account = group.qq_id || "";
    const tr = document.createElement("tr");
    tr.setAttribute("data-id", String(group.openid));
    tr.innerHTML =
      window.wrelayMarkup('<td class="drag-handle" title="拖拽排序">') + SVG_GRIP + '</td>' +
      '<td style="text-align:center"><input type="checkbox" data-kind="forwardGroupTarget" data-fg="qq" data-openid="' + escapeHtml(String(group.openid)) + '"' + (fgTargetEnabled(qfg, group.openid) ? " checked" : "") + '></td>' +
      '<td>' + (name ? '<div style="color:var(--fg);font-size:12px;word-break:break-all;">' + escapeHtml(name) + '</div>' : '') + '</td>' +
      '<td style="font-size:12px;">' + escapeHtml(account) + '</td>' +
      '<td>' + renderIdCell(group.openid) + '</td>' +
      '<td style="text-align:right"><div class="table-actions">' + window.wrelayMarkup('<button class="sec rowicon" data-kind="groupEdit" data-id="' + escapeHtml(String(group.openid)) + '" title="编辑" aria-label="编辑">') + SVG_PEN + window.wrelayMarkup('</button><button class="danger rowicon" data-kind="qqFgGroupRemove" data-id="' + escapeHtml(String(group.openid)) + '" title="删除" aria-label="删除">') + SVG_TRASH + window.wrelayMarkup('</button></div></td>');
    groupBody.appendChild(tr);
  });
  syncHeaderAll("qqGroupAllEnabled", groupRows.map(function (group) { return {enabled: fgTargetEnabled(qfg, group.openid)}; }), "enabled");
}

return {renderQQPage};
}
