function createForwardPaneFold() {
const FORWARDING_PANE_PAIRS = [
  ["discordChannelContent", "discordGroupContent"],
  ["xSourceContent", "xGroupContent"],
  ["bilibiliSourceContent", "bilibiliGroupContent"],
  ["youtubeSourceContent", "youtubeGroupContent"],
  ["steamSourceContent", "steamGroupContent"],
  ["qqFgGroupContent", "userContent"],
  ["scheduledGroupMessageContent", "scheduledGroupTargetContent"],
];

function setForwardingPaneFold(id, collapsed) {
  const pair = FORWARDING_PANE_PAIRS.find(items => items.includes(id));
  if (!pair) return false;
  for (const item of pair) {
    const pane = document.getElementById(item);
    const button = document.querySelector('.foldbtn[data-fold="' + item + '"]');
    if (!pane || !button) continue;
    pane.style.display = collapsed ? "none" : "";
    button.classList.toggle("folded", collapsed);
    button.setAttribute("aria-expanded", String(!collapsed));
  }
  return true;
}

function handleFoldButton(button) {
  const pane = document.getElementById(button.dataset.fold);
  const folded = pane.style.display === "none";
  if (!setForwardingPaneFold(button.dataset.fold, !folded)) {
    pane.style.display = folded ? "" : "none";
    button.classList.toggle("folded", !folded);
    button.setAttribute("aria-expanded", String(folded));
  }
}
return {setForwardingPaneFold, handleFoldButton};
}
