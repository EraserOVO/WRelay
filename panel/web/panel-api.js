function createPanelApi({getActiveQQBotId}) {
let panelToken = "";

async function ensurePanelToken() {
  if (panelToken) return panelToken;
  const r = await fetch("/api/auth/bootstrap", {
    headers: {"Accept": "application/json"},
  });
  const data = await r.json();
  if (!r.ok || !data.token) throw new Error(data.msg || window.wrelayT("面板认证失败"));
  panelToken = data.token;
  return panelToken;
}

function withActiveQQBot(url) {
  if (getActiveQQBotId() && url.startsWith("/api/") && !/[?&]bot_id=/.test(url)) {
    return url + (url.includes("?") ? "&" : "?") + "bot_id=" + encodeURIComponent(getActiveQQBotId());
  }
  return url;
}

async function jget(url) {
  url = withActiveQQBot(url);
  await ensurePanelToken();
  const r = await fetch(url, {
    headers: {"X-WRelay-Token": panelToken},
  });
  return r.json();
}
async function jpost(url, body) {
  url = withActiveQQBot(url);
  await ensurePanelToken();
  const r = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-WRelay-Token": panelToken,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return r.json();
}
function getPanelToken() { return panelToken; }
return {ensurePanelToken, withActiveQQBot, jget, jpost, getPanelToken};
}
