const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function button(){return {dataset:{},setAttribute(k,v){this[k]=v}}}
const nodes={btnDiscordForwardReaction:button()};
const ctx=vm.createContext({document:{getElementById:id=>nodes[id]},window:{wrelayT:x=>x}});
vm.runInContext(fs.readFileSync('panel/web/discord-reaction.js','utf8'),ctx);
let settings={discord_forward_reaction:false},page='discord',epoch=1,saves=0,ok=true,waitSave=null;
const api=ctx.createDiscordReaction({getSettings:()=>settings,getActivePage:()=>page,isDesktopHost:true,getWorkspaceEpoch:()=>epoch,showAlert(){},saveAndReload:async()=>{saves++;return waitSave ? await waitSave : ok}});
(async()=>{
 const button=nodes.btnDiscordForwardReaction;
 api.renderDiscordForwardReaction();assert.equal(button.hidden,false);assert.match(button.title,/已关闭/);
 for(const [level,enabled,delay,label] of [[1,true,0,'立即反馈'],[2,true,120,'延迟 2 分钟'],[3,true,600,'延迟 10 分钟'],[0,false,600,'已关闭']]){
  await api.toggleDiscordForwardReaction();assert.equal(settings.discord_forward_reaction,enabled);assert.equal(settings.discord_reaction_delay_seconds,delay);assert.match(button.title,new RegExp(label));assert.equal(button.dataset.reactionLevel,String(level));
 }
 assert.equal(saves,4);ok=false;await api.toggleDiscordForwardReaction();assert.equal(settings.discord_forward_reaction,false);assert.equal(settings.discord_reaction_delay_seconds,600);
 settings={discord_forward_reaction:true,discord_reaction_delay_seconds:25};api.renderDiscordForwardReaction();assert.match(button.title,/立即反馈/);
 settings.discord_reaction_delay_seconds=360;api.renderDiscordForwardReaction();assert.match(button.title,/延迟 2 分钟/);
 let release;waitSave=new Promise(resolve=>{release=resolve});const pending=api.toggleDiscordForwardReaction();const prior=settings;
 assert.equal(button.disabled,true);settings={discord_forward_reaction:false,discord_reaction_delay_seconds:120};epoch++;
 release(false);await pending;assert.equal(settings.discord_forward_reaction,false);assert.equal(prior.discord_reaction_delay_seconds,600);assert.match(button.title,/已关闭/);assert.equal(button.disabled,false);
 page='settings';api.renderDiscordForwardReaction();assert.equal(button.hidden,true);
 console.log('PASS - Discord shortcut levels and rollback');
})().catch(e=>{console.error(e);process.exitCode=1});
