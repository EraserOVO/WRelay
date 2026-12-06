const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('panel/web/personal-qq.js','utf8'),start=src.indexOf('  async function selectGroups(index) {'),end=src.indexOf('  document.getElementById("btnPersonalQQ")',start);assert(start>=0&&end>start);
let epoch=1,resolve,confirm,alerts=0,saves=0;
const shared={getSettings:()=>ctx.settings,snapshot:()=>({epoch}),isCurrent:x=>x.epoch===epoch,getPersonalConnections:()=>[{uin:'42',enabled:true}]};
const ctx=vm.createContext({qqWorkspaceShared:shared,draft:[{uin:'42'}],collect(){},settings:{qq_group_openids:[]},
 jget:()=>new Promise(done=>{resolve=done}),showAlert:()=>alerts++,showConfirmSelect:(_title,_items,_label,cb)=>{confirm=cb},saveAndReload:async()=>saves++,window:{wrelayT:x=>x}});
vm.runInContext(src.slice(start,end),ctx);
(async()=>{let pending=ctx.selectGroups(0);epoch++;resolve({ok:true,groups:[{group_id:'1',group_name:'A'}]});await pending;assert.equal(confirm,undefined);assert.equal(saves,0);
 pending=ctx.selectGroups(0);resolve({ok:true,groups:[]});await pending;assert.equal(typeof confirm,'function');epoch++;await confirm([{group_id:'1',group_name:'A'}]);assert.equal(ctx.settings.qq_group_openids.length,0);assert.equal(saves,0);
 pending=ctx.selectGroups(0);resolve({ok:true,groups:[]});await pending;await confirm([{group_id:'1',group_name:'A'}]);assert.equal(ctx.settings.qq_group_openids[0].bot_id,'personal:42');assert.equal(saves,1);assert.equal(alerts,0);
 console.log('PASS - personal QQ group selection workspace isolation');})().catch(error=>{console.error(error);process.exitCode=1});
