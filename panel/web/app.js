const SVG_FUNNEL = mcIcon("filter-2", 14);
const SVG_FAILURE_NOTIFICATION = mcIcon("warning", 18);
const SVG_ORIGINAL_ON = mcIcon("check", 13);
const SVG_ORIGINAL_OFF = mcIcon("close", 13);
const SVG_TRASH = mcIcon("delete-2", 14);
const SVG_GRIP = mcIcon("menu", 14);
const SVG_SCHEDULE_CALENDAR = '<svg class="scheduled-date-picker-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5.5" width="16" height="15" rx="2"/><path d="M8 3.5v4M16 3.5v4M4 9.5h16M8 13h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01M16 17h.01"/></svg>';
const SVG_SCHEDULE_CLOCK = '<svg class="scheduled-date-picker-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/></svg>';
// 统一笔图标：空心笔、笔尖朝左下角（转发组重命名 / 频道名称编辑共用）
const SVG_PEN = mcIcon("edit-2", 12);
const SVG_PAUSE = mcIcon("pause", 13);
const SVG_PLAY = mcIcon("play", 13);
let settings = null;
const statusCache = createStatusCache();
const QQ_BOT_WORKSPACE_KEY = "wrelay_active_qq_bot";
const qqWorkspaceState = createQQWorkspaceState(QQ_BOT_WORKSPACE_KEY);
const {ensurePanelToken, withActiveQQBot, jget, jpost, getPanelToken} = createPanelApi({
  getActiveQQBotId: () => qqWorkspaceState.activeQQBotId,
});
// 主题偏好：夜间/日间模式，持久化到 localStorage，首次使用默认夜间。
// 转发组机制：Discord、X、Bilibili、QQ→QQ 各自一套上下文（组列表字段 / 成员字段 / active
// 状态 / id 前缀等），组相关函数全部按 ctx 参数化复用，四者交互一致。
// active 组 id 各自持久化到 localStorage，刷新后恢复且互不影响；
// 组内成员随 settings 整体保存。
const MAX_FG = 30;
const {FG_DISCORD, FG_X, FG_BILIBILI, FG_YOUTUBE, FG_QQ, FG_CTX} = createForwardContexts();
// X source 字符串 → 去重状态 key（与 bot 侧 config._x_source_key 同规则）：
// screen_name 去 @；完整 URL 时提取 /twitter/user/{handle}，提取不到用整个 URL
function discordChannelUrl(channelId) { return identityDataService.discordChannelUrl(channelId); }

// X source 字符串 → X 账号主页地址；兼容账号名、X/Twitter 主页 URL 和 RSSHub URL。
// ---------------- 主要界面切换 ----------------
// 桌面端每次启动进入运行总览；普通网页面板恢复上次选择的页面。
// 三个页面共用同一份 settings 对象（整体保存、整体拉取），切换只改可见性，
// 不会丢失任何已保存/未保存的修改。
const IS_DESKTOP_HOST = window.location.protocol === "file:" || new URLSearchParams(window.location.search).get("desktop") === "1";
if (IS_DESKTOP_HOST) document.body.classList.add("desktop-host");
const PAGE_STORAGE_KEY = IS_DESKTOP_HOST ? "wrelay_desktop_active_page" : "wrelay_active_page";
const pageView = createPageView({isDesktopHost: IS_DESKTOP_HOST, renderLatestRecentMessage: () => renderLatestRecentMessage()});
const pageCoordinator = createPageCoordinator({
  isDesktopHost: IS_DESKTOP_HOST, getStorage: () => localStorage, storageKey: PAGE_STORAGE_KEY,
  createHistory: createPageHistory, view: pageView,
  closeDetail: () => { if (document.getElementById("chainDetailModal")?.style.display === "flex") closeChainDetailModal(); },
  renderOverviewCounts: () => renderOverviewCounts(), getLatestStatus: () => statusCache.latestStatus,
  renderStatus: status => renderStatus(status),
  renderShortcuts: () => { renderChainStatusShortcut(); renderPageCredentialShortcut(); renderFailureNotificationShortcut(); renderDiscordForwardReaction(); },
  renderSteamPage: () => { if (window.renderSteamPage) window.renderSteamPage(); },
  hasSettings: () => !!settings,
  refreshWatchedChainStatuses: () => refreshWatchedChainStatuses(),
  refreshYoutubeStatus: () => refreshYoutubeStatus(), refreshSteamStatus: () => refreshSteamStatus(),
});
function setActivePage(page, fromHistory = false) { pageCoordinator.setActivePage(page, fromHistory); }
pageCoordinator.installMouseNavigation();

const chainDetail = createChainDetail({
  getActivePage: () => pageCoordinator.getActivePage(), getLatestStatus: () => statusCache.latestStatus, getLatestYoutubeStatus: () => statusCache.latestYoutubeStatus,
  getSettings: () => settings, hasWorkingScheduledMessageGroup, enabledTotal: (...args) => enabledTotal(...args), mcIcon,
  refreshSteamStatus: () => refreshSteamStatus(), refreshYoutubeStatus: () => refreshYoutubeStatus(),
});
const {openChainDetailModal, closeChainDetailModal, renderChainStatusShortcut, renderPageCredentialShortcut} = chainDetail;
chainDetail.installChainDetailShortcuts();

const {setConfirmAction, acceptConfirm, setConfirmButtons, showAlert, showConfirmDlg, showConfirmSelect, hideConfirm} = createConfirmDialog({
  clearScheduledPicker: () => { scheduledWorkspaceState.targetPickerOpen = false; },
  localizeUserError, SVG_PEN, SVG_ORIGINAL_OFF,
});

const {collectCredentialRows, renderCredentialRows, editCredentialList} = createCredentialControls({escapeHtml, showConfirmDlg});
const {openYoutubeApiKeyModal, closeYoutubeApiKeyModal} = createYoutubeCredentials({
  jget, jpost, postBotLifecycle, collectCredentialRows, renderCredentialRows,
  markYoutubeApiUnhealthy: () => statusCache.markYoutubeApiUnhealthy(),
  renderPageCredentialShortcut,
});
editCredentialList("youtubeApiKeyEntries", "key", "API Key", "youtubeApiKeyAdd");
editCredentialList("discordConfigEntries", "token", "Token", "discordConfigAdd");

const {enabledTotal, routedEnabledTotal, renderOverviewCounts} = createOverviewCounts({
  getSettings: () => settings, groupInActiveQQBotWorkspace, xSourceKey, bilibiliSourceId, youtubeSourceId,
});

const applicationControls = createApplicationControls({jget, showAlert});
const {loadAppInfo} = applicationControls;
applicationControls.initApplicationLogo();

const statusRequestGuard = createStatusRequestGuard();
const {renderDiagnostic, refreshDiagnostic, openDiagnostic, closeDiagnosticModal, canHandleDiagnosticButton, handleDiagnosticButton} = createDiagnostic({
  statusRequestGuard, jget, getLatestStatus: () => statusCache.latestStatus, setLatestStatus: value => { statusCache.latestStatus = value; }, renderStatus,
  getWorkspace: () => ({owner: qqWorkspaceState.activeQQBotId, epoch: qqWorkspaceState.workspaceEpoch, profile: settings?._profile_bot}), showAlert,
});

const UPDATE_POLL_INTERVAL_MS = 6 * 60 * 60 * 1000;
const {checkForUpdates, runUpdateAction, resumeUpdateProgressIfRunning, showUpdatePreview, clearUpdatePreview} = createAppUpdate({
  isDesktopHost: IS_DESKTOP_HOST, jget, jpost,
});

async function postBotLifecycle(url) {
  const result = await jpost(url);
  if (result.ok) void refreshWatchedChainStatuses(true);
  return result;
}
const {saveAndReload, saveAndReloadWithImageCard} = createSettingsSave({
  getSettings: () => settings, setSettings: value => { settings = value; }, getWorkspaceEpoch: () => qqWorkspaceState.workspaceEpoch,
  currentQQBotId, jget, jpost, renderSettings, renderImageCardSettings, renderScheduledMessageWorkspace, refreshChannelNames, refreshStatus, showAlert,
});

