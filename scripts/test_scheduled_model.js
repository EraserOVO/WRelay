const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const ctx = vm.createContext({}); vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/scheduled-model.js"), "utf8"), ctx);
const model = ctx.createScheduledModel({getSettings: () => ({qq_group_openids: [{openid: "1", enabled: false}, {openid: "2", enabled: true}],
  qq_forwarding_groups: [{id: "f", groups: ["1", "2"]}]}), scheduledLocalDateTimeValue: () => "2030-01-01T09:00",
  SCHEDULED_TARGET_MODES: ["groups", "forward_group", "all"]});
const groups = model.normalizeScheduledMessageGroups({messages: [{id: "a", content: "one", target_mode: "forward_group", forward_groups: ["f"]},
  {id: "b", content: "two", target_mode: "forward_group", forward_groups: ["f"]}, {id: "c", target_mode: "all"}]});
assert.equal(groups.length, 2); assert.equal(groups[0].messages.length, 2); assert.equal(groups[0].disabled_target_groups[0], "1");
assert.equal(groups[0].messages[0].target_mode, undefined); assert.equal(groups[1].target_mode, "all");
const entry = model.normalizeScheduledMessages({messages: [{interval_hours: 99, interval_minutes: -3, weekdays: [9], send_time: "99:99", title: "a\nb"} ]})[0];
assert.equal(entry.interval_hours, 23); assert.equal(entry.interval_minutes, 0); assert.equal(entry.weekdays[0], 0); assert.equal(entry.send_time, "09:00"); assert.equal(entry.title, "ab");
const legacy = model.normalizeScheduledMessages({content: "legacy", schedule_mode: "monthly", anchor_date: "2030-04-16"})[0];
assert.equal(legacy.calendar_type, "monthly"); assert.equal(legacy.day_of_month, 16);
let epoch = 7, active = "g";
const items = [{id: "g", messages: [{id: "a", size: 4}, {id: "b", size: 6}]}];
const settings = {qq_forwarding_groups: [{id: "f", groups: ["1", "2"]}, {id: "paused", enabled: false, groups: ["3"]}]};
const targetModel = ctx.createScheduledModel({getSettings: () => settings, getGroupsDraft: () => items,
  getActiveGroupId: () => active, getWorkspaceEpoch: () => epoch, scheduledMessageAttachmentBytes: item => item.size || 0});
assert.equal(targetModel.activeScheduledMessageGroup(), items[0]);
const target = {groupId: "g", messageId: "a", epoch: 7};
assert.equal(targetModel.resolveScheduledMessageTarget(target).index, 0);
assert.equal(targetModel.scheduledAttachmentBytesExcept(targetModel.resolveScheduledMessageTarget(target)), 6);
items[0].messages.push({id: "a"}); assert.equal(targetModel.resolveScheduledMessageTarget(target), null); items[0].messages.pop();
items.push({id: "g", messages: []}); assert.equal(targetModel.resolveScheduledMessageTarget(target), null); items.pop();
epoch++; assert.equal(targetModel.resolveScheduledMessageTarget(target), null);
const selection = targetModel.scheduledMessageGroupTargetSelection({target_mode: "forward_group", forward_groups: ["f", "paused"]}, []);
assert.deepEqual(Array.from(selection.ids), ["1", "2"]);
const group = {disabled_target_groups: ["1"]}; targetModel.setScheduledTargetEnabled(group, "1", true); assert.equal(targetModel.scheduledTargetEnabled(group, "1"), true);
console.log("PASS - scheduled model normalization and legacy routes");
