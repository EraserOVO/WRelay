const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
function node() { return {children: [], style: {}, dataset: {}, handlers: {}, set innerHTML(x) { this._html = x; this.children = []; },
  get innerHTML() { return this._html; }, appendChild(x) { this.children.push(x); }, contains(x) { return this.children.includes(x); }, setAttribute() {}, addEventListener(name, fn) { this.handlers[name] = fn; }}; }
const body = node(), title = node(), modal = node(), elements = {confirmBody: body, confirmTitle: title, confirmModal: modal};
const ctx = vm.createContext({document: {getElementById: id => elements[id], createElement: () => node()}, window: {wrelayT: s => s, wrelayMarkup: s => s}});
vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/registration-review.js"), "utf8"), ctx);
let epoch = 1;
let get = async () => list, post = async (_url, data) => { posts.push(data); return {ok: true, settings: {new: true}}; };
let list = {groups: [{openid: "<group>", application_code: "AB-123", qq_id: "5"}], users: []}, saved, alerts = [], posts = [];
const api = ctx.createRegistrationReview({getWorkspaceEpoch: () => epoch, jget: (...args) => get(...args), jpost: (...args) => post(...args),
  setSettings: x => { saved = x; }, renderSettings() {}, refreshIdentities: async () => {}, showAlert: (...x) => alerts.push(x), setConfirmButtons() {},
  escapeHtml: x => String(x).replace(/</g, "&lt;"), SVG_ORIGINAL_ON: "+", SVG_ORIGINAL_OFF: "-"});
(async () => { assert.equal(api.canHandleRegistrationReviewButton({id: "unknown"}), false); assert.equal(api.canHandleRegistrationReviewButton({id: "btnSync"}), true); await api.handleRegistrationReviewButton({id: "btnSync"}); assert.equal(modal.style.display, "flex"); assert.match(title.textContent, /群注册审核/);
  const filter = body.children[1], noMatch = body.children[2], row = body.children[3]; assert.match(row.children[0].innerHTML, /&lt;group>/);
  filter.value = "zzz"; filter.handlers.input(); assert.equal(row.hidden, true); assert.equal(noMatch.style.display, "block");
  filter.value = "ab 123"; filter.handlers.input(); assert.equal(row.hidden, false); row.children[1].handlers.click();
  await new Promise(resolve => setImmediate(resolve)); assert.equal(posts[0].kind, "groups"); assert.equal(posts[0].action, "approve"); assert.equal(saved.new, true);
  assert.equal(api.canHandleRegistrationReviewButton({id: "btnSyncUsers"}), true); await api.handleRegistrationReviewButton({id: "btnSyncUsers"}); assert.match(title.textContent, /用户注册审核/); assert.equal(body.children[0].textContent, "暂无待审核申请");
  let resolveGet; get = () => new Promise(resolve => { resolveGet = resolve; });
  const staleList = api.openRegistrationReview("groups"); epoch++;
  resolveGet(list); await staleList; assert.equal(title.textContent, "加载中…");
  get = async () => list; await api.openRegistrationReview("groups");
  const oldRow = body.children[3]; let resolvePost;
  post = () => new Promise(resolve => { resolvePost = resolve; });
  oldRow.children[1].handlers.click(); epoch++; const current = {current: true}; saved = current;
  resolvePost({ok: true, settings: {stale: true}}); await new Promise(resolve => setImmediate(resolve));
  assert.equal(saved, current);
  get = () => new Promise(resolve => { resolveGet = resolve; });
  const replaced = api.openRegistrationReview("groups"); body.innerHTML = "other modal"; title.textContent = "other modal";
  resolveGet(list); await replaced; assert.equal(title.textContent, "other modal");
  assert.equal(alerts.length, 0); console.log("PASS - registration review filtering and approval"); })().catch(e => { console.error(e); process.exitCode = 1; });
