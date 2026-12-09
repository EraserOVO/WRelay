const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const image = {removeAttribute() {}, hidden: true}, status = {hidden: true, textContent: ""};
const preview = {id: "scheduledMessageCardPreview", hidden: true, style: {}, offsetWidth: 100, offsetHeight: 100,
  querySelector: selector => selector === "img" ? image : status};
const row = {dataset: {id: "m"}}, list = {dataset: {groupId: "g"}};
const anchor = {disabled: false, closest: s => s.startsWith("tr") ? row : list, setAttribute() {}, removeAttribute() {},
  getBoundingClientRect: () => ({left: 20, top: 150, bottom: 180, width: 50})};
let calls = 0, revoked = [], settings = {image_card_enabled: true};
const ctx = vm.createContext({document: {getElementById: () => preview}, window: {innerWidth: 800, innerHeight: 600, addEventListener() {}, wrelayT: x => x},
  URL: {createObjectURL: () => "blob:" + ++calls, revokeObjectURL: url => revoked.push(url)},
  fetch: async () => ({ok: true, blob: async () => ({}), headers: {get: () => "2"}})});
vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/scheduled-preview.js"), "utf8"), ctx);
const api = ctx.createScheduledPreview({getGroups: () => [{id: "g", messages: [{id: "m", content: "hello"}]}], getDraft: () => [],
  getSettings: () => settings, getPanelToken: () => "token", currentQQBotId: () => "bot", scheduledImageDataSize: () => 0,
  ensurePanelToken: async () => {}, withActiveQQBot: x => x});
(async () => { await api.showScheduledMessageCardPreview(anchor); assert.equal(image.src, "blob:1"); assert.equal(status.hidden, false);
  api.closeScheduledMessageCardPreview(); await api.showScheduledMessageCardPreview(anchor); assert.equal(calls, 1, "second preview uses cache");
  settings = {image_card_enabled: true, image_card_theme: "light"}; api.closeScheduledMessageCardPreview(); await api.showScheduledMessageCardPreview(anchor);
  assert.equal(calls, 2, "theme change invalidates cache key"); settings.scheduled_image_card_show_link_qr = false; api.closeScheduledMessageCardPreview(); await api.showScheduledMessageCardPreview(anchor); assert.equal(calls, 3, "scheduled QR change invalidates cache key"); api.clearScheduledMessageCardPreviewCache(); assert.deepEqual(revoked, ["blob:1", "blob:2", "blob:3"]);
  console.log("PASS - scheduled card preview cache and cleanup"); })().catch(e => { console.error(e); process.exitCode = 1; });
