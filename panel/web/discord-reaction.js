function createDiscordReaction({getSettings, getActivePage, isDesktopHost, saveAndReload, getWorkspaceEpoch, showAlert}) {
  const delays = [0, 120, 600];
  let saving = false;
  function getLevel(settings) {
    if (settings && settings.discord_forward_reaction === false) return 0;
    const value = Number.isInteger(settings?.discord_reaction_delay_seconds) ? settings.discord_reaction_delay_seconds : 120;
    const safe = value >= 0 && value <= 86400 ? value : 120;
    const index = delays.reduce((best, candidate, i) => Math.abs(candidate - safe) < Math.abs(delays[best] - safe) ? i : best, 0);
    return index + 1;
  }
  function renderDiscordForwardReaction() {
    const level = getLevel(getSettings());
    const labels = ["已关闭", "立即反馈", "延迟 2 分钟", "延迟 10 分钟"];
    const label = window.wrelayT("discord_forward_reaction") + "：" + window.wrelayT(labels[level]);
    const shortcut = document.getElementById("btnDiscordForwardReaction");
    for (const button of [shortcut]) {
      if (!button) continue;
      button.dataset.reactionLevel = String(level);
      button.title = label;
      button.setAttribute("aria-label", label);
      button.disabled = saving || !getSettings();
    }
    if (shortcut) shortcut.hidden = !isDesktopHost || getActivePage() !== "discord";
  }
  async function toggleDiscordForwardReaction() {
    const settings = getSettings();
    if (saving || !settings) return;
    const epoch = getWorkspaceEpoch(), next = (getLevel(settings) + 1) % 4;
    const enabled = settings.discord_forward_reaction, delay = settings.discord_reaction_delay_seconds;
    settings.discord_forward_reaction = next !== 0;
    if (next) settings.discord_reaction_delay_seconds = delays[next - 1];
    saving = true;
    renderDiscordForwardReaction();
    let saved = false;
    try { saved = await saveAndReload(); }
    catch (error) { if (getWorkspaceEpoch() === epoch) showAlert(window.wrelayT("保存失败"), error.message || window.wrelayT("配置保存失败")); }
    finally {
      if (!saved && getSettings() === settings && getWorkspaceEpoch() === epoch) {
        if (enabled === undefined) delete settings.discord_forward_reaction; else settings.discord_forward_reaction = enabled;
        if (delay === undefined) delete settings.discord_reaction_delay_seconds; else settings.discord_reaction_delay_seconds = delay;
      }
      saving = false;
      renderDiscordForwardReaction();
    }
  }
  return {renderDiscordForwardReaction, toggleDiscordForwardReaction};
}
