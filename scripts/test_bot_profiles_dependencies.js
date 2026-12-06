const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const source = fs.readFileSync('panel/web/bot-profiles.js', 'utf8');
const nodes = new Map(), documentEvents = {};
function node(id) {
  if (!nodes.has(id)) nodes.set(id, {style:{}, hidden:false, setAttribute(){}, addEventListener(name, fn){this[name] = fn;}, querySelectorAll(){return [];}});
  return nodes.get(id);
}
let saved, requested, alerts = [];
const context = vm.createContext({
  document:{getElementById:node, addEventListener:(name,fn)=>{documentEvents[name]=fn;}},
  window:{wrelayT:x=>x,pywebview:{api:{save_bot_profile:async (filename,content)=>{saved={filename,content};return {ok:true,cancelled:false,path:'saved.json'};}}}},
});
vm.runInContext(source.slice(0, source.lastIndexOf('\ncreateBotProfiles(')), context);
context.createBotProfiles({qqWorkspaceShared:{}, jget:async url=>{requested=url;return {format:'wrelay-bot-export',version:1};}, jpost:async()=>({ok:true}),
  showAlert:(...args)=>alerts.push(args),renderQQBotWorkspace(){},currentQQBotId:()=> 'personal:123',renderSettings(){}});
(async()=>{
  assert.equal(typeof node('profileImport').click, 'function'); assert.equal(typeof documentEvents.keydown, 'function');
  node('profileExport').click({preventDefault(){},stopPropagation(){}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(requested, '/api/bot-profile/export?bot_id=personal%3A123');
  assert.match(saved.filename, /^WRelay-personal_123-/); assert.equal(JSON.parse(saved.content).version, 1);
  assert.equal(alerts[0][0], '导出成功');
  console.log('PASS - bot profiles explicit dependencies');
})().catch(error=>{console.error(error);process.exitCode=1;});
