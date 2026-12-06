const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const source = fs.readFileSync('panel/web/bot-profiles.js', 'utf8');
const context = vm.createContext({window: {wrelayT: value => value}});
vm.runInContext(source.slice(0, source.indexOf('/* Import is reviewed')), context);
let owner = 'a', epoch = 1, resolve, calls = 0, settings = {value:'current'};
const workspace = {snapshot: () => ({owner, epoch}), isCurrent: snapshot => snapshot.owner === owner && snapshot.epoch === epoch, setSettings: value => { settings = value; }};
const api = context.createProfileImportWorkspace({workspace, jget: () => { calls++; return new Promise(done => { resolve = done; }); }});
(async () => {
  let snapshot = workspace.snapshot(), pending = api.reload(snapshot);
  owner = 'b'; epoch++; resolve({value:'stale'});
  await assert.rejects(pending, /账号已切换/); assert.equal(settings.value, 'current');
  await assert.rejects(api.reload(snapshot), /账号已切换/); assert.equal(calls, 1);
  snapshot = workspace.snapshot(); pending = api.reload(snapshot); resolve({ok:false,msg:'bad'});
  await assert.rejects(pending, /bad/); assert.equal(settings.value, 'current');
  pending = api.reload(snapshot); resolve({ok:true,value:'loaded'}); await pending;
  assert.equal(settings.value, 'loaded');
  console.log('PASS - profile import workspace isolation');
})().catch(error => { console.error(error); process.exitCode = 1; });
