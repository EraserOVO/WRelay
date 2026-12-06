function createModalButtonControls({keyboardModalClosers, acceptConfirm}) {
  function canHandleModalButton(button) {
    return button.id === "confirmOk" || button.classList.contains("modal-x") || !!button.dataset.close;
  }
  async function handleModalButton(button) {
    if (button.id === "confirmOk") { await acceptConfirm(); return; }
    const closer = keyboardModalClosers[button.dataset.close];
    if (closer) closer();
  }
  return {canHandleModalButton, handleModalButton};
}

function installKeyboardControls({keyboardModalClosers, copyForwardingValue}) {
const keyboardModalSaveButtons = {
  personalQQModal: "personalQQSave",
  bilibiliSourceModal: "bilibiliSourceSave",
  youtubeSourceModal: "youtubeSourceSave",
  filterModal: "filterSave",
  relayChannelsModal: "relayChannelsSave",
  translationCredentialsModal: "translationConfigSave",
  qqConfigModal: "qqConfigSave",
  discordConfigModal: "discordConfigSave",
  networkProxyModal: "networkProxySave",
  youtubeApiKeyModal: "youtubeApiKeySave",
  scheduledMessageContentModal: "scheduledMessageContentConfirm",
};

document.addEventListener("keydown", async function (event) {
  if (event.defaultPrevented || event.isComposing) return;
  const focused = document.activeElement;
  const visibleModal = Object.keys(keyboardModalClosers).map(id => document.getElementById(id))
    .find(modal => modal && getComputedStyle(modal).display !== "none");
  if (event.key === "Tab" && visibleModal) {
    const controls = [...visibleModal.querySelectorAll('button, input, select, textarea, a[href], [tabindex="0"]')]
      .filter(el => !el.disabled && el.getClientRects().length);
    const first = controls[0], last = controls[controls.length - 1];
    if (first && (!visibleModal.contains(focused) || (event.shiftKey ? focused === first : focused === last))) {
      event.preventDefault(); (event.shiftKey ? last : first).focus();
    }
    return;
  }
  // Checkboxes enable routing; they are never deletion selections. Only a
  // focused delete action with an existing confirmation flow accepts Delete.
  if (event.key === "Delete" && !event.ctrlKey && !event.altKey && !event.metaKey &&
      focused?.matches('button[data-kind="fgDel"], button[data-kind="userDel"], button[data-kind="xUserDel"]') && !focused.disabled &&
      !Object.keys(keyboardModalClosers).some(id => {
        const modal = document.getElementById(id);
        return modal && getComputedStyle(modal).display !== "none";
      })) {
    event.preventDefault(); focused.click(); return;
  }
  if (focused?.matches(".fgsection :is(.middle-value, .id-value)[data-copy-value]") &&
      (((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "c" && !window.getSelection()?.toString()) ||
       (!event.ctrlKey && !event.metaKey && !event.altKey && (event.key === "Enter" || event.key === " ")))) {
    event.preventDefault();
    copyForwardingValue(focused);
    return;
  }
  if ((event.key === "Enter" || event.key === " ") && focused?.matches(".chan-name-edit")) {
    event.preventDefault(); focused.click(); return;
  }
  if (event.key === "Escape") {
    if (window.dismissWRelayTooltip?.()) { event.preventDefault(); return; }
    const modalId = Object.keys(keyboardModalClosers).find(function (id) {
      const modal = document.getElementById(id);
      return modal && getComputedStyle(modal).display !== "none";
    });
    if (modalId) {
      event.preventDefault();
      keyboardModalClosers[modalId]();
    }
    return;
  }
  if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "s") return;
  const modalId = Object.keys(keyboardModalClosers).find(function (id) {
    const modal = document.getElementById(id);
    return modal && getComputedStyle(modal).display !== "none";
  });
  if (modalId) {
    const saveButtonId = modalId === "confirmModal" && document.getElementById("confirmOk").dataset.saveForm === "true"
      ? "confirmOk" : keyboardModalSaveButtons[modalId];
    const saveButton = saveButtonId && document.getElementById(saveButtonId);
    if (saveButton && !saveButton.disabled) { event.preventDefault(); saveButton.click(); }
    return;
  }
  const active = document.activeElement;
  if (active && ["xRsshubBase", "xPollInterval", "bilibiliRsshubBase", "bilibiliPollInterval", "youtubePollInterval"].includes(active.id)) {
    event.preventDefault();
    active.dispatchEvent(new Event("change", {bubbles: true}));
    return;
  }

});

}
