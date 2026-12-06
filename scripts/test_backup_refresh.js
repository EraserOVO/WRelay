const assert = require("node:assert/strict"), fs = require("node:fs"), vm = require("node:vm");
const ctx = vm.createContext({window: {wrelayT: x => x}});
vm.runInContext(fs.readFileSync("panel/web/backup.js", "utf8"), ctx);
let resolve, renders = 0, workspace = {owner:"a", epoch:1}, settings = {old:true};
const api = ctx.createBackup({jget: () => new Promise(done => { resolve = done; }), getWorkspace: () => workspace,
  setSettings: x => { settings = x; }, renderSettings: () => renders++, renderOverviewCounts: () => renders++});
(async () => { let pending = api.refreshSettingsAfterBackup(); resolve({ok:true,_profile_bot:"a",value:1}); await pending;
  assert.equal(settings.value,1); assert.equal(renders,2);
  pending = api.refreshSettingsAfterBackup(); workspace = {owner:"b",epoch:2}; resolve({ok:true,_profile_bot:"a",value:2}); await pending;
  assert.equal(settings.value,1); assert.equal(renders,2);
  pending = api.refreshSettingsAfterBackup(); resolve({ok:false,msg:"read failed"}); await assert.rejects(pending,/read failed/);
  pending = api.refreshSettingsAfterBackup(); resolve({ok:true,_profile_bot:"a"}); await assert.rejects(pending,/账号配置已变化/);
  console.log("PASS - backup configuration reload and workspace isolation");
})().catch(e => { console.error(e); process.exitCode = 1; });