const statusAppearance = createStatusAppearance();
const {setStatusCardAmbient, renderStatusSheenToggle, setSelectedBotStatusState} = statusAppearance;

function clearTestPreviewStates() {
  previewShortcuts.reset();
  clearUpdatePreview();
  maintenanceStatus.clearPreview();
  statusAppearance.clearFailurePreview();
}

const {restoreMaintenanceBannerPosition} = createMaintenanceBanner();
const maintenanceStatus = createMaintenanceStatus({jget, restoreMaintenanceBannerPosition});
const {refreshMaintenance} = maintenanceStatus;
maintenanceStatus.install();

const previewShortcuts = createPreviewShortcuts({
  showMaintenance: maintenanceStatus.showPreview,
  toggleFailure: statusAppearance.toggleFailurePreview,
  showUpdate: showUpdatePreview,
  clear: clearTestPreviewStates,
  openBackup() {
    const settingsPage = document.getElementById("pageSettings");
    if (settingsPage && getComputedStyle(settingsPage).display !== "none") openBackupRestore();
  },
});
previewShortcuts.install();
const {openBackupRestore, closeBackupRestore, refreshAutomaticBackups, canHandleBackupButton, handleBackupButton, installBackupFileSelection} = createBackup({
  jget, jpost, getMaintenanceEnabled: maintenanceStatus.getEnabled, refreshMaintenance,
  getWorkspace: () => ({owner: qqWorkspaceState.activeQQBotId, epoch: qqWorkspaceState.workspaceEpoch}), setSettings: value => { settings = value; }, renderSettings, renderOverviewCounts,
  showAlert, ensurePanelToken, getPanelToken,
});
installBackupFileSelection();

const runtimeLog = createRuntimeLog({
  copyTextToClipboard: text => copyTextToClipboard(text), showConfirmDlg, showAlert, jpost, refreshStatus,
});

function renderStatus(st) { return robotStatusView.renderStatus(st); }
const robotStatusView = createRobotStatusView({
  updateQQStatus: state => { Object.assign(qqWorkspaceState, state); },
  setSelectedBotStatusState, getActivePage: () => pageCoordinator.getActivePage(), shouldFollowLog: runtimeLog.shouldFollowLog,
  renderQQBotWorkspace, currentQQBotId, setStatusCardAmbient, renderStatusSheenToggle, isStatusSheenEnabled,
  renderTranslationRuntimeStatus, renderAutostart, setOverviewRouteStatus, renderPageCredentialShortcut, renderChainStatusShortcut,
});

function setOverviewRouteStatus(target, label, detail, state) {
  if (!target) return;
  target.replaceChildren();
  const status = document.createElement("span");
  status.className = "overview-state";
  status.dataset.state = state || "";
  status.textContent = label || "";
  target.appendChild(status);
  if (detail) {
    const meta = document.createElement("span");
    meta.className = "overview-route-meta";
    meta.textContent = " · " + detail;
    target.appendChild(meta);
  }
  target.dataset.state = state || "";
  target.removeAttribute("title");
}

const translationRuntime = createTranslationRuntime({currentQQBotId, onChange: () => renderAiModelPriorityList()});
function renderTranslationRuntimeStatus(status) { translationRuntime.update(status); }

// Settings is the sole startup preference entry; keep the existing save endpoint.
function renderAutostart(btn, on) {
  if (!btn) return;
  btn.dataset.on = on ? "1" : "0";
  btn.innerHTML = '<span class="settings-switch-track" aria-hidden="true"></span>';
  btn.dataset.tooltip = window.wrelayT("开机自启：") + (on ? window.wrelayT("已开启") : window.wrelayT("已关闭"));
  btn.removeAttribute("title");
  btn.setAttribute("aria-label", btn.dataset.tooltip);
  btn.setAttribute("aria-pressed", on ? "true" : "false");
  btn.disabled = false;
}

const qqShortcuts = createQQShortcuts({
  getSettings: () => settings, getActivePage: () => pageCoordinator.getActivePage(), saveAndReload, showAlert, SVG_FAILURE_NOTIFICATION,
});
function renderFailureNotificationToggle(on) { return qqShortcuts.renderFailureNotificationToggle(on); }
function renderFailureNotificationShortcut() { return qqShortcuts.renderFailureNotificationShortcut(); }
function renderManualLinkResolutionShortcut() { return qqShortcuts.renderManualLinkResolutionShortcut(); }


const imageCardSettings = createImageCardSettings({
  getSettings: () => settings, saveAndReloadWithImageCard, showAlert,
});
function renderImageCardSettings() { return imageCardSettings.renderImageCardSettings(); }
function closeImageCardModal() { return imageCardSettings.closeImageCardModal(); }

const discordReaction = createDiscordReaction({getSettings: () => settings, getActivePage: () => pageCoordinator.getActivePage(), isDesktopHost: IS_DESKTOP_HOST, saveAndReload, getWorkspaceEpoch: () => qqWorkspaceState.workspaceEpoch, showAlert});
function renderDiscordForwardReaction() { discordReaction.renderDiscordForwardReaction(); }

// 定时消息的目标模式：指定群 / QQ→QQ 转发组 / 全部已启用群。
const SCHEDULED_TARGET_MODES = ["groups", "forward_group", "all"];
const SCHEDULED_TARGET_LABELS = { groups: "指定群", forward_group: "转发组", all: "全部群" };

const scheduledWorkspaceState = createScheduledWorkspaceState();
const {newScheduledMessage, normalizeScheduledMessages, normalizeScheduledMessageGroups, preserveScheduledMessageAttachments, activeScheduledMessageGroup, resolveScheduledMessageTarget, scheduledAttachmentBytesExcept, scheduledMessageGroupTargetSelection, scheduledTargetEnabled, setScheduledTargetEnabled} = createScheduledModel({
  getSettings: () => settings, scheduledLocalDateTimeValue, SCHEDULED_TARGET_MODES,
  getGroupsDraft: () => scheduledWorkspaceState.groups, getActiveGroupId: () => scheduledWorkspaceState.activeGroupId,
  getWorkspaceEpoch: () => qqWorkspaceState.workspaceEpoch, scheduledMessageAttachmentBytes: message => scheduledMessageAttachmentBytes(message),
});

function hasWorkingScheduledMessageGroup() {
  if (!settings || statusCache.latestStatus?.running !== true) return false;
  const config = settings.scheduled_message || {};
  if (config.command_paused === true) return false;
  const groups = normalizeScheduledMessageGroups(config);
  const executionStatus = statusCache.latestStatus?.scheduled_message_status || {};
  function onceMessageCompleted(group, message) {
    if (message.completed_at || ["sent", "missed"].includes(message.execution_status)) return true;
    const groupedStatuses = Array.isArray(executionStatus.message_groups);
    const statuses = groupedStatuses
      ? (executionStatus.message_groups.find(function (item) { return String(item.id) === String(group.id); })?.messages || [])
      : (Array.isArray(executionStatus.messages) ? executionStatus.messages : []);
    const current = statuses.find(function (item) { return String(item.id) === String(message.id); });
    return !!current && ["sent", "missed"].includes(current.execution_status);
  }
  const qqGroups = (Array.isArray(settings.qq_group_openids) ? settings.qq_group_openids : []).filter(groupInActiveQQBotWorkspace);
  const enabledTargets = new Set(qqGroups.filter(function (group) {
    return group.enabled === true && group.openid;
  }).map(function (group) { return String(group.openid); }));
  return groups.some(function (group) {
    if (group.enabled === false) return false;
    const targetIds = scheduledMessageGroupTargetSelection(group, qqGroups).ids;
    const hasEnabledTarget = targetIds.some(function (id) {
      return enabledTargets.has(String(id)) && scheduledTargetEnabled(group, id);
    });
    if (!hasEnabledTarget) return false;
    return (group.messages || []).some(function (message) {
      if (!message || message.enabled === false) return false;
      if (!String(message.content || "").trim() && !message.image_data && !message.attachment_id) return false;
      if (!["interval", "calendar", "once"].includes(message.schedule_type)) return false;
      return message.schedule_type !== "once" || !onceMessageCompleted(group, message);
    });
  });
}

