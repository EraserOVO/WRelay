const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const handlers={},label={},nodes={maintenanceStatus:{},btnAutoBackupToggle:{dataset:{},querySelector:()=>label,setAttribute(k,v){this[k]=v}},maintenanceDetail:{classList:{toggle(){}}},maintenanceBanner:{style:{}},maintenanceBannerText:{},btnMaintenanceDismiss:{addEventListener:(event,fn)=>handlers[event]=fn}};
let response={ok:true,enabled:false,alerts:[{message:'提醒'}]},positioned=0;
const context=vm.createContext({document:{getElementById:id=>nodes[id]},window:{wrelayT:x=>x},Date});
vm.runInContext(fs.readFileSync('panel/web/maintenance-banner.js','utf8'),context);
const api=context.createMaintenanceStatus({jget:async()=>response,restoreMaintenanceBannerPosition:()=>positioned++});api.install();
(async()=>{
 await api.refreshMaintenance();assert.equal(api.getEnabled(),false);assert.equal(nodes.maintenanceBanner.style.display,'');assert.equal(nodes.maintenanceBannerText.textContent,'提醒');
 handlers.click();assert.equal(nodes.maintenanceBanner.style.display,'none');await api.refreshMaintenance();assert.equal(nodes.maintenanceBanner.style.display,'none');
 api.showPreview();assert.equal(nodes.maintenanceBanner.style.display,'');assert.match(nodes.maintenanceBannerText.textContent,/测试提醒/);
 response={ok:true,enabled:true,alerts:[]};api.clearPreview();await api.refreshMaintenance();assert.equal(api.getEnabled(),true);assert.equal(nodes.maintenanceBanner.style.display,'none');assert(positioned>=3);
 console.log('PASS - maintenance status, dismissal and preview');
})().catch(error=>{console.error(error);process.exitCode=1});
