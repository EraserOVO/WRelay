const assert = require('assert'), fs = require('fs'), vm = require('vm');
let handler, active, closed=0, clicked=0, copied=0, changed=0;
const first={disabled:false,matches:()=>false,getClientRects:()=>[1],focus(){active=this}},last={disabled:false,matches:()=>false,getClientRects:()=>[1],focus(){active=this}};
const modal={visible:true,contains:el=>el===first||el===last,querySelectorAll:()=>[first,last]};
const save={dataset:{saveForm:'true'},disabled:false,click(){clicked++}};
const nodes={confirmModal:modal,confirmOk:save};
const document={get activeElement(){return active},getElementById:id=>nodes[id]||null,addEventListener:(type,fn)=>{if(type==='keydown')handler=fn}};
const context={document,window:{getSelection:()=>({toString:()=>''})},getComputedStyle:el=>({display:el.visible?'block':'none'}),Event:function(type,options){this.type=type;this.bubbles=options.bubbles}};
const install=vm.runInNewContext(fs.readFileSync('panel/web/keyboard-controls.js','utf8')+'\ninstallKeyboardControls',context);
const closers={confirmModal:()=>{closed++;modal.visible=false}};install({keyboardModalClosers:closers,copyForwardingValue:()=>copied++});
const createModal=vm.runInNewContext(fs.readFileSync('panel/web/keyboard-controls.js','utf8')+'\ncreateModalButtonControls',context);
let accepted=0;const modalButtons=createModal({keyboardModalClosers:closers,acceptConfirm:async()=>{accepted++}});
const button=(id,close='',x=false)=>({id,dataset:{close},classList:{contains:name=>name==='modal-x'&&x}});

function event(key,extra={}){return {key,preventDefault(){this.prevented=true},...extra}}
(async()=>{assert(modalButtons.canHandleModalButton(button('confirmOk')));await modalButtons.handleModalButton(button('confirmOk'));assert.strictEqual(accepted,1);
assert(modalButtons.canHandleModalButton(button('', 'confirmModal')));await modalButtons.handleModalButton(button('', 'confirmModal'));assert.strictEqual(closed,1);modal.visible=true;closed=0;
assert(modalButtons.canHandleModalButton(button('', 'unknown',true)));await modalButtons.handleModalButton(button('', 'unknown',true));assert(!modalButtons.canHandleModalButton(button('other')));
active=last;let e=event('Tab');await handler(e);assert(e.prevented);assert.strictEqual(active,first);
e=event('s',{ctrlKey:true});await handler(e);assert.strictEqual(clicked,1);assert(e.prevented);
e=event('Escape');await handler(e);assert.strictEqual(closed,1);assert(e.prevented);
active={disabled:false,matches:s=>s.startsWith('button[data-kind'),click(){clicked++}};e=event('Delete');await handler(e);assert.strictEqual(clicked,2);
active={matches:s=>s.includes('middle-value')};e=event('Enter');await handler(e);assert.strictEqual(copied,1);
active={id:'xPollInterval',matches:()=>false,dispatchEvent:e=>{assert.strictEqual(e.type,'change');changed++}};e=event('s',{ctrlKey:true});await handler(e);assert.strictEqual(changed,1);assert(e.prevented);
closers.extra=()=>closed++;nodes.extra={visible:true};active=null;e=event('Escape');await handler(e);assert.strictEqual(closed,2);
})().catch(error=>{console.error(error);process.exitCode=1});
