const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const ctx = vm.createContext({}); vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/chain-status-poller.js"), "utf8"), ctx);
let owner = "a", epoch = 1, requests = [], youtube = [], steam = [];
const poller = ctx.createChainStatusPoller({currentQQBotId: () => owner, getWorkspaceEpoch: () => epoch,
  jget: url => new Promise((resolve, reject) => requests.push({url, resolve, reject})), renderYoutubeStatus: data => youtube.push(data), renderSteamStatus: data => steam.push(data)});
(async () => { const first = poller.refreshYoutubeStatus(), same = poller.refreshYoutubeStatus(); assert.equal(first, same); assert.equal(requests.length, 1);
  const forced = poller.refreshYoutubeStatus(true); assert.equal(requests.length, 2); requests[0].resolve({value: "old"}); await first; assert.equal(youtube.length, 0);
  requests[1].resolve({value: "new"}); await forced; assert.equal(youtube[0].value, "new");
  const old = poller.refreshSteamStatus(); owner = "b"; epoch++; requests[2].resolve({value: "other account"}); await old; assert.equal(steam.length, 0);
  const next = poller.refreshSteamStatus(); assert.match(requests[3].url, /bot_id=b/); requests[3].reject(Error("offline")); await next;
  assert.equal(steam[0].ok, false); assert.equal(steam[0].bot_running, true);
  console.log("PASS - chain polling deduplication and workspace isolation"); })().catch(e => { console.error(e); process.exitCode = 1; });
