const assert=require('assert'),fs=require('fs'),vm=require('vm');
const fields={title:{value:'a\nb'},content:{value:'text'},schedule_type:{value:'once'},once_at:{value:'2030-01-01T12:00'},interval_days:{value:'0'},interval_hours:{value:'0'},interval_minutes:{value:'5'},anchor_at:{value:''},calendar_type:{value:'weekly'},day_of_month:{value:'1'},month:{value:'1'},day:{value:'1'},send_time:{value:''}};
const entry={querySelector:s=>{const m=s.match(/^\[data-field="(.+)"\]$/);return m?fields[m[1]]:null}};
const document={getElementById:()=>({querySelectorAll:()=>[entry]})};
const create=vm.runInNewContext(fs.readFileSync('panel/web/scheduled-form.js','utf8')+'\ncreateScheduledForm',{document,window:{wrelayT:x=>x}});
const old={id:'one',enabled:false,schedule_type:'once',once_at:fields.once_at.value,completed_at:'done',execution_status:'sent',attachment_id:'file',attachment_size:12};
const form=create({getScheduledMessageDraft:()=>[old]}); const result=form.readScheduledMessageEditor()[0]; assert.strictEqual(result.title,'ab'); assert.strictEqual(result.enabled,false); assert.strictEqual(result.attachment_id,'file'); assert.strictEqual(result.completed_at,'done'); assert.strictEqual(result.send_time,'09:00'); fields.once_at.value='2031-01-01T12:00'; assert.strictEqual(form.readScheduledMessageEditor()[0].execution_status,'');