function pillSwitchMarkup(label, on) {
  // 胶囊开关统一外观：文字在左、轨道在右，与「启用补发」一致（✓/× 图标不再出现在按钮里）。
  return '<span class="pill-switch-label">' + label + '</span><span class="settings-switch-track" aria-hidden="true"></span>';
}

const scheduledWorkspaceView = createScheduledWorkspaceView({
  getGroupsDraft: () => scheduledWorkspaceState.groups, getRenameActive: () => scheduledWorkspaceState.renameActive, getSettings: () => settings,
  closeScheduledMessageCardPreview: () => closeScheduledMessageCardPreview(), activeScheduledMessageGroup, escapeHtml, mcIcon,
  SVG_PLAY, SVG_PAUSE, SVG_PEN, SVG_TRASH, SVG_GRIP, formatScheduledDateTime,
  scheduledMessageAttachment: message => scheduledMessageAttachment(message), groupInActiveQQBotWorkspace,
  scheduledMessageGroupTargetSelection, scheduledTargetEnabled, renderIdCell: value => renderIdCell(value), syncHeaderAll,
});
function renderScheduledMessageWorkspace() {
  const rendered = scheduledWorkspaceView.renderScheduledMessageWorkspace();
  renderChainStatusShortcut();
  return rendered;
}

const {saveScheduledMessageGroups} = createScheduledSave({
  getSettings: () => settings, setSettings: value => { settings = value; }, getGroups: () => scheduledWorkspaceState.groups,
  getActiveGroupId: () => scheduledWorkspaceState.activeGroupId, updateGroups: (groups, selected) => {
    scheduledWorkspaceState.replaceGroups(groups, selected, false);
  }, currentQQBotId, getActiveQQBotId: () => qqWorkspaceState.activeQQBotId, getWorkspaceEpoch: () => qqWorkspaceState.workspaceEpoch,
  ensurePanelToken, getPanelToken, withActiveQQBot, jget, preserveScheduledMessageAttachments,
  normalizeScheduledMessageGroups, renderScheduledMessageWorkspace, showAlert,
});

const {scheduledMessageAttachment, scheduledMessageAttachmentBytes, openScheduledImagePreview, closeScheduledImagePreview, showScheduledMessageCardPreview, closeScheduledMessageCardPreview, clearScheduledMessageCardPreviewCache} = createScheduledPreview({
  getGroups: () => scheduledWorkspaceState.groups, getDraft: () => scheduledWorkspaceState.draft, getSettings: () => settings,
  getPanelToken, currentQQBotId, scheduledImageDataSize, ensurePanelToken, withActiveQQBot,
});

const scheduledForm = createScheduledForm({
  getScheduledMessageDraft: () => scheduledWorkspaceState.draft, mcIcon, SVG_TRASH, scheduledDatePickerMarkup,
  scheduledWeekdayPickerMarkup, closeScheduledWeekdayPicker, closeAllScheduledDatePickers, closeScheduledImagePreview,
  scheduledMessageAttachment, refreshScheduledDatePickerDisplays, updateScheduledWeekdayPickerDisplay,
});
function renderScheduledMessageEditor() { return scheduledForm.renderScheduledMessageEditor(); }
function readScheduledMessageEditor() { return scheduledForm.readScheduledMessageEditor(); }
function updateScheduledMessageEntryVisibility(entry) { return scheduledForm.updateScheduledMessageEntryVisibility(entry); }

const {scheduledTargetSummary, updateScheduledMessageTargetVisibility, openScheduledTargetPicker} = createScheduledTargets({
  getSettings: () => settings, getScheduledMessageDraft: () => scheduledWorkspaceState.draft, getWorkspaceEpoch: () => qqWorkspaceState.workspaceEpoch,
  groupInActiveQQBotWorkspace, identityName, showAlert, showConfirmSelect, renderScheduledMessageEditor,
});

// 单条定时消息的目标选择：指定群（多个 QQ 群）或转发组（QQ→QQ 转发组）。
const scheduledEditor = createScheduledEditor({
  getEditorTarget: () => scheduledWorkspaceState.editorTarget, setEditorTarget: value => { scheduledWorkspaceState.editorTarget = value; },
  setDraft: value => { scheduledWorkspaceState.draft = value; }, getSavePending: () => scheduledWorkspaceState.savePending,
  setSavePending: value => { scheduledWorkspaceState.savePending = value; }, getUploadPending: () => scheduledWorkspaceState.uploadPending,
  getWorkspaceEpoch: () => qqWorkspaceState.workspaceEpoch, getSettings: () => settings, resolveScheduledMessageTarget, newScheduledMessage,
  renderScheduledMessageEditor, readScheduledMessageEditor, closeScheduledImagePreview, saveScheduledMessageGroups,
  renderScheduledMessageWorkspace, showAlert, scheduledMessageAttachment, scheduledAttachmentBytesExcept, scheduledMessageAttachmentBytes,
});
function openScheduledMessageEditor(target) { return scheduledEditor.openScheduledMessageEditor(target); }
function closeScheduledMessageEditor() { return scheduledEditor.closeScheduledMessageEditor(); }
function saveScheduledMessageRows(group, messages) { return scheduledEditor.saveScheduledMessageRows(group, messages); }
function confirmScheduledMessageEditor() { return scheduledEditor.confirmScheduledMessageEditor(); }


function scheduledImageDataSize(dataUrl) {
  if (typeof dataUrl !== "string" || !dataUrl) return 0;
  const comma = dataUrl.indexOf(",");
  if (comma < 0) return 0;
  const encoded = dataUrl.slice(comma + 1);
  const padding = encoded.endsWith("==") ? 2 : (encoded.endsWith("=") ? 1 : 0);
  return Math.max(0, Math.floor(encoded.length * 3 / 4) - padding);
}

async function uploadScheduledMessageAttachment(file) {
  const url = withActiveQQBot("/api/scheduled-message-media");
  await ensurePanelToken();
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": file.type || "application/octet-stream",
      "X-File-Name": encodeURIComponent(file.name || "attachment"),
      "X-WRelay-Token": getPanelToken(),
    },
    body: file,
  });
  let result = {};
  try { result = await response.json(); } catch (_error) {}
  if (!response.ok || !result.ok || !result.attachment) {
    throw new Error(result.msg || window.wrelayT("附件上传失败"));
  }
  return result;
}

function createGroupRenameInput(tab, value, label) {
  const input = document.createElement("input");
  input.type = "text";
  input.className = "fg-rename";
  input.value = value || "";
  input.setAttribute("aria-label", window.wrelayT(label));
  const height = tab.offsetHeight || 36;
  input.style.height = height + "px";
  input.style.minHeight = height + "px";
  return input;
}

const {initScheduledGroups} = createScheduledGroups({
  getGroupsDraft: () => scheduledWorkspaceState.groups, getActiveGroupId: () => scheduledWorkspaceState.activeGroupId,
  setActiveGroupId: value => { scheduledWorkspaceState.activeGroupId = value; }, getRenameActive: () => scheduledWorkspaceState.renameActive,
  setRenameActive: value => { scheduledWorkspaceState.renameActive = value; }, setTargetPickerOpen: value => { scheduledWorkspaceState.targetPickerOpen = value; },
  getWorkspaceEpoch: () => qqWorkspaceState.workspaceEpoch, getSettings: () => settings, resolveScheduledMessageTarget, createGroupRenameInput,
  activeScheduledMessageGroup, renderScheduledMessageWorkspace, saveScheduledMessageGroups, showConfirmDlg, showConfirmSelect, showAlert, groupInActiveQQBotWorkspace,
});

