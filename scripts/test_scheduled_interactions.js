const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
function node() { return {handlers: {}, addEventListener(name, fn) { (this.handlers[name] ||= []).push(fn); }}; }
const entries = node(), edit = node(), confirm = node(), doc = node(), win = node();
doc.getElementById = id => ({scheduledMessageEntries: entries, btnScheduledMessageEdit: edit, scheduledMessageContentConfirm: confirm})[id];
doc.querySelector = () => null;
const ctx = vm.createContext({document: doc, window: win});
vm.runInContext(fs.readFileSync('panel/web/scheduled-interactions.js', 'utf8'), ctx);
let upload = false, draft, opened, picker, rendered = 0, targetVisibility, groupInit = 0, listInit = 0;
let message = {image_data:'data', image_name:'name', attachment_id:'id', attachment_type:'image', attachment_mime:'mime', attachment_name:'name', attachment_size:10};
const deps = {getUploadPending:()=>upload, setDraft:value=>{draft=value}, getWorkspaceEpoch:()=>7, activeScheduledMessageGroup:()=>({id:42}),
  openScheduledMessageEditor:value=>{opened=value}, initScheduledGroups:()=>groupInit++, initScheduledList:()=>listInit++,
  openScheduledWeekdayPicker:value=>{picker=value}, openScheduledDatePicker(){}, readScheduledMessageEditor:()=>[message],
  openScheduledTargetPicker:value=>{picker=value}, renderScheduledMessageEditor:()=>rendered++, openScheduledImagePreview(){}, closeScheduledImagePreview(){},
  closeAllScheduledDatePickers(){}, closeScheduledDatePicker(){}, closeScheduledWeekdayPicker(){},
  updateScheduledMessageTargetVisibility:(entry,value)=>{targetVisibility=value.target_mode}, handleScheduledEntryChange(){}, confirmScheduledMessageEditor(){}, SCHEDULED_TARGET_MODES:['groups','all']};
ctx.createScheduledInteractions(deps).initScheduledPickers(); assert.equal(groupInit,1); assert.equal(listInit,1);
edit.handlers.click[0](); assert.equal(opened.groupId,'42'); assert.equal(opened.epoch,7);
const entry={dataset:{index:'0'}};
const click = (selector, selected) => entries.handlers.click[0]({target:{closest:s=>s===selector?selected:null}, preventDefault(){}, stopPropagation(){}});
click('.scheduled-message-target-manage',{closest:()=>entry}); assert.equal(picker,0); assert.equal(draft[0],message);
click('.scheduled-message-image-remove',{closest:()=>entry}); assert.equal(message.attachment_id,''); assert.equal(message.attachment_size,0); assert.equal(rendered,1);
upload=true; message.attachment_id='still'; click('.scheduled-message-image-remove',{closest:()=>entry}); assert.equal(message.attachment_id,'still'); assert.equal(rendered,1);
upload=false; const weekday={}; click('.scheduled-message-weekday-trigger',{closest:()=>weekday}); assert.equal(picker,weekday);
entries.handlers.change[0]({target:{dataset:{field:'target_mode'}, value:'invalid', closest:()=>entry}}); assert.equal(message.target_mode,'groups'); assert.equal(targetVisibility,'groups');
entries.handlers.change[0]({target:{dataset:{field:'target_mode'}, value:'all', closest:()=>entry}}); assert.equal(message.target_mode,'all');
console.log('PASS - scheduled editor interaction routing and draft coordination');
