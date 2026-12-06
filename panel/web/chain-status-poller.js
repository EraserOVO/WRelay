function createChainStatusPoller({currentQQBotId, getWorkspaceEpoch, jget, renderYoutubeStatus, renderSteamStatus}) {
const watchedChainStatusRequests = new Map();
function refreshWatchedChainStatus(service, render, force) {
  const owner = currentQQBotId();
  const epoch = getWorkspaceEpoch();
  const previous = watchedChainStatusRequests.get(service);
  if (!force && previous?.owner === owner && previous.epoch === epoch) return previous.promise;
  const request = {owner, epoch};
  watchedChainStatusRequests.set(service, request);
  request.promise = jget("/api/" + service + "/status?bot_id=" + encodeURIComponent(owner))
    .catch(() => ({ok: false, bot_running: true}))
    .then(function (data) {
      if (watchedChainStatusRequests.get(service) === request && owner === currentQQBotId() && epoch === getWorkspaceEpoch()) {
        render(data || {ok: false, bot_running: true});
      }
    }).finally(function () {
      if (watchedChainStatusRequests.get(service) === request) watchedChainStatusRequests.delete(service);
    });
  return request.promise;
}

function refreshYoutubeStatus(force = false) {
  return refreshWatchedChainStatus("youtube", renderYoutubeStatus, force);
}

function refreshSteamStatus(force = false) {
  return refreshWatchedChainStatus("steam", renderSteamStatus, force);
}

function refreshWatchedChainStatuses(force = false) {
  return Promise.all([refreshYoutubeStatus(force), refreshSteamStatus(force)]);
}

return {refreshYoutubeStatus, refreshSteamStatus, refreshWatchedChainStatuses};
}