const {initScheduledList} = createScheduledList({
  getWorkspaceEpoch: () => qqWorkspaceState.workspaceEpoch, getSavePending: () => scheduledWorkspaceState.savePending,
  activeScheduledMessageGroup, resolveScheduledMessageTarget, renderScheduledMessageWorkspace, saveScheduledMessageGroups,
  showScheduledMessageCardPreview, closeScheduledMessageCardPreview, showAlert, openScheduledMessageEditor,
  scheduledMessageAttachment, showConfirmDlg, saveScheduledMessageRows,
});

const {handleScheduledEntryChange} = createScheduledAttachmentEditor({
  getUploadPending: () => scheduledWorkspaceState.uploadPending, setUploadPending: value => { scheduledWorkspaceState.uploadPending = value; },
  getDraft: () => scheduledWorkspaceState.draft, setDraft: value => { scheduledWorkspaceState.draft = value; }, getEditorTarget: () => scheduledWorkspaceState.editorTarget,
  readScheduledMessageEditor, resolveScheduledMessageTarget, scheduledAttachmentBytesExcept, uploadScheduledMessageAttachment,
  renderScheduledMessageEditor, showAlert, updateScheduledWeekdayPickerDisplay, updateScheduledMessageEntryVisibility,
});

const {initScheduledPickers} = createScheduledInteractions({
  getUploadPending: () => scheduledWorkspaceState.uploadPending, setDraft: value => { scheduledWorkspaceState.draft = value; },
  getWorkspaceEpoch: () => qqWorkspaceState.workspaceEpoch, activeScheduledMessageGroup, openScheduledMessageEditor, initScheduledGroups, initScheduledList,
  openScheduledWeekdayPicker: picker => openScheduledWeekdayPicker(picker, () => { scheduledWorkspaceState.draft = readScheduledMessageEditor(); }),
  openScheduledDatePicker, readScheduledMessageEditor, openScheduledTargetPicker, renderScheduledMessageEditor,
  openScheduledImagePreview, closeScheduledImagePreview, closeAllScheduledDatePickers, closeScheduledDatePicker, closeScheduledWeekdayPicker,
  updateScheduledMessageTargetVisibility, handleScheduledEntryChange, confirmScheduledMessageEditor, SCHEDULED_TARGET_MODES,
});
initScheduledPickers();

function scheduledMessageEditorFocused() {
  const modal = document.getElementById("scheduledMessageContentModal");
  return !!(modal && modal.style.display !== "none");
}

function renderScheduledMessage(config) {
  const value = config || {};
  scheduledWorkspaceState.replaceGroups(normalizeScheduledMessageGroups(value), scheduledWorkspaceState.activeGroupId, true);
  renderScheduledMessageWorkspace();
}

function renderScheduledMessageExecutionStatuses(statusConfig) {
  return scheduledWorkspaceView.renderScheduledMessageExecutionStatuses(statusConfig);
}

// ---------- 转发组（Discord / X / QQ→QQ 共用机制，按 ctx 区分） ----------
const {getFgList, forwardingGroupIsEmpty, getActiveFg, setActiveFg, fgTargetEnabled, setFgTargetEnabled, toggleFgMember, removeFgMember, setSourceMembersEnabled} = createForwardGroups({
  getSettings: () => settings, getWorkspaceEpoch: () => qqWorkspaceState.workspaceEpoch, renderSettings, showConfirmDlg, saveAndReload,
});
const {canHandleMemberAction, handleMemberAction} = createRegisteredItemPicker({
  FG_DISCORD, FG_X, FG_BILIBILI, FG_YOUTUBE, FG_QQ, removeFgMember,
  getSettings: () => settings, getWorkspaceEpoch: () => qqWorkspaceState.workspaceEpoch, groupInActiveQQBotWorkspace, identityName, bilibiliSourceId, youtubeSourceId,
  xSourceKey, xSourceProfileUrl, youtubeChannelUrl, getActiveFg, showAlert, showConfirmSelect, toggleFgMember,
  saveAndReload, SVG_TRASH, editGroupDetails, hideConfirm, showConfirmDlg,
});
const {renderFgTabs, addForwardingGroup, startFgRename, resetFgRename, isFgRenameActive, isForwardTabAction, handleForwardTabAction} = createForwardTabs({
  getFgList, getActiveFg, setActiveFg, FG_CTX, FG_DISCORD, FG_X, FG_BILIBILI, FG_YOUTUBE, FG_QQ, forwardingGroupIsEmpty, showConfirmDlg, MAX_FG, isDesktopHost: IS_DESKTOP_HOST, getWorkspaceEpoch: () => qqWorkspaceState.workspaceEpoch,
  showAlert, saveAndReload, renderSettings, createGroupRenameInput, SVG_PAUSE, SVG_PLAY, SVG_PEN, SVG_TRASH,
});


const qqWorkspaceShared = createQQWorkspaceShared({
  getSettings: () => settings, setSettings: value => { settings = value; },
  getBotIds: () => qqWorkspaceState.qqBotIds, setBotIds: value => { qqWorkspaceState.qqBotIds = value; },
  getPersonalConnections: () => qqWorkspaceState.personalQQConnections, setPersonalConnections: value => { qqWorkspaceState.personalQQConnections = value; },
  getActiveBotId: () => qqWorkspaceState.activeQQBotId, setActiveBotId: value => { qqWorkspaceState.activeQQBotId = value; },
  getEpoch: () => qqWorkspaceState.workspaceEpoch, incrementEpoch: () => { qqWorkspaceState.workspaceEpoch += 1; }, storageKey: QQ_BOT_WORKSPACE_KEY,
});
const qqWorkspaceView = createQQWorkspaceView({
  getState: () => qqWorkspaceState,
  setActiveQQBotId: value => { qqWorkspaceState.activeQQBotId = value; }, QQ_BOT_WORKSPACE_KEY, escapeHtml,
});
function currentQQBotId() { return qqWorkspaceView.currentQQBotId(); }
function groupInActiveQQBotWorkspace(group) { return qqWorkspaceView.groupInActiveQQBotWorkspace(group); }
function renderQQBotWorkspace() { return qqWorkspaceView.renderQQBotWorkspace(); }

function beginPanelLoading(message, hideText) {
  const loading = document.getElementById("panelLoading");
  const loadingText = document.getElementById("panelLoadingText");
  loadingText.textContent = message;
  loadingText.classList.toggle("panel-loading-text-hidden", Boolean(hideText));
  loading.hidden = false;
}

function endPanelLoading() {
  document.getElementById("panelLoading").hidden = true;
}

const qqWorkspacePresentation = createQQWorkspacePresentation({
  setSelectedBotStatusState, renderStatusSheenToggle, isStatusSheenEnabled,
  beginPanelLoading, endPanelLoading, clearLatestStatus: () => { statusCache.latestStatus = null; },
  clearLatestChainStatuses: () => statusCache.clearChains(),
  clearChannelNames: () => identityDataService.clearChannelNames(), renderMessageTrace: value => renderMessageTrace(value),
  setStatusCardAmbient, setOverviewRouteStatus, renderSettings, renderOverviewCounts, renderQQBotWorkspace,
  refreshStatus, refreshXStatus: () => refreshXStatus(), refreshBilibiliStatus: () => refreshBilibiliStatus(),
  refreshYoutubeStatus: () => refreshYoutubeStatus(), refreshSteamStatus: () => refreshSteamStatus(), refreshMessageTrace: () => refreshMessageTrace(), refreshChannelNames,
  pauseSteamDraft: () => { if (window.pauseSteamDraftSave) window.pauseSteamDraftSave(); },
  resumeSteamDraft: () => { if (window.resumeSteamDraftSave) window.resumeSteamDraftSave(); },
});
const qqWorkspaceSwitch = createQQWorkspaceSwitch({
  getSettings: () => settings, setSettings: value => { settings = value; }, getActiveQQBotId: () => qqWorkspaceState.activeQQBotId,
  setActiveQQBotId: value => { qqWorkspaceState.activeQQBotId = value; }, getWorkspaceEpoch: () => qqWorkspaceState.workspaceEpoch,
  incrementWorkspaceEpoch: () => { qqWorkspaceState.workspaceEpoch += 1; },
  getChannelNameState: () => identityDataService.getChannelNameState(),
  setChannelNameState: state => identityDataService.setChannelNameState(state),
  jget, resetFgRename, QQ_BOT_WORKSPACE_KEY, IS_DESKTOP_HOST, showAlert, renderSettings, presentation: qqWorkspacePresentation,
});
qqWorkspacePresentation.bind(qqWorkspaceSwitch.switchWorkspace);

