const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
let resolve,owner='a',epoch=1,ids=[],renders=0,refreshes=0,persisted=0;
const shared={setSettings:value=>{ctx.settings=value},snapshot:()=>({owner,epoch}),isCurrent:x=>x.owner===owner&&x.epoch===epoch,activateForGuide:id=>{if(id!==owner){owner=id;epoch++}},setBotIds:x=>{ids=x},getPersonalConnections:()=>[],persistActiveBot:()=>persisted++};
const ctx=vm.createContext({settings:{value:'old'},window:{wrelayT:x=>x}});
vm.runInContext(fs.readFileSync('panel/web/qq-workspace-view.js','utf8'),ctx);
const coordinator=ctx.createGuideWorkspaceCoordinator({workspace:shared,getCredentials:()=>({bots:[{appid:'a'}],personal_bots:[]}),getDraft:()=>({bot_id:'a'}),
 jget:()=>new Promise(done=>{resolve=done}),accountUrl:url=>url,checked:x=>x,renderSettings:()=>renders++,refreshStatus:async()=>refreshes++});
(async()=>{
 let p=coordinator.reloadMain();owner='b';epoch++;resolve({value:'stale'});await p;assert.equal(ctx.settings.value,'old');assert.equal(renders,0);assert.equal(ids.length,0);
 p=coordinator.reloadMain();resolve({value:'fresh'});await p;assert.equal(ctx.settings.value,'fresh');assert.equal(renders,1);assert.equal(refreshes,1);
 p=coordinator.selectGuideWorkspace();owner='b';epoch++;resolve({value:'stale-guide'});await assert.rejects(p,/账号已切换/);assert.equal(ctx.settings.value,'fresh');assert.equal(persisted,0);
 p=coordinator.selectGuideWorkspace();resolve({value:'guide'});await p;assert.equal(ctx.settings.value,'guide');assert.equal(persisted,1);
 console.log('PASS - onboarding workspace stale request isolation');
})().catch(error=>{console.error(error);process.exitCode=1});
