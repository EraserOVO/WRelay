function createPreviewShortcuts({showMaintenance, toggleFailure, showUpdate, clear, openBackup}) {
  const shortcuts = [
    ["wrelayreminder", showMaintenance], ["wrelayfail", toggleFailure],
    ["wrelayupdate", showUpdate], ["wrelayclear", clear], ["wrelaybackup", openBackup],
  ];
  const buffers = shortcuts.map(() => "");
  function reset() { buffers.fill(""); }
  function handleKeydown(event) {
    const target = event.target;
    if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing ||
        (target && (target.isContentEditable || target.closest("input, textarea, select, [contenteditable='true']")))) {
      reset();
      return;
    }
    if (event.key.length !== 1 || event.repeat) return;
    const key = event.key.toLowerCase();
    shortcuts.forEach(function ([code], index) { buffers[index] = (buffers[index] + key).slice(-code.length); });
    shortcuts.forEach(function ([code, action], index) {
      if (buffers[index] === code) { buffers[index] = ""; action(); }
    });
  }
  function install() { document.addEventListener("keydown", handleKeydown); }
  return {install, reset};
}