const {renderDiscordTables} = createDiscordTables({
  getSettings: () => settings, getChannelNames: () => identityDataService.getChannelNames(), renderFgTabs, getActiveFg, FG_DISCORD,
  groupInActiveQQBotWorkspace, identityName, fgTargetEnabled, discordChannelUrl, channelFilterActive,
  renderIdCell: value => renderIdCell(value), syncHeaderAll, escapeHtml, SVG_GRIP, SVG_FUNNEL, SVG_PEN, SVG_TRASH,
});

const settingsRenderer = createSettingsRenderer({
  getSettings: () => settings, renderSteamPage: () => { if (window.renderSteamPage) window.renderSteamPage(); },
  renderAIControls: () => renderAIControls(), renderQQBotWorkspace, renderDiscordTables: () => renderDiscordTables(),
  renderFailureNotificationToggle, renderImageCardSettings, renderStatusSheenToggle, isStatusSheenEnabled,
  renderScheduledMessage, renderUnifiedRelayFilter, renderXPage: () => renderXPage(),
  renderBilibiliPage: () => renderBilibiliPage(), renderYoutubePage: () => renderYoutubePage(), renderQQPage: () => renderQQPage(),
});
function renderSettings() { settingsRenderer.renderSettings(); renderDiscordForwardReaction(); }

const {renderAIControls, aiProfilesForDisplay, currentAiProfileId, syncLegacyAiConfig, saveAIControls, syncTranslationFallback, isTranslationToggle, toggleTranslation} = createTranslationControls({
  getSettings: () => settings, pillSwitchMarkup, saveAndReload,
});

// ---------------- QQ → QQ 页面 ----------------
// QQ→QQ 使用独立的 qq_forwarding_groups；组内成员渲染沿用 Discord/X 页的
// 转发组交互，但不与它们共享组数组或路由关系。
const {renderQQPage} = createQQPage({
  getSettings: () => settings, renderFgTabs, getActiveFg, FG_QQ, groupInActiveQQBotWorkspace, identityName,
  fgTargetEnabled, renderIdCell: value => renderIdCell(value), syncHeaderAll, escapeHtml, SVG_GRIP, SVG_PEN, SVG_TRASH,
});

// ---------------- X → QQ 页面 ----------------
// 转发组读写 settings.x_forwarding_groups（与 Discord forwarding_groups 完全
// 独立；组机制函数与 Discord 页共用，见 FG_X 上下文）；私聊白名单与 X RSS
// 状态仍读写原有全局字段。保存走现有 /api/settings/save 整体流程；
// 后端 x_rss.py 路由逻辑不在此触碰。

function orderedForwardingGroupItems(memberIds, items, getId, includeItem) {
  const byId = new Map();
  (items || []).forEach(function (item) { byId.set(String(getId(item)), item); });
  const seen = new Set();
  return (memberIds || []).map(function (id) { return byId.get(String(id)); }).filter(function (item) {
    if (!item) return false;
    const id = String(getId(item));
    if (seen.has(id)) return false;
    seen.add(id);
    return !includeItem || includeItem(item);
  });
}

const {renderXPage} = createXPage({
  getSettings: () => settings, renderFgTabs, getActiveFg, FG_X, orderedForwardingGroupItems,
  xSourceKey, xSourceProfileUrl, xSourceFilterActive, syncHeaderAll, groupInActiveQQBotWorkspace, identityName,
  fgTargetEnabled, renderIdCell: value => renderIdCell(value), escapeHtml, SVG_GRIP, SVG_FUNNEL, SVG_PEN, SVG_TRASH,
});

// ---------------- Bilibili → QQ 页面 ----------------
// Bilibili 使用独立的来源和转发组；来源条目本身携带 kind/value/filter 字段，
// 因此不复用 X 的账号字段，避免保存时互相覆盖。
const {renderBilibiliPage, renderYoutubePage} = createSourcePages({
  getSettings: () => settings, renderFgTabs, getActiveFg, FG_BILIBILI, FG_YOUTUBE, orderedForwardingGroupItems,
  bilibiliSourceId, bilibiliSourceUrl, bilibiliKindText, bilibiliSourceFilterActive, youtubeSourceId, youtubeChannelUrl, youtubeSourceFilterActive,
  syncHeaderAll, groupInActiveQQBotWorkspace, identityName, fgTargetEnabled, renderIdCell: value => renderIdCell(value),
  renderDiscordForwardReaction, escapeHtml, SVG_GRIP, SVG_FUNNEL, SVG_PEN, SVG_TRASH,
});

function youtubeSourceFilterActive(source) {
  return sourceFilterActive(source, "youtubeSource", true);
}

// ---------------- X RSS 状态卡片（真实运行状态，轻量轮询） ----------------
// 数据来自面板 /api/xrss/status（代理 bot 的 /api/x-rss/status 运行时状态）。
// 只更新本卡片的 textContent，不重建任何表格/输入框：转发组重命名输入框
// （fgRenameCtxKey 保护）与 RSSHub/间隔输入框都不会被本刷新打断。
const {xrssFmtTime, xrssSet, conciseChainStatusError} = createChainStatusFormatters();

const {renderXStatus, refreshXStatus, renderBilibiliStatus, refreshBilibiliStatus} = createRssStatusView({
  getSettings: () => settings, getWorkspace: () => ({owner: qqWorkspaceState.activeQQBotId, epoch: qqWorkspaceState.workspaceEpoch}),
  setLatestXStatus: value => { statusCache.latestXStatus = value; }, setLatestBilibiliStatus: value => { statusCache.latestBilibiliStatus = value; },
  jget, xrssFmtTime, routedEnabledTotal, xSourceKey, bilibiliSourceId, conciseChainStatusError,
  setStatusCardAmbient, setOverviewRouteStatus, escapeHtml, renderChainStatusShortcut,
});

const {renderYoutubeStatus, renderSteamStatus} = createWatchedStatusView({
  getSettings: () => settings, setLatestYoutubeStatus: value => { statusCache.latestYoutubeStatus = value; },
  setLatestSteamStatus: value => { statusCache.latestSteamStatus = value; }, xrssFmtTime, routedEnabledTotal, youtubeSourceId,
  conciseChainStatusError, setStatusCardAmbient, setOverviewRouteStatus, escapeHtml, renderChainStatusShortcut, renderPageCredentialShortcut,
});

const {refreshYoutubeStatus, refreshSteamStatus, refreshWatchedChainStatuses} = createChainStatusPoller({
  currentQQBotId, getWorkspaceEpoch: () => qqWorkspaceState.workspaceEpoch, jget, renderYoutubeStatus, renderSteamStatus,
});

// 消息追踪依赖按需读取，账号或配置切换后不会持有旧快照。
const {renderMessageTrace, renderLatestRecentMessage, closeMessageTraceModal, refreshMessageTrace, canHandleMessageTraceButton, handleMessageTraceButton} = createMessageTrace({
  getSettings: () => settings,
  getChannelNames: () => identityDataService.getChannelNames(),
  getActivePage: () => pageCoordinator.getActivePage(),
  getWorkspace: () => ({owner: qqWorkspaceState.activeQQBotId, epoch: qqWorkspaceState.workspaceEpoch}),
  xSourceKey, youtubeSourceId, identityName, localizeUserError, escapeHtml, jget,
});

