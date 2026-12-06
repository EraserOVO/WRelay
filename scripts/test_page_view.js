const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ids=['activePageTitle','activePageDescription','pageOverview','pageDiscord','pageX','pageBilibili','pageYoutube','pageSteam','pageQQ','pageSettings','recentMessageCard','xrssCard','bilibiliCard','youtubeCard','steamStatusCard','scheduledMessageCard','scheduledMessageShortcut'];
const nodes=Object.fromEntries(ids.map(id=>[id,{style:{}}]));const card={style:{}};
const tabs=['overview','x','qq'].map(page=>({dataset:{page},classList:{toggle(name,on){this.active=on}},setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]}}));
const context=vm.createContext({document:{body:{dataset:{}},getElementById:id=>nodes[id],querySelector:()=>card,querySelectorAll:()=>tabs},window:{wrelayT:x=>x}});
vm.runInContext(fs.readFileSync('panel/web/page-view.js','utf8'),context);let recent=0;
const desktop=context.createPageView({isDesktopHost:true,renderLatestRecentMessage:()=>recent++});
assert(desktop.isValidPage('youtube'));assert(!desktop.isValidPage('missing'));
desktop.renderPageLayout('qq');assert.equal(nodes.pageQQ.style.display,'');assert.equal(nodes.pageX.style.display,'none');assert.equal(nodes.scheduledMessageShortcut.hidden,false);assert.equal(nodes.scheduledMessageCard.style.display,'none');assert.equal(tabs[2]['aria-current'],'page');
desktop.renderPageLayout('settings');assert.equal(card.style.display,'none');assert.equal(nodes.scheduledMessageShortcut.hidden,true);assert.equal(recent,2);
const web=context.createPageView({isDesktopHost:false,renderLatestRecentMessage:()=>recent++});web.renderPageLayout('x');assert.equal(nodes.xrssCard.style.display,'');assert.equal(nodes.pageX.style.display,'');assert.equal(nodes.scheduledMessageShortcut.hidden,true);assert.equal(tabs[1]['aria-current'],'page');
web.renderPageLayout('qq');assert.equal(nodes.scheduledMessageCard.style.display,'');assert.equal(nodes.xrssCard.style.display,'none');
const events=[];let historyOptions, failStorage=false, saved='youtube', settingsLoaded=true, latest={running:true};
const storage={getItem(key){events.push(`read:${key}`);if(failStorage)throw Error('storage');return saved},setItem(key,value){events.push(`save:${key}:${value}`);if(failStorage)throw Error('storage');saved=value}};
const coordinator=context.createPageCoordinator({
 isDesktopHost:false,getStorage:()=>storage,storageKey:'page',view:{isValidPage:page=>['discord','overview','youtube','steam'].includes(page),renderPageLayout:page=>events.push(`layout:${page}`)},
 createHistory:options=>{historyOptions=options;return {record:(...args)=>events.push(['history',...args]),installMouseNavigation:()=>events.push('install')}},
 closeDetail:()=>events.push('close'),renderOverviewCounts:()=>events.push('counts'),getLatestStatus:()=>latest,renderStatus:()=>events.push('status'),renderShortcuts:()=>events.push('shortcuts'),renderSteamPage:()=>events.push('steam-page'),hasSettings:()=>settingsLoaded,
 refreshWatchedChainStatuses:()=>events.push('refresh-overview'),refreshYoutubeStatus:()=>events.push('refresh-youtube'),refreshSteamStatus:()=>events.push('refresh-steam'),
});
assert.equal(coordinator.getActivePage(),'youtube');assert.equal(historyOptions.initialPage,'youtube');events.length=0;
coordinator.setActivePage('steam');assert.deepEqual(events,[['history','steam','youtube',false],'close','save:page:steam','layout:steam','counts','status','shortcuts','steam-page','refresh-steam']);
events.length=0;historyOptions.setActivePage('overview',true);assert.deepEqual(events,[['history','overview','steam',true],'close','save:page:overview','layout:overview','counts','status','shortcuts','refresh-overview']);
events.length=0;settingsLoaded=false;latest=null;failStorage=true;coordinator.setActivePage('invalid');assert.equal(coordinator.getActivePage(),'discord');assert.deepEqual(events,[['history','discord','overview',false],'close','save:page:discord','layout:discord','counts','shortcuts']);
const desktopCoordinator=context.createPageCoordinator({isDesktopHost:true,getStorage:()=>storage,storageKey:'page',view:{isValidPage:()=>true},createHistory:options=>({record(){},installMouseNavigation(){}})});
assert.equal(desktopCoordinator.getActivePage(),'overview');
const languageEvents=[];let initializing=true, diagnosticOpen=false;
const cached={latestXStatus:{id:'x'},latestBilibiliStatus:{id:'b'},latestYoutubeStatus:{id:'y'},latestSteamStatus:{id:'s'},latestStatus:{id:'main'}};
const language=context.createLanguageRefresh({isInitializing:()=>initializing,pageCoordinator:{getActivePage:()=> 'youtube',setActivePage:(...args)=>languageEvents.push(['page',...args])},statusCache:cached,
 renderXStatus:value=>languageEvents.push(value.id),renderBilibiliStatus:value=>languageEvents.push(value.id),renderYoutubeStatus:value=>languageEvents.push(value.id),renderSteamStatus:value=>languageEvents.push(value.id),isDiagnosticOpen:()=>diagnosticOpen,renderDiagnostic:value=>languageEvents.push(value.id)});
language.refresh();assert.deepEqual(languageEvents,[]);
initializing=false;language.refresh();assert.deepEqual(languageEvents,[['page','youtube',true],'x','b','y','s']);
languageEvents.length=0;diagnosticOpen=true;cached.latestXStatus=null;cached.latestSteamStatus=null;language.refresh();assert.deepEqual(languageEvents,[['page','youtube',true],'b','y','main']);
console.log('PASS - page view and desktop visibility');
