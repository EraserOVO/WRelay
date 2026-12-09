function createImageCardSettings({getSettings, saveAndReloadWithImageCard, showAlert}) {
function renderImageCardSettings() {
  const enabled = getSettings()?.image_card_enabled !== false;
  const light = getSettings()?.image_card_theme === "light";
  const showLinkQr = getSettings()?.image_card_show_link_qr !== false;
  const showScheduledQr = (getSettings()?.scheduled_image_card_show_link_qr ?? getSettings()?.image_card_show_link_qr) !== false;
  const cardButton = document.getElementById("btnImageCardToggle");
  const lightButton = document.getElementById("btnImageCardLightToggle");
  const linkQrButton = document.getElementById("btnImageCardLinkQrToggle");
  const scheduledQrButton = document.getElementById("btnScheduledCardLinkQrToggle");
  [[cardButton, enabled], [lightButton, light], [linkQrButton, showLinkQr], [scheduledQrButton, showScheduledQr]].forEach(function ([button, on]) {
    if (!button) return;
    button.checked = on;
  });
  [lightButton, linkQrButton, scheduledQrButton].forEach(function (button) {
    if (!button) return;
    button.disabled = !enabled;
    button.closest("label")?.classList.toggle("disabled", !enabled);
  });
}

function openImageCardModal() {
  renderImageCardSettings();
  document.getElementById("imageCardModal").style.display = "flex";
}

function closeImageCardModal() {
  document.getElementById("imageCardModal").style.display = "none";
}

document.getElementById("imageCardModal").addEventListener("click", function (event) {
  if (event.target === this) closeImageCardModal();
});

async function saveImageCardOption(input) {
  if (!getSettings()) { renderImageCardSettings(); return; }
  const changes = input.id === "btnImageCardToggle"
    ? {image_card_enabled: input.checked}
    : input.id === "btnImageCardLinkQrToggle"
      ? {image_card_show_link_qr: input.checked}
      : input.id === "btnScheduledCardLinkQrToggle"
        ? {scheduled_image_card_show_link_qr: input.checked}
      : {image_card_theme: input.checked ? "light" : "dark"};
  const inputs = [document.getElementById("btnImageCardToggle"), document.getElementById("btnImageCardLightToggle"), document.getElementById("btnImageCardLinkQrToggle"), document.getElementById("btnScheduledCardLinkQrToggle")];
  inputs.forEach(control => { control.disabled = true; });
  try {
    await saveAndReloadWithImageCard(changes);
  } catch (error) {
    showAlert(window.wrelayT("保存失败"), window.wrelayT("无法连接管理服务，请稍后重试。"));
  } finally {
    inputs.forEach(control => { control.disabled = false; });
    renderImageCardSettings();
  }
}

document.getElementById("btnImageCardToggle").addEventListener("change", function () { void saveImageCardOption(this); });
document.getElementById("btnImageCardLightToggle").addEventListener("change", function () { void saveImageCardOption(this); });
document.getElementById("btnImageCardLinkQrToggle").addEventListener("change", function () { void saveImageCardOption(this); });
document.getElementById("btnScheduledCardLinkQrToggle").addEventListener("change", function () { void saveImageCardOption(this); });

return {renderImageCardSettings, openImageCardModal, closeImageCardModal, saveImageCardOption};
}