// 「注册 X 转发账号」二级窗口：主界面的两个输入框移入此弹窗。
// 字段含义 / placeholder 说明 / 校验与错误提示 / 注册逻辑均与原主界面版本一致：
// 登记为全局 X 转发账号（默认启用），不自动加入任何转发组。
const {openXSourceRegister, openBilibiliSourceRegister, closeBilibiliSourceModal, openYoutubeSourceRegister, closeYoutubeSourceModal, canHandleRegistrationButton, handleRegistrationButton} = createSourceRegistration({
  getSettings: () => settings, getWorkspaceEpoch: () => qqWorkspaceState.workspaceEpoch, setConfirmAction, setConfirmButtons, showAlert, saveAndReload,
  xSourceKey, bilibiliSourceId, normalizeYoutubeChannelValue, youtubeSourceId, jpost, showConfirmSelect, renderSettings, openRegistrationReview: kind => openRegistrationReview(kind),
});

function syncHeaderAll(id, items, field) {
  const el = document.getElementById(id);
  if (!el) return;
  const on = items.filter(function (o) { return !!o[field]; }).length;
  if (on === 0) {
    el.checked = false;
    el.indeterminate = false;
  } else if (on === items.length) {
    el.checked = true;
    el.indeterminate = false;
  } else {
    el.checked = false;
    el.indeterminate = true;
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return {"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c];
  });
}

const {renderIdCell, copyTextToClipboard, copyForwardingValue, installForwardingContextMenu, setupForwardingValueClipping} = createClipboardControls({escapeHtml});

const {applyDndOrder, memberIdSet} = createForwardOrder({
  getSettings: () => settings, getScheduledGroups: () => scheduledWorkspaceState.groups,
  activeScheduledMessageGroup, getActiveFg, groupInActiveQQBotWorkspace, FG_X, FG_BILIBILI, FG_YOUTUBE, FG_DISCORD,
});

initDragSort({applyDndOrder, saveAndReload, getSettings: () => settings, getFgList,
  isFgRenameActive, FG_X, FG_BILIBILI, FG_YOUTUBE, FG_QQ, FG_DISCORD});

// ---------------- OpenID 身份识别（辅助数据源） ----------------
// 身份库只作为「QQ 接收群」「私聊权限」表格的辅助数据源：
// 在 OpenID 旁展示已识别的群名/昵称，不提供独立的管理入口。
const identityDataService = createIdentityData({
  jget, getWorkspaceEpoch: () => qqWorkspaceState.workspaceEpoch,
  renderSettings,
});

function identityName(kind, openid) {
  return identityDataService.identityName(kind, openid);
}

async function refreshIdentities() {
  return identityDataService.refreshIdentities();
}

async function refreshChannelNames() {
  return identityDataService.refreshChannelNames();
}

// ---------- 通用弹窗（confirmModal：alert / confirm / 勾选确认） ----------
function editUserDetails(user) { editQQDetails(user, false); }
function editGroupDetails(group) { editQQDetails(group, true); }
const qqDetails = createQQDetails({
  getWorkspaceEpoch: () => qqWorkspaceState.workspaceEpoch,
  getSettings: () => settings,
  setConfirmButtons,
  setConfirmAction,
  showAlert,
  saveAndReload,
});
function editQQDetails(user, isGroup) { return qqDetails.editQQDetails(user, isGroup); }

const {canHandleProtectionButton, handleProtectionButton} = createForwardProtection({
  getSettings: () => settings, getWorkspaceEpoch: () => qqWorkspaceState.workspaceEpoch, setConfirmAction, setConfirmButtons, saveAndReload,
});

// ---------- 注册审核弹窗（两个 QQ 同步弹窗：群 / 用户） ----------
// 自动发现的 openid 只记录不进同步名单；主动注册后才出现在这里。
// 每条申请显示 QQ号/群号 + 昵称/群名 + OpenID，右侧 √ 通过 / × 拒绝：
// 通过 → 按现有同步流程加入设置列表（默认未启用）；拒绝 → 申请消失。
const {openRegistrationReview, canHandleRegistrationReviewButton, handleRegistrationReviewButton} = createRegistrationReview({
  jget, jpost, getWorkspaceEpoch: () => qqWorkspaceState.workspaceEpoch, setSettings: value => { settings = value; }, renderSettings, refreshIdentities,
  showAlert, setConfirmButtons, escapeHtml, SVG_ORIGINAL_ON, SVG_ORIGINAL_OFF,
});

// ---------- 频道筛选弹窗 ----------
// 消息类型按钮（与 plugins/filter.py 的类型名一一对应，前后端保持同名单；
// Discord 视频附件当前按「文件」转发，因此没有独立的「视频」类型）
const filterModel = createFilterModel();
const {FILTER_MESSAGE_TYPES, FILTER_X_POST_TYPES, FILTER_BILIBILI_POST_TYPES, FILTER_SUPPORTED_MESSAGE_TYPES, supportedFilterTypes, selectedFilterMessageTypes, createFilterDraft, filterConfigActive} = filterModel;

function filterSupportedTypes() {
  return supportedFilterTypes(filterController.getState().filterEditScope, {
    kind: filterEditor.getState().filterBilibiliSourceKind,
  });
}

const filterEditor = createFilterEditor({
  filterSupportedTypes, FILTER_X_POST_TYPES, FILTER_BILIBILI_POST_TYPES, SVG_ORIGINAL_OFF, showConfirmDlg,
  getFilterEditScope: () => filterController.getState().filterEditScope, getManualRelayScopeMeta: () => MANUAL_RELAY_SCOPE_META,
  getSettings: () => settings, createFilterDraft, renderFilterScopeTabs,
});
const {renderFilterList, addFilterItem, renderFilterTypes, renderFilterXPostTypes, renderFilterBilibiliPostTypes, syncFilterTranslationInputs, prepareFilterModal} = filterEditor;

// 筛选配置是否生效（漏斗图标高亮）：用户名/关键词、消息类型，或 X 推文类型
// 任一实际缩减默认支持集时高亮；缺省/全选 = 未筛选。
// 统一手动转发卡：漏斗高亮按各链路支持的类型集判定；三条链路任一有生效筛选即点亮。
function renderUnifiedRelayFilter() {
  filterController.renderUnifiedRelayFilter();
}

const MULTI_LINK_SCOPE_META = Object.freeze({
  discord: {page: "discord", label: "Discord"},
  relay: {page: "discord", label: "Discord"},
  x: {page: "x", label: "X"},
  xrelay: {page: "x", label: "X"},
  bilibili: {page: "bilibili", label: "Bilibili"},
  birelay: {page: "bilibili", label: "Bilibili"},
  youtube: {page: "youtube", label: "YouTube"},
  steam: {page: "steam", label: "Steam"},
  "youtube-unavailable": {page: "youtube", label: "YouTube（暂不支持手动转发）"},
  steamrelay: {page: "steam", label: "Steam"},
});

