const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const ctx = vm.createContext({}); vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/forward-order.js"), "utf8"), ctx);
const x = {sources: ["a", "b"], groups: ["1", "other", "2"]}, discord = {channels: ["a", "b"], groups: ["1", "2"]};
const scheduled = {messages: [{id: "m1"}, {id: "m2"}], target_mode: "groups", target_groups: ["1", "2"]};
const settings = {qq_group_openids: [{openid: "1", owner: true}, {openid: "other", owner: false}, {openid: "2", owner: true}],
  discord_channels: [{id: "a"}, {id: "hidden"}, {id: "b"}], qq_user_openids: [], scheduled_message: {}};
const api = ctx.createForwardOrder({getSettings: () => settings, getScheduledGroups: () => [scheduled], activeScheduledMessageGroup: () => scheduled,
  getActiveFg: value => value, groupInActiveQQBotWorkspace: value => !!value?.owner, FG_X: x, FG_BILIBILI: x, FG_YOUTUBE: x, FG_DISCORD: discord});
assert.equal(api.applyDndOrder("xXGroupBody", ["2", "1"]), true); assert.equal(x.groups.join(","), "2,other,1");
assert.equal(api.applyDndOrder("chanBody", ["b", "a"]), true); assert.equal(settings.discord_channels.map(x => x.id).join(","), "b,hidden,a");
assert.equal(api.applyDndOrder("scheduledGroupMessageList", ["m2", "m1"]), true); assert.equal(scheduled.messages[0].id, "m2");
assert.equal(api.applyDndOrder("scheduledGroupMessageList", ["m1", "m1"]), false); assert.equal(scheduled.messages[0].id, "m2");
assert.equal(api.applyDndOrder("scheduledGroupTargetList", ["2", "1"]), true); assert.equal(scheduled.target_groups.join(","), "2,1");
scheduled.target_mode = "all"; assert.equal(api.applyDndOrder("scheduledGroupTargetList", ["1", "2"]), false);
console.log("PASS - forwarding and scheduled table order");
