const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const source = fs.readFileSync('panel/web/onboarding.js', 'utf8');
const nodes = new Map();
function node(id) {
  if (!nodes.has(id)) nodes.set(id, {style:{}, dataset:{}, addEventListener(){}, focus(){}});
  return nodes.get(id);
}
const modal = {style:{}, addEventListener(){}, innerHTML:''};
const document = {createElement:() => modal, body:{append(){}}, getElementById:node};
const context = vm.createContext({document, window:{wrelayMarkup:x=>x,wrelayT:x=>x}, MutationObserver:class {observe(){}}});
vm.runInContext(source.slice(0, source.lastIndexOf('\ncreateOnboarding(')), context);
const closers = {}, requests = [];
let coordinatorOptions;
context.createOnboarding({
  mcIcon:()=>'', escapeHtml:x=>x, jget:async url => {requests.push(url); return {ok:true,show_welcome:false};}, jpost:async()=>({ok:true}),
  qqWorkspaceShared:{}, createGuideWorkspaceCoordinator: options => {coordinatorOptions=options; return {reloadMain(){},selectGuideWorkspace(){}};},
  renderSettings(){}, refreshStatus(){}, setActivePage(){}, copyTextToClipboard(){}, showConfirmDlg(){}, showAlert(){}, keyboardModalClosers:closers, openPersonalQQ(){},
});
assert.equal(requests[0], '/api/onboarding'); assert.equal(typeof closers.onboardingModal, 'function');
assert.equal(typeof node('btnOnboarding').onclick, 'function'); assert.equal(typeof coordinatorOptions.getCredentials, 'function');
assert.equal(typeof coordinatorOptions.getDraft, 'function'); assert.equal(modal.style.display, 'none');
console.log('PASS - onboarding explicit dependencies');