function renderMultiLinkScopeSwitch(tabs, scopeAttribute, activeScope) {
  tabs.classList.add("multi-chain-switch");
  tabs.setAttribute("role", "group");
  tabs.setAttribute("aria-label", window.wrelayT("选择转发链路"));
  tabs.querySelectorAll(".fscope-tab").forEach(function (tab) {
    const scope = tab.dataset[scopeAttribute];
    const meta = MULTI_LINK_SCOPE_META[scope];
    if (!meta) return;
    const sourceIcon = document.querySelector(
      '.nav-item[data-page="' + meta.page + '"] .nav-icon svg'
    );
    if (sourceIcon) {
      const icon = sourceIcon.cloneNode(true);
      icon.setAttribute("class", "multi-link-scope-icon");
      icon.setAttribute("aria-hidden", "true");
      icon.setAttribute("focusable", "false");
      tab.replaceChildren(icon);
    }
    const active = scope === activeScope;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-label", window.wrelayT(meta.label));
    tab.setAttribute("title", window.wrelayT(meta.label));
    tab.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

const {closeRelayChannelsModal, canHandleRelaySourcesButton, handleRelaySourcesButton} = createRelaySourcesModal({
  getSettings: () => settings, getWorkspaceEpoch: () => qqWorkspaceState.workspaceEpoch, getChannelNames: () => identityDataService.getChannelNames(), xSourceKey, xSourceProfileUrl, discordChannelUrl,
  renderMultiLinkScopeSwitch, saveAndReload, showAlert,
});

const {setForwardingPaneFold, handleFoldButton} = createForwardPaneFold();

function openQQWhitelistModal() {
  // 兼容旧入口/外部调用：白名单已迁到「QQ → QQ」页转发组的工作区分栏，
  // 不再使用独立弹窗，直接切到该页面。
  openQQWhitelistPane();
}

function openQQWhitelistPane() {
  setActivePage("qq");
  const pane = document.getElementById("userContent");
  const section = pane && pane.closest(".fgsection");
  if (section && section.style.display === "none") section.style.display = "";
  setForwardingPaneFold("userContent", false);
  if (section) section.scrollIntoView({block: "nearest"});
}

function closeQQWhitelistModal() {
  // 白名单已内嵌在 QQ → QQ 页，无需关闭弹窗；保留函数供旧引用安全调用。
  const modal = document.getElementById("qqWhitelistModal");
  if (modal) modal.style.display = "none";
}

const {findSourceById, openSourceContentEditor} = createSourceContentEditor({
  getSettings: () => settings, getWorkspaceEpoch: () => qqWorkspaceState.workspaceEpoch,
  xSourceKey, bilibiliSourceId, youtubeSourceId, normalizeYoutubeChannelValue,
  setConfirmButtons, setConfirmAction, showAlert, saveAndReload,
});

// 来源级内容筛选按钮在关键词、类型或翻译选项偏离默认值时高亮。
function sourceFilterActive(source, scope, includeAudience) {
  return filterModel.sourceFilterActive(source, scope, includeAudience);
}

function channelFilterActive(c) {
  return filterModel.channelFilterActive(c);
}

function xSourceFilterActive(source) {
  return sourceFilterActive(source, "xsource", true);
}

function bilibiliSourceFilterActive(source) {
  return sourceFilterActive(source, "bsource", true);
}

const MANUAL_RELAY_SCOPE_META = {
  relay:   { key: "qq_c2c_relay_filter",       label: "Discord 手动转发", tab: "Discord" },
  xrelay:  { key: "x_c2c_relay_filter",        label: "X 手动转发",       tab: "X" },
  birelay: { key: "bilibili_c2c_relay_filter", label: "Bilibili 手动转发", tab: "Bilibili" },
  steamrelay: { key: "steam_c2c_relay_filter", label: "Steam 手动转发", tab: "Steam" },
};

// 统一「内容筛选」二级窗口：三个链路 Tab（Discord / X / Bilibili），
// 各自用独立 scope 编辑与保存；每次保存只写当前 Tab 对应的配置键。
const filterController = createFilterController({
  getSettings: () => settings, getWorkspaceEpoch: () => qqWorkspaceState.workspaceEpoch, findSourceById, prepareFilterModal,
  renderMultiLinkScopeSwitch, MANUAL_RELAY_SCOPE_META, filterModel,
});
function renderFilterScopeTabs() { return filterController.renderFilterScopeTabs(); }
function openSourceFilterModal(scope, sourceId) { return filterController.openSourceFilterModal(scope, sourceId); }
function openUnifiedRelayFilterModal(userId) { return filterController.openUnifiedRelayFilterModal(userId); }
function closeFilterModal() { return filterController.closeFilterModal(); }

const {saveFilter} = createFilterSave({
  getState: () => ({settings, ...filterController.getState(), ...filterEditor.getState()}),
  getWorkspaceEpoch: () => qqWorkspaceState.workspaceEpoch, MANUAL_RELAY_SCOPE_META, FILTER_MESSAGE_TYPES, FILTER_X_POST_TYPES,
  supportedFilterTypes, filterSupportedTypes, findSourceById, showAlert, closeFilterModal, saveAndReload,
});
filterEditor.initFilterControls(saveFilter);

// ---------- QQ Bot 配置弹窗 ----------
const {openQQConfigModal, closeQQConfigModal, saveQQConfig} = createQQCredentials({
  getPersonalQQConnections: () => qqWorkspaceState.personalQQConnections, setQQBotAccounts: value => { qqWorkspaceState.qqBotAccounts = value; },
  setQQBotIds: value => { qqWorkspaceState.qqBotIds = value; }, jget, jpost, postBotLifecycle, renderSettings, refreshStatus, showAlert, showConfirmDlg, escapeHtml,
});

// ---------- 翻译服务配置弹窗 ----------
const {getAiProfileDraft, setAiProfileDraft, cloneAiProfileDraft, activeAiDraftProfile, renderAiProfileEditor, captureAiApiKeyDraft, captureAiProfileEditorFields, canHandleAiProfileButton, handleAiProfileButton} = createAiProfileEditor({
  getSettings: () => settings, getWorkspaceEpoch: () => qqWorkspaceState.workspaceEpoch, aiProfilesForDisplay, currentAiProfileId, renderAiModelPriorityList, showConfirmDlg,
});

const {aiProfileTestPayload, recordAiTestResult, renderAiTestDiagnostic} = createAiDiagnostics({
  getAiProfileDraft, localizeUserError, renderAiModelPriorityList, escapeHtml,
});

const aiPriorityView = createAiPriorityView({
  getAiProfileDraft, getTranslationRuntime: translationRuntime.get,
  renderAiTestDiagnostic, escapeHtml, SVG_GRIP, captureAiProfileEditorFields, activeAiDraftProfile, renderAiProfileEditor,
});
function renderAiModelPriorityList() { return aiPriorityView.renderAiModelPriorityList(); }

const {canHandleAiTestButton, handleAiTestButton} = createAiTesting({
  getSettings: () => settings, setSettings: value => { settings = value; }, getAiProfileDraft, getWorkspaceEpoch: () => qqWorkspaceState.workspaceEpoch,
  jpost, aiProfileTestPayload, recordAiTestResult, activeAiDraftProfile, captureAiProfileEditorFields, renderAiModelPriorityList,
});

const {openTranslationConfigModal, closeTranslationConfigModal, openTranslationCredentialsModal, closeTranslationCredentialsModal, saveTranslationConfig} = createTranslationConfig({
  getSettings: () => settings, getAiProfileDraft, setAiProfileDraft, getWorkspaceEpoch: () => qqWorkspaceState.workspaceEpoch,
  renderAIControls, cloneAiProfileDraft, renderAiProfileEditor, activeAiDraftProfile, captureAiProfileEditorFields, captureAiApiKeyDraft,
  localizeUserError, showAlert, jget, jpost, syncLegacyAiConfig, saveAndReload, postBotLifecycle, refreshStatus,
});

// ---------- Discord Bot 配置弹窗 ----------
// 绝不在 localStorage / console 保存或输出 Token；打开时输入框留空，
// Token 留空提交表示保持当前 Token 不变（后端处理）。
const {openDiscordConfigModal, closeDiscordConfigModal, saveDiscordConfig} = createDiscordCredentials({
  jget, jpost, postBotLifecycle, collectCredentialRows, renderCredentialRows, showAlert, refreshStatus,
  markDiscordDisconnected: () => {
    if (statusCache.latestStatus && statusCache.latestStatus.health) {
      statusCache.markDiscordDisconnected(); renderPageCredentialShortcut();
    }
  },
});

const {closeNetworkProxyModal, canHandleNetworkProxyButton, handleNetworkProxyButton} = createNetworkProxy({
  jget, jpost, postBotLifecycle, refreshStatus, showAlert,
});

installForwardingContextMenu();

const keyboardModalClosers = {
  applicationModal: applicationControls.closeApplicationModal,
  personalQQModal: function () { window.WRelayPersonalQQ.close(); },
  confirmModal: hideConfirm,
  bilibiliSourceModal: closeBilibiliSourceModal,
  youtubeSourceModal: closeYoutubeSourceModal,
  filterModal: closeFilterModal,
  relayChannelsModal: closeRelayChannelsModal,
  imageCardModal: closeImageCardModal,
  qqWhitelistModal: closeQQWhitelistModal,
  translationConfigModal: closeTranslationConfigModal,
  translationCredentialsModal: closeTranslationCredentialsModal,
  qqConfigModal: closeQQConfigModal,
  discordConfigModal: closeDiscordConfigModal,
  youtubeApiKeyModal: closeYoutubeApiKeyModal,
  scheduledMessageContentModal: closeScheduledMessageEditor,
  messageTraceModal: closeMessageTraceModal,
  diagnosticModal: closeDiagnosticModal,
  backupRestoreModal: closeBackupRestore,
  networkProxyModal: closeNetworkProxyModal,
  runtimeLogModal: function () { document.getElementById("runtimeLogModal").style.display = "none"; },
  chainDetailModal: closeChainDetailModal,
};
const {canHandleModalButton, handleModalButton} = createModalButtonControls({keyboardModalClosers, acceptConfirm});
const {canHandleBotButton, handleBotButton, handleLogLevelChange} = createBotControls({
  postBotLifecycle, jpost, sleep, refreshStatus, refreshWatchedChainStatuses, renderAutostart, showAlert,
});

const {canHandleTableRowAction, handleTableRowAction} = createTableRowActions({
  getSettings: () => settings, getWorkspaceEpoch: () => qqWorkspaceState.workspaceEpoch,
  openSourceFilterModal, openSourceContentEditor, openUnifiedRelayFilterModal, editGroupDetails, editUserDetails,
  identityName, showConfirmDlg, saveAndReload,
});

const {canHandleConfigurationButton, handleConfigurationButton, canHandleConfigurationChange, handleConfigurationChange} = createConfigurationActions({
  openQQConfigModal, saveQQConfig, openDiscordConfigModal, saveDiscordConfig, openYoutubeApiKeyModal,
  openTranslationConfigModal, openTranslationCredentialsModal, closeTranslationCredentialsModal, saveTranslationConfig,
  syncTranslationFallback, saveAIControls, saveAndReload,
});

const panelNavigation = createPanelNavigation({openExternal: url => openExternal(url), showAlert});
const appearanceActions = createAppearanceActions({renderStatusSheenToggle});

installKeyboardControls({keyboardModalClosers, copyForwardingValue});

const {canHandleForwardingChange, handleForwardingChange} = createForwardingChange({
  getSettings: () => settings, FG_X, FG_BILIBILI, FG_YOUTUBE, FG_QQ, FG_DISCORD, FG_CTX,
  setSourceMembersEnabled, xSourceKey, bilibiliSourceId, youtubeSourceId, updateSourcePollingSetting,
  getActiveFg, memberIdSet, setFgTargetEnabled, activeScheduledMessageGroup, groupInActiveQQBotWorkspace,
  scheduledMessageGroupTargetSelection, setScheduledTargetEnabled, saveAndReload, saveScheduledMessageGroups,
});

const panelEvents = createPanelEventRouter({
  clickRoutes: [
    [canHandleNetworkProxyButton, handleNetworkProxyButton],
    [appearanceActions.canHandleButton, appearanceActions.handleButton],
    [panelNavigation.canHandleTarget, panelNavigation.handleTarget],
    [canHandleModalButton, handleModalButton],
    [button => !!button.dataset.hint, panelNavigation.showHint],
    [button => button.id === "btnApplicationMore", () => applicationControls.openApplicationModal()],
    [button => button.id === "btnUninstallWRelay", () => applicationControls.openInstalledApps()],
    [canHandleProtectionButton, handleProtectionButton],
    [canHandleAiProfileButton, handleAiProfileButton],
    [canHandleAiTestButton, handleAiTestButton],
    [canHandleMessageTraceButton, handleMessageTraceButton],
    [canHandleBackupButton, handleBackupButton],
    [canHandleDiagnosticButton, handleDiagnosticButton],
    [qqShortcuts.canHandleQQShortcut, qqShortcuts.handleQQShortcut],
    [button => button.id === "btnImageCardConfig", () => imageCardSettings.openImageCardModal()],
    [canHandleRelaySourcesButton, handleRelaySourcesButton],
    [filterController.canHandleRelayFilterButton, filterController.handleRelayFilterButton],
    [button => !!button.dataset.fold, handleFoldButton],
    [button => button.dataset.kind === "pageTab", button => setActivePage(button.dataset.page)],
    [isForwardTabAction, handleForwardTabAction],
    [canHandleConfigurationButton, handleConfigurationButton],
    [button => canHandleRegistrationButton(button.id), handleRegistrationButton],
    [canHandleMemberAction, handleMemberAction],
    [canHandleTableRowAction, handleTableRowAction],
    [canHandleRegistrationReviewButton, handleRegistrationReviewButton],
    [panelNavigation.canHandleExternal, panelNavigation.handleExternal],
    [runtimeLog.canHandleButton, runtimeLog.handleButton],
    [button => canHandleBotButton(button.id), handleBotButton],
    [button => button.id === "btnDiscordForwardReaction", button => discordReaction.toggleDiscordForwardReaction(button)],
    [button => isTranslationToggle(button.id), toggleTranslation],
    [button => button.id === "btnInstallUpdate", () => runUpdateAction()],
  ],
  changeRoutes: [
    [appearanceActions.canHandleChange, appearanceActions.handleChange],
    [canHandleConfigurationChange, handleConfigurationChange],
    [element => element.id === "logLevel", handleLogLevelChange],
    [canHandleForwardingChange, handleForwardingChange],
  ],
});
document.addEventListener("click", panelEvents.handleClick);
document.addEventListener("change", panelEvents.handleChange);

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }


const robotStatusController = createRobotStatusController({
  statusRequestGuard, getWorkspace: () => ({owner: qqWorkspaceState.activeQQBotId, epoch: qqWorkspaceState.workspaceEpoch, profile: settings?._profile_bot}),
  getLatestStatus: () => statusCache.latestStatus, setLatestStatus: value => { statusCache.latestStatus = value; },
  jget, renderStatus, refreshWatchedChainStatuses, scheduledMessageEditorFocused,
  isScheduledInteractionActive: () => scheduledWorkspaceState.targetPickerOpen || scheduledWorkspaceState.renameActive,
  renderScheduledMessageExecutionStatuses, setStatusCardAmbient,
});
function refreshStatus() { return robotStatusController.refreshStatus(); }

setupForwardingValueClipping();

const languageRefresh = createLanguageRefresh({
  isInitializing: () => document.body.classList.contains("panel-initializing"), pageCoordinator, statusCache,
  renderXStatus, renderBilibiliStatus, renderYoutubeStatus, renderSteamStatus,
  isDiagnosticOpen: () => document.getElementById("diagnosticModal")?.style.display === "flex", renderDiagnostic,
});
window.addEventListener("wrelay-language-change", languageRefresh.refresh);

const panelStartup = createPanelStartup({
  isDesktopHost: IS_DESKTOP_HOST, updatePollIntervalMs: UPDATE_POLL_INTERVAL_MS, qqWorkspaceState, pageCoordinator, setActivePage,
  beginPanelLoading, endPanelLoading, jget, setSettings: value => { settings = value; }, currentQQBotId,
  renderQQBotWorkspace, renderSettings, renderOverviewCounts, showAlert, refreshWatchedChainStatuses,
  refreshYoutubeStatus, refreshSteamStatus, loadAppInfo, resumeUpdateProgressIfRunning, checkForUpdates,
  refreshChannelNames, refreshStatus, refreshIdentities, refreshXStatus, refreshBilibiliStatus, refreshMaintenance, refreshMessageTrace,
});
function init() { return panelStartup.init(); }

init();
