const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const cells=[{dataset:{scheduleBase:'09:00'},textContent:''},{dataset:{scheduleBase:'10:00'},textContent:''},{dataset:{scheduleBase:'11:00'},textContent:''}];
const rows=cells.map((cell,i)=>({dataset:{id:String(i+1)},querySelector:()=>cell}));rows.push({dataset:{id:'4'},querySelector:()=>null});
const list={dataset:{groupId:'g'},querySelectorAll:()=>rows};const ctx=vm.createContext({document:{getElementById:id=>id==='scheduledGroupMessageList'?list:null},window:{wrelayT:x=>x}});
vm.runInContext(fs.readFileSync('panel/web/scheduled-workspace-view.js','utf8'),ctx);const view=ctx.createScheduledWorkspaceView({});
view.renderScheduledMessageExecutionStatuses({message_groups:[{id:'other',messages:[{id:'1',execution_status:'missed'}]},{id:'g',messages:[{id:'1',execution_status:'sent'},{id:'2',execution_status:'missed'}]}]});
assert.equal(cells[0].textContent,'09:00 · 已执行');assert.equal(cells[1].textContent,'10:00 · 已错过');assert.equal(cells[2].textContent,'11:00 · 待发送');
view.renderScheduledMessageExecutionStatuses({messages:[{id:'1',execution_status:'missed'}]});assert.equal(cells[0].textContent,'09:00 · 已错过');assert.equal(cells[1].textContent,'10:00 · 待发送');
console.log('PASS - scheduled execution status view');
