function createCredentialControls({escapeHtml, showConfirmDlg}) {
function collectCredentialRows(container, valueName) {
  return [...container.querySelectorAll('.credential-entry')].map(row => ({id: row.dataset.id,
    enabled: row.querySelector('input[type="checkbox"]').checked, [valueName]: row.querySelector('input[type="password"], input[type="text"]').value}));
}
function renderCredentialRows(container, items, valueName, label) {
  container.innerHTML = items.map((item, index) => '<div class="credential-card credential-entry" data-id="' + escapeHtml(item.id || "") + '">' +
    '<input type="checkbox" aria-label="' + window.wrelayT("启用此配置") + '"' + (item.enabled !== false ? ' checked' : '') + '>' +
    '<label class="form-field">' + window.wrelayT(label) + (item.id ? window.wrelayT("（留空保留原密钥）") : '') + '<input type="password" autocomplete="new-password" value="' + escapeHtml(item[valueName] || "") + '"></label>' +
    '<button type="button" class="danger rowicon" data-credential-remove="' + index + '" aria-label="' + window.wrelayT("删除此配置") + '" title="' + window.wrelayT("删除此配置") + '">' + mcIcon("delete-2", 16) + '</button></div>').join("");
}
function secretToggleLabel(input, visible) {
  const name = input.closest("#youtubeApiKeyEntries") ? "API Key" : "密钥";
  return (visible ? "隐藏" : "显示") + " " + name;
}

function enhanceSecretInput(input) {
  if (!input || input.type !== "password" || input.closest(".secret-input-wrap") || !input.parentNode) return;
  const parent = input.parentNode;
  const wrap = document.createElement("span");
  wrap.className = "secret-input-wrap";
  parent.insertBefore(wrap, input);
  wrap.appendChild(input);

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "secret-input-toggle";
  toggle.setAttribute("aria-label", secretToggleLabel(input, false));
  toggle.title = secretToggleLabel(input, false);
  toggle.setAttribute("aria-pressed", "false");
  toggle.innerHTML = mcIcon("eye", 18);
  wrap.appendChild(toggle);
}

function enhanceSecretInputs(root) {
  if (root.nodeType === Node.ELEMENT_NODE && root.matches('input[type="password"]')) enhanceSecretInput(root);
  if (root.querySelectorAll) root.querySelectorAll('input[type="password"]').forEach(enhanceSecretInput);
}

enhanceSecretInputs(document);
document.addEventListener("click", function (event) {
  const toggle = event.target.closest(".secret-input-toggle");
  if (!toggle) return;
  const input = toggle.closest(".secret-input-wrap")?.querySelector("input");
  if (!input) return;
  const visible = input.type === "password";
  input.type = visible ? "text" : "password";
  toggle.setAttribute("aria-pressed", String(visible));
  toggle.setAttribute("aria-label", secretToggleLabel(input, visible));
  toggle.title = secretToggleLabel(input, visible);
  toggle.innerHTML = mcIcon(visible ? "eye-close" : "eye", 18);
});
new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(node => {
  if (node.nodeType === Node.ELEMENT_NODE) enhanceSecretInputs(node);
}))).observe(document.body, {childList: true, subtree: true});

function editCredentialList(containerId, valueName, label, addId) {
  const container = document.getElementById(containerId);
  document.getElementById(addId).addEventListener("click", () => {
    const entries = collectCredentialRows(container, valueName);
    entries.push({id: "", enabled: true, [valueName]: ""});
    renderCredentialRows(container, entries, valueName, label);
  });
  container.addEventListener("click", event => {
    const target = event.target.closest("[data-credential-remove]");
    if (!target) return;
    const index = Number(target.dataset.credentialRemove);
    showConfirmDlg(window.wrelayT("删除配置"), window.wrelayT("删除这条配置？保存后生效。"), () => {
      const entries = collectCredentialRows(container, valueName);
      entries.splice(index, 1);
      renderCredentialRows(container, entries, valueName, label);
    }, "删除");
  });
}
return {collectCredentialRows, renderCredentialRows, editCredentialList};
}
