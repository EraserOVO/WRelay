const assert=require('assert'),fs=require('fs'),vm=require('vm');
function node(){return {children:[],style:{},dataset:{},textContent:'',appendChild(x){this.children.push(x)},setAttribute(){},set innerHTML(x){this.children=[]},querySelectorAll(){return this.children.flatMap(row=>row.children.filter(x=>x.dataset.index!==undefined))}}}
const nodes={},description=node(); const document={getElementById:id=>nodes[id]||(nodes[id]=node()),createElement:node,querySelector:()=>description};
const create=vm.runInNewContext(fs.readFileSync('panel/web/relay-sources-modal.js','utf8')+'\ncreateRelaySourcesModal',{document,window:{wrelayT:x=>x,wrelayMarkup:x=>x}});
(async()=>{
 const settings={discord_channels:[{id:'1',name:'old'}],x_rss_sources:[{source:'alice',name:'X'}],bilibili_sources:[{kind:'up',value:'42',name:'b'}],youtube_sources:[{value:'UC123',name:'y'}],steam_sources:[{id:'game:123',kind:'game',value:'123',name:'s'}]};
 let epoch=1,saves=0,alerts=0,ok=true; const service=create({getSettings:()=>settings,getWorkspaceEpoch:()=>epoch,getChannelNames:()=>({'1':'频道'}),xSourceKey:x=>x,xSourceProfileUrl:x=>'https://x.com/'+x,discordChannelUrl:()=>'',renderMultiLinkScopeSwitch(){},showAlert(){alerts++},saveAndReload:async()=>{saves++;return ok}});
 assert.strictEqual(service.canHandleRelaySourcesButton({id:'unknown',dataset:{}}),false);
 await service.handleRelaySourcesButton({id:'btnUnifiedRelaySources',dataset:{}});
 assert.strictEqual(nodes.relayChannelsModal.style.display,'flex');
 for(const scope of ['discord','x','bilibili','youtube','steam']){
   if(scope!=='discord') await service.handleRelaySourcesButton({dataset:{rscope:scope}});
   const inputs=nodes.relayChannelsList.querySelectorAll(); assert.strictEqual(inputs.length,1,scope);
   inputs[0].value=' '+scope+' 新名 ';
 }
 service.switchRelayChannelsTab('bilibili'); assert.strictEqual(nodes.relayChannelsList.querySelectorAll()[0].value,' bilibili 新名 ');
 await service.saveRelayChannels();
 for(const [scope,key] of Object.entries({discord:'discord_channels',x:'x_rss_sources',bilibili:'bilibili_sources',youtube:'youtube_sources',steam:'steam_sources'})) assert.strictEqual(settings[key][0].name,scope+' 新名');
 assert.strictEqual(saves,1); assert.strictEqual(nodes.relayChannelsModal.style.display,'none');
 service.openUnifiedRelaySourcesModal(); nodes.relayChannelsList.querySelectorAll()[0].value='stale'; epoch++;
 await service.saveRelayChannels(); assert.strictEqual(settings.discord_channels[0].name,'discord 新名'); assert.strictEqual(saves,1);
 service.openUnifiedRelaySourcesModal(); service.switchRelayChannelsTab('steam'); nodes.relayChannelsList.querySelectorAll()[0].value='failed'; ok=false;
 await service.saveRelayChannels(); assert.strictEqual(settings.steam_sources[0].name,'steam 新名'); assert.strictEqual(nodes.relayChannelsModal.style.display,'flex');
 service.openUnifiedRelaySourcesModal(); nodes.relayChannelsList.querySelectorAll()[0].value='wrong target'; settings.discord_channels[0].id='2';
 await service.saveRelayChannels(); assert.strictEqual(settings.discord_channels[0].name,'discord 新名'); assert.strictEqual(alerts,1); assert.strictEqual(saves,2);
 console.log('PASS - five source scopes, draft switching, rollback and account isolation');
})().catch(e=>{console.error(e);process.exitCode=1});
