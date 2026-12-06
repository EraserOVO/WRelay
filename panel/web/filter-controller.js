function createFilterController({getSettings, getWorkspaceEpoch, findSourceById, prepareFilterModal, renderMultiLinkScopeSwitch, MANUAL_RELAY_SCOPE_META, filterModel}) {
let filterEditScope = "channel", filterSourceTarget = null, filterManualTarget = null;
function renderUnifiedRelayFilter() {
  const settings = getSettings();
  const scopes = {qq_c2c_relay_filter: "relay", x_c2c_relay_filter: "xrelay", bilibili_c2c_relay_filter: "birelay", steam_c2c_relay_filter: "steamrelay"};
  document.querySelectorAll("#userBody .manual-relay-filter").forEach(function (button) {
    const user = (settings.qq_user_openids || []).find(item => String(item.openid) === button.closest("tr").dataset.id);
    const active = Object.keys(scopes).some(function (key) {
      const scope = scopes[key];
      return filterModel.filterConfigActive(user && Object.hasOwn(user, key) ? user[key] : settings[key], false, filterModel.FILTER_SUPPORTED_MESSAGE_TYPES[scope], scope);
    });
    button.classList.toggle("filter-active", active);
  });
}
function openSourceFilterModal(scope, sourceId) {
  const source = findSourceById(scope, sourceId);
  if (!source) return;
  filterEditScope = scope;
  filterSourceTarget = {id: sourceId, epoch: getWorkspaceEpoch()};
  let label = source.name || source.value || "";
  if (scope === "channel") label = "# " + (source.name || sourceId);
  if (scope === "xsource") label = "@" + sourceId;
  if (scope === "bsource") label = String(source.value || "");
  prepareFilterModal(source, label);
}

function renderFilterScopeTabs() {
  const tabs = document.getElementById("filterScopeTabs");
  if (!tabs) return;
  const show = !!MANUAL_RELAY_SCOPE_META[filterEditScope];
  tabs.style.display = show ? "flex" : "none";
  if (!show) return;
  renderMultiLinkScopeSwitch(tabs, "scope", filterEditScope);
}

function openUnifiedRelayFilterModal(userId) {
  filterManualTarget = {id: String(userId), epoch: getWorkspaceEpoch()};
  switchRelayFilterTab("relay");
}

function switchRelayFilterTab(scope) {
  const meta = MANUAL_RELAY_SCOPE_META[scope];
  const user = filterManualTarget && (getSettings().qq_user_openids || []).find(item => String(item.openid) === filterManualTarget.id);
  if (!meta || !user || filterManualTarget.epoch !== getWorkspaceEpoch()) return;
  filterEditScope = scope;
  filterSourceTarget = null;
  prepareFilterModal((Object.hasOwn(user, meta.key) ? user[meta.key] : getSettings()[meta.key]) || {}, meta.label);
  renderFilterScopeTabs();
}

function closeFilterModal() {
  document.getElementById("filterModal").style.display = "none";
  filterSourceTarget = null;
  filterManualTarget = null;
  filterEditScope = "channel";
}

function getState() { return {filterEditScope, filterSourceTarget, filterManualTarget}; }
function canHandleRelayFilterButton(button) {
  return !!button.dataset.scope && !!MANUAL_RELAY_SCOPE_META[button.dataset.scope];
}
function handleRelayFilterButton(button) { switchRelayFilterTab(button.dataset.scope); }
return {getState, renderUnifiedRelayFilter, openSourceFilterModal, renderFilterScopeTabs, openUnifiedRelayFilterModal, switchRelayFilterTab, closeFilterModal, canHandleRelayFilterButton, handleRelayFilterButton};
}
