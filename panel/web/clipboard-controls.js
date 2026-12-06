function createClipboardControls({escapeHtml}) {
function renderIdCell(value) {
  const id = String(value || "");
  const safe = escapeHtml(id);
  const characters = Array.from(id);
  const tailLength = characters.length > 4 ? 4 : 1;
  const prefix = escapeHtml(characters.slice(0, -tailLength).join(""));
  const suffix = escapeHtml(characters.slice(-tailLength).join(""));
  return '<div class="id-cell">' +
    '<span class="mono id-value" role="button" tabindex="0" data-copy-value="' + safe + '" aria-label="' + safe + '"><span class="middle-value-prefix">' + prefix + '</span><span class="middle-value-suffix">' + suffix + '</span></span>' +
    '</div>';
}

async function copyTextToClipboard(value) {
  const text = String(value || "");
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const previousFocus = document.activeElement;
  const field = document.createElement("textarea");
  field.value = text;
  field.style.position = "fixed";
  field.style.opacity = "0";
  document.body.appendChild(field);
  let copied = false;
  try {
    field.select();
    copied = document.execCommand("copy");
  } finally {
    field.remove();
    if (previousFocus && previousFocus.isConnected && previousFocus !== document.body) {
      previousFocus.focus({preventScroll: true});
    }
  }
  if (!copied) throw new Error(window.wrelayT("复制失败"));
}

async function copyForwardingValue(control) {
  try {
    await copyTextToClipboard(control.dataset.copyValue);
    if (window.showWRelayCopyFeedback) window.showWRelayCopyFeedback(control, "已复制");
  } catch (error) {
    if (window.showWRelayCopyFeedback) window.showWRelayCopyFeedback(control, "复制失败");
  }
}

function installForwardingContextMenu() {
  document.addEventListener("contextmenu", async function (event) {
    const value = event.target.closest(".fgsection :is(.middle-value, .id-value)[data-copy-value]");
    if (!value || value.closest(".scheduled-message-schedule")) return;
    event.preventDefault();
    event.stopPropagation();
    await copyForwardingValue(value);
  });
}
// Keep the complete value in the DOM while showing both ends in narrow cells.
function setupForwardingValueClipping() {
  const tableIds = [
    "chanList", "groupList", "userList", "xSourceList", "xGroupList", "xUserList",
    "bilibiliSourceList", "bilibiliGroupList", "youtubeSourceList",
    "youtubeGroupList", "qqFgGroupList", "steamSourceList", "steamGroupList",
    "scheduledGroupMessageTable", "scheduledGroupTargetTable",
  ];
  const bodies = tableIds.map(id => document.querySelector("#" + id + " tbody")).filter(Boolean);
  const observer = new MutationObserver(formatValues);

  function formatValues() {
    observer.disconnect();
    for (const body of bodies) {
      for (const row of body.querySelectorAll("tr:not(.fgempty-row)")) {
        const cells = Array.from(row.cells).slice(2, -1);
        for (const cell of cells) {
          const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
          const nodes = [];
          while (walker.nextNode()) nodes.push(walker.currentNode);
          for (const node of nodes) {
            const value = node.nodeValue;
            const parent = node.parentElement;
            if (!parent || !value.trim() ||
                parent.closest(".middle-value, .id-cell, button, select, textarea, svg, .chan-name-edit, .scheduled-group-message-copy small")) continue;
            const characters = Array.from(value);
            const tailLength = characters.length > 12 ? 4 : characters.length > 4 ? 2 : 1;
            const wrapper = document.createElement("span");
            const prefix = document.createElement("span");
            const suffix = document.createElement("span");
            wrapper.className = "middle-value";
            const copyOverride = parent.closest("[data-copy-value-override]");
            const copyValue = copyOverride ? copyOverride.dataset.copyValueOverride : value;
            wrapper.dataset.copyValue = copyValue;
            wrapper.setAttribute("role", "button");
            wrapper.setAttribute("tabindex", "0");
            wrapper.setAttribute("aria-label", copyValue);
            prefix.className = "middle-value-prefix";
            suffix.className = "middle-value-suffix";
            prefix.textContent = characters.slice(0, -tailLength).join("");
            suffix.textContent = characters.slice(-tailLength).join("");
            wrapper.append(prefix, suffix);
            node.replaceWith(wrapper);
          }
        }
      }
    }
    for (const body of bodies) observer.observe(body, {childList: true, subtree: true});
  }

  formatValues();
}

return {renderIdCell, copyTextToClipboard, copyForwardingValue, installForwardingContextMenu, setupForwardingValueClipping};
}
