function createPanelNavigation({openExternal, showAlert}) {
  const externalLinks = new Map([
    ["btnQQPlatform", "https://q.qq.com/qqbot/dashboard/"],
    ["btnDiscordDev", "https://discord.com/developers/home"],
    ["personalQQNapCat", "https://napneko.github.io/"],
    ["personalQQSnowLuma", "https://github.com/SnowLuma/SnowLuma"],
    ["btnYoutubeApiKeyCreate", "https://console.cloud.google.com/apis/credentials"],
  ]);
  function canHandleTarget(button) { return !!button.dataset.scrollTarget || !!button.dataset.actionTarget; }
  function handleTarget(button) {
    if (button.dataset.scrollTarget) {
      const target = document.getElementById(button.dataset.scrollTarget);
      if (target) target.scrollIntoView({block: "start", behavior: "auto"});
    } else if (button.dataset.actionTarget) {
      const target = document.getElementById(button.dataset.actionTarget);
      if (target) target.click();
    }
  }
  function showHint(button) {
    const tip = document.getElementById(button.dataset.hint);
    showAlert(button.dataset.title, (tip && tip.textContent) || window.wrelayT("当前无附加说明。"));
  }
  function canHandleExternal(button) { return externalLinks.has(button.id); }
  function handleExternal(button) { if (externalLinks.has(button.id)) openExternal(externalLinks.get(button.id)); }
  return {canHandleTarget, handleTarget, showHint, canHandleExternal, handleExternal};
}
