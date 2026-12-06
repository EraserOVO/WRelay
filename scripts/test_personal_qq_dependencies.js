const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const source = fs.readFileSync('panel/web/personal-qq.js', 'utf8');
const nodes = new Map();
function node(id) {
  if (!nodes.has(id)) nodes.set(id, {style:{}, addEventListener(name, fn) { this[name] = fn; }, innerHTML:'', value:'', hidden:false});
  return nodes.get(id);
}
const context = vm.createContext({document:{getElementById:node}, window:{wrelayT:x=>x, wrelayMarkup:x=>x}});
vm.runInContext(source.slice(0, source.indexOf('window.WRelayPersonalQQ =')), context);
let accounts, requested = [];
const api = context.createPersonalQQ({
  escapeHtml: value => value, mcIcon: () => '', jget: async url => { requested.push(url); return {ok:true,connections:[],status:[],reverse_url:'ws://local',uncertain:[]}; },
  jpost: async () => ({ok:true}), qqWorkspaceShared:{updatePersonalConnections:value => {accounts=value;}},
  showAlert: () => { throw Error('unexpected alert'); }, showConfirmSelect(){}, showConfirmDlg(){}, saveAndReload(){}, renderSettings(){}, refreshStatus(){},
});
(async () => {
  await api.open();
  assert.equal(requested[0], '/api/personal-qq/config'); assert.equal(accounts.length, 0);
  assert.equal(node('personalQQModal').style.display, 'flex'); assert.equal(node('personalQQAddress').value, 'ws://local');
  api.close(); assert.equal(node('personalQQModal').style.display, 'none');
  assert.equal(typeof node('btnPersonalQQ').click, 'function'); assert.equal(typeof node('personalQQSave').click, 'function');
  console.log('PASS - personal QQ explicit dependencies');
})().catch(error => { console.error(error); process.exitCode = 1; });
