const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../panel/web/scheduled-pickers.js"), "utf8");
const context = vm.createContext({
  window: {wrelayT: value => value, wrelayMarkup: value => value},
  mcIcon: () => "<svg></svg>",
});
vm.runInContext(source, context);
// The app declares these bindings in a later classic script.
vm.runInContext('const SVG_SCHEDULE_CLOCK = "CLOCK"; const SVG_SCHEDULE_CALENDAR = "CALENDAR";', context);
assert.equal(vm.runInContext('formatScheduledDateTime("2030-02-03T09:07")', context), "2030/02/03 09:07");
assert.equal(vm.runInContext('scheduledPickerDateKey(new Date(2030, 1, 3))', context), "2030-02-03");
assert.equal(vm.runInContext('scheduledPickerParts("time", "08:14").minute', context), 14);
assert.match(vm.runInContext('scheduledDatePickerMarkup("once_at", "datetime", "date")', context), /CALENDAR/);
assert.match(vm.runInContext('scheduledWeekdayPickerMarkup()', context), /data-field="weekday"/);
// The weekday popover lives outside the editor row while open; its change must
// notify the owner of the current draft rather than assigning an old global.
let listener, updates = 0;
const popover = {dataset: {}, parentNode: {insertBefore() {}}, addEventListener: (name, fn) => { if (name === "change") listener = fn; }};
const trigger = {setAttribute() {}};
const picker = {classList: {contains: () => false, add() {}}, querySelector: selector => selector.includes("popover") ? popover : trigger,
  closest: () => ({appendChild() {}})};
context.document = {createComment: () => ({})};
context.closeAllScheduledDatePickers = () => {};
context.updateScheduledWeekdayPickerDisplay = () => {};
context.placeScheduledWeekdayPicker = () => {};
context.openScheduledWeekdayPicker(picker, () => { updates++; });
listener({target: {dataset: {field: "weekday"}}}); assert.equal(updates, 1);
listener({target: {dataset: {field: "other"}}}); assert.equal(updates, 1);
assert.equal(Object.hasOwn(context, "scheduledMessageDraft"), false);
console.log("PASS - scheduled picker helpers and weekday draft coordination");
