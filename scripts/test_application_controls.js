const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
let focused=0,alerts=[],fail=false,version='1.2.3';const nodes={appVersion:{},applicationModalVersion:{},applicationModal:{style:{}},btnApplicationMore:{focus(){focused++}}};
const closeButton={focus(){focused++}};const ctx=vm.createContext({document:{getElementById:id=>nodes[id],querySelector:selector=>selector.includes('modal-x')?closeButton:null},window:{wrelayT:x=>x}});
vm.runInContext(fs.readFileSync('panel/web/application-controls.js','utf8'),ctx);const api=ctx.createApplicationControls({jget:async()=>{if(fail)throw Error('offline');return {version}},showAlert:(...args)=>alerts.push(args)});
(async()=>{await api.loadAppInfo();assert.equal(nodes.appVersion.textContent,'v1.2.3');assert.equal(nodes.applicationModalVersion.textContent,'v1.2.3');
 version='未知';await api.loadAppInfo();assert.equal(nodes.appVersion.textContent,'版本未知');fail=true;await api.loadAppInfo();assert.equal(nodes.appVersion.textContent,'版本信息不可用');
 api.initApplicationLogo();api.openApplicationModal();assert.equal(nodes.applicationModal.style.display,'flex');api.closeApplicationModal();assert.equal(nodes.applicationModal.style.display,'none');assert.equal(focused,2);
 await api.openInstalledApps();assert.equal(alerts.length,1);ctx.window.pywebview={api:{open_installed_apps:async()=>true}};await api.openInstalledApps();assert.equal(alerts.length,1);
 console.log('PASS - application info and desktop controls');})().catch(error=>{console.error(error);process.exitCode=1});
