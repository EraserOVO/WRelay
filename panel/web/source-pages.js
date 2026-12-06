function createSourcePages({getSettings, renderFgTabs, getActiveFg, FG_BILIBILI, FG_YOUTUBE, orderedForwardingGroupItems, bilibiliSourceId, bilibiliSourceUrl, bilibiliKindText, bilibiliSourceFilterActive, youtubeSourceId, youtubeChannelUrl, youtubeSourceFilterActive, syncHeaderAll, groupInActiveQQBotWorkspace, identityName, fgTargetEnabled, renderIdCell, renderDiscordForwardReaction, escapeHtml, SVG_GRIP, SVG_FUNNEL, SVG_PEN, SVG_TRASH}) {
function renderBilibiliPage() {
  const settings = getSettings();
  const sourceBody = document.getElementById("bilibiliSourceBody");
  if (!sourceBody || !settings) return;
  renderFgTabs(FG_BILIBILI);
  const fg = getActiveFg(FG_BILIBILI);
  const allSources = Array.isArray(settings.bilibili_sources) ? settings.bilibili_sources : [];
  const sourceRows = orderedForwardingGroupItems(
    fg && fg.sources, allSources,
    function (source) { return String(source.id || bilibiliSourceId(source.kind || "up", source.value || "")); }
  );
  sourceBody.innerHTML = "";
  if (!sourceRows.length) {
    sourceBody.innerHTML = window.wrelayMarkup('<tr class="fgempty-row"><td colspan="6" class="fgempty-msg">还未新增来源，请先「注册来源」，再加入当前转发组。</td></tr>');
  }
  sourceRows.forEach(function (source) {
    const index = allSources.indexOf(source);
    const sourceId = String(source.id || bilibiliSourceId(source.kind || "up", source.value || ""));
    const sourceUrl = bilibiliSourceUrl(source);
    const tr = document.createElement("tr");
    tr.setAttribute("data-id", sourceId);
    tr.innerHTML =
      window.wrelayMarkup('<td class="drag-handle" title="拖拽排序">') + SVG_GRIP + '</td>' +
      '<td style="text-align:center"><input type="checkbox" data-kind="biliSource" data-i="' + index + '"' + (source.enabled ? " checked" : "") + '></td>' +
      '<td>' + escapeHtml(bilibiliKindText(source)) + '</td>' +
      '<td><span class="chan-name-text">' + escapeHtml(source.name || "") + '</span></td>' +
      '<td class="mono" title="' + escapeHtml(source.value || "") + '">' + (sourceUrl
        ? '<a class="source-link bilibili-source-link" href="' + escapeHtml(sourceUrl) + '" target="_blank" rel="noopener noreferrer" title="打开 Bilibili 来源">' + escapeHtml(source.value || source.uid || "") + '</a>'
        : escapeHtml(source.value || source.uid || "")) + '</td>' +
      '<td style="text-align:right"><div class="table-actions">' + window.wrelayMarkup('<button class="sec rowicon' + (bilibiliSourceFilterActive(source) ? ' filter-active' : '') + '" data-kind="biliSourceFilterEdit" title="筛选" aria-label="筛选">') + SVG_FUNNEL + window.wrelayMarkup('</button><button class="sec rowicon" data-kind="biliSourceEdit" title="编辑" aria-label="编辑">') + SVG_PEN + window.wrelayMarkup('</button><button class="danger rowicon" data-kind="biliFgSourceRemove" data-id="' + escapeHtml(sourceId) + '" title="删除" aria-label="删除">') + SVG_TRASH + window.wrelayMarkup('</button></div></td>');
    sourceBody.appendChild(tr);
  });
  syncHeaderAll("bilibiliSourceAllEnabled", sourceRows, "enabled");

  const groupBody = document.getElementById("bilibiliGroupBody");
  const allGroups = settings.qq_group_openids || [];
  const groupRows = orderedForwardingGroupItems(
    fg && fg.groups, allGroups, function (group) { return group.openid; }, groupInActiveQQBotWorkspace
  );
  groupBody.innerHTML = "";
  if (!groupRows.length) {
    groupBody.innerHTML = window.wrelayMarkup('<tr class="fgempty-row"><td colspan="6" class="fgempty-msg">还未新增群，请加入一个 QQ 接收群。</td></tr>');
  }
  groupRows.forEach(function (group) {
    const index = allGroups.indexOf(group);
    const name = group.name || identityName("groups", group.openid) || "";
    const account = group.qq_id || "";
    const tr = document.createElement("tr");
    tr.setAttribute("data-id", String(group.openid));
    tr.innerHTML =
      window.wrelayMarkup('<td class="drag-handle" title="拖拽排序">') + SVG_GRIP + '</td>' +
      '<td style="text-align:center"><input type="checkbox" data-kind="forwardGroupTarget" data-fg="bilibili" data-openid="' + escapeHtml(String(group.openid)) + '"' + (fgTargetEnabled(fg, group.openid) ? " checked" : "") + '></td>' +
      '<td>' + (name ? '<div style="color:var(--fg);font-size:12px;word-break:break-all;">' + escapeHtml(name) + '</div>' : '') + '</td>' +
      '<td style="font-size:12px;">' + escapeHtml(account) + '</td>' +
      '<td>' + renderIdCell(group.openid) + '</td>' +
      '<td style="text-align:right"><div class="table-actions">' + window.wrelayMarkup('<button class="sec rowicon" data-kind="groupEdit" data-id="' + escapeHtml(String(group.openid)) + '" title="编辑" aria-label="编辑">') + SVG_PEN + window.wrelayMarkup('</button><button class="danger rowicon" data-kind="biliFgGroupRemove" data-id="' + escapeHtml(String(group.openid)) + '" title="删除" aria-label="删除">') + SVG_TRASH + window.wrelayMarkup('</button></div></td>');
    groupBody.appendChild(tr);
  });
  syncHeaderAll("bilibiliGroupAllEnabled", groupRows.map(function (group) { return {enabled: fgTargetEnabled(fg, group.openid)}; }), "enabled");

  const baseInput = document.getElementById("bilibiliRsshubBase");
  if (baseInput && document.activeElement !== baseInput) baseInput.value = settings.bilibili_rsshub_base || "";
  const intervalInput = document.getElementById("bilibiliPollInterval");
  if (intervalInput && document.activeElement !== intervalInput) {
    const value = Number(settings.bilibili_poll_interval);
    intervalInput.value = value > 0 ? value : 300;
  }
  const protection = settings.bilibili_protection || {};
  const minInterval = document.getElementById("bilibiliMinSendInterval");
  if (minInterval && document.activeElement !== minInterval) {
    minInterval.value = Number.isFinite(Number(protection.min_send_interval))
      ? Math.max(0, Number(protection.min_send_interval)) : 60;
  }
  const hourlyLimit = document.getElementById("bilibiliHourlyLimit");
  if (hourlyLimit && document.activeElement !== hourlyLimit) {
    hourlyLimit.value = Number(protection.hourly_limit) > 0 ? Number(protection.hourly_limit) : 10;
  }
  const backlogLimit = document.getElementById("bilibiliBacklogLimit");
  if (backlogLimit && document.activeElement !== backlogLimit) {
    backlogLimit.value = Number(protection.backlog_limit) > 0 ? Number(protection.backlog_limit) : 10;
  }
  const overflowPolicy = document.getElementById("bilibiliOverflowPolicy");
  if (overflowPolicy && document.activeElement !== overflowPolicy) {
    overflowPolicy.value = protection.overflow_policy === "oldest" ? "oldest" : "latest";
  }
  renderDiscordForwardReaction();
}

// ---------------- YouTube → QQ 页面 ----------------
// 来源只有频道：UC 频道 ID 或 @handle。第一期只转发标题、封面和链接，
// 因此筛选类型固定为文字/图片/链接，没有投稿类型维度。
function renderYoutubePage() {
  const settings = getSettings();
  const sourceBody = document.getElementById("youtubeSourceBody");
  if (!sourceBody || !settings) return;
  renderFgTabs(FG_YOUTUBE);
  const fg = getActiveFg(FG_YOUTUBE);
  const allSources = Array.isArray(settings.youtube_sources) ? settings.youtube_sources : [];
  const sourceRows = orderedForwardingGroupItems(
    fg && fg.sources, allSources, function (source) { return youtubeSourceId(source.value); }
  );
  sourceBody.innerHTML = "";
  if (!sourceRows.length) {
    sourceBody.innerHTML = window.wrelayMarkup('<tr class="fgempty-row"><td colspan="5" class="fgempty-msg">还未新增频道，请先「注册频道」，再加入当前转发组。</td></tr>');
  }
  sourceRows.forEach(function (source) {
    const index = allSources.indexOf(source);
    const sourceId = youtubeSourceId(source.value);
    const channelUrl = youtubeChannelUrl(source.value);
    const tr = document.createElement("tr");
    tr.setAttribute("data-id", sourceId);
    tr.innerHTML =
      window.wrelayMarkup('<td class="drag-handle" title="拖拽排序">') + SVG_GRIP + '</td>' +
      '<td style="text-align:center"><input type="checkbox" data-kind="youtubeSource" data-i="' + index + '"' + (source.enabled ? " checked" : "") + '></td>' +
      '<td><span class="chan-name-text">' + escapeHtml(source.name || source.value || "") + '</span></td>' +
      '<td class="mono">' + (channelUrl
        ? '<a class="source-link youtube-source-link" href="' + escapeHtml(channelUrl) + '" target="_blank" rel="noopener noreferrer" title="打开 YouTube 频道">' + escapeHtml(source.value || "") + '</a>'
        : escapeHtml(source.value || "")) + '</td>' +
      '<td style="text-align:right"><div class="table-actions">' +
        window.wrelayMarkup('<button class="sec rowicon' + (youtubeSourceFilterActive(source) ? ' filter-active' : '') + '" title="筛选" aria-label="筛选" data-kind="youtubeSourceFilterEdit">') + SVG_FUNNEL + window.wrelayMarkup('</button>') +
        window.wrelayMarkup('<button class="sec rowicon" title="编辑" aria-label="编辑" data-kind="youtubeSourceEdit">') + SVG_PEN + '</button>' +
        window.wrelayMarkup('<button class="danger rowicon" data-kind="youtubeFgSourceRemove" data-id="' + escapeHtml(sourceId) + '" title="删除" aria-label="删除">') + SVG_TRASH + window.wrelayMarkup('</button></div></td>');
    sourceBody.appendChild(tr);
  });
  syncHeaderAll("youtubeSourceAllEnabled", sourceRows, "enabled");

  const groupBody = document.getElementById("youtubeGroupBody");
  const allGroups = settings.qq_group_openids || [];
  const groupRows = orderedForwardingGroupItems(
    fg && fg.groups, allGroups, function (group) { return group.openid; }, groupInActiveQQBotWorkspace
  );
  groupBody.innerHTML = "";
  if (!groupRows.length) {
    groupBody.innerHTML = window.wrelayMarkup('<tr class="fgempty-row"><td colspan="6" class="fgempty-msg">还未新增群，请加入一个 QQ 接收群。</td></tr>');
  }
  groupRows.forEach(function (group) {
    const index = allGroups.indexOf(group);
    const name = group.name || identityName("groups", group.openid) || "";
    const account = group.qq_id || "";
    const tr = document.createElement("tr");
    tr.setAttribute("data-id", String(group.openid));
    tr.innerHTML =
      window.wrelayMarkup('<td class="drag-handle" title="拖拽排序">') + SVG_GRIP + '</td>' +
      '<td style="text-align:center"><input type="checkbox" data-kind="forwardGroupTarget" data-fg="youtube" data-openid="' + escapeHtml(String(group.openid)) + '"' + (fgTargetEnabled(fg, group.openid) ? " checked" : "") + '></td>' +
      '<td>' + (name ? '<div style="color:var(--fg);font-size:12px;word-break:break-all;">' + escapeHtml(name) + '</div>' : '') + '</td>' +
      '<td style="font-size:12px;">' + escapeHtml(account) + '</td>' +
      '<td>' + renderIdCell(group.openid) + '</td>' +
      '<td style="text-align:right"><div class="table-actions">' + window.wrelayMarkup('<button class="sec rowicon" data-kind="groupEdit" data-id="' + escapeHtml(String(group.openid)) + '" title="编辑" aria-label="编辑">') + SVG_PEN + window.wrelayMarkup('</button><button class="danger rowicon" data-kind="youtubeFgGroupRemove" data-id="' + escapeHtml(String(group.openid)) + '" title="删除" aria-label="删除">') + SVG_TRASH + window.wrelayMarkup('</button></div></td>');
    groupBody.appendChild(tr);
  });
  syncHeaderAll("youtubeGroupAllEnabled", groupRows.map(function (group) { return {enabled: fgTargetEnabled(fg, group.openid)}; }), "enabled");

  const intervalInput = document.getElementById("youtubePollInterval");
  if (intervalInput && document.activeElement !== intervalInput) {
    const value = Number(settings.youtube_poll_interval);
    intervalInput.value = value > 0 ? value : 300;
  }
}

return {renderBilibiliPage, renderYoutubePage};
}
