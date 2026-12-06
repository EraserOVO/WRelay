const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const pairs=[['discordChannelContent','discordGroupContent'],['xSourceContent','xGroupContent'],['bilibiliSourceContent','bilibiliGroupContent'],['youtubeSourceContent','youtubeGroupContent'],['steamSourceContent','steamGroupContent'],['qqFgGroupContent','userContent'],['scheduledGroupMessageContent','scheduledGroupTargetContent']];
const panes={},buttons={};
for(const id of [...pairs.flat(),'other']) {panes[id]={style:{display:''}};buttons[id]={dataset:{fold:id},classList:{toggle:(name,on)=>{buttons[id].folded=on}},setAttribute:(name,value)=>{buttons[id][name]=value}};}
const ctx=vm.createContext({document:{getElementById:id=>panes[id],querySelector:selector=>{const match=selector.match(/data-fold="([^"]+)"/);return match?buttons[match[1]]:null}}});
vm.runInContext(fs.readFileSync('panel/web/forward-pane-fold.js','utf8'),ctx);const api=ctx.createForwardPaneFold();
for(const [a,b] of pairs) {api.handleFoldButton(buttons[a]);for(const id of [a,b]){assert.equal(panes[id].style.display,'none');assert.equal(buttons[id]['aria-expanded'],'false');assert.equal(buttons[id].folded,true);}api.handleFoldButton(buttons[b]);for(const id of [a,b]){assert.equal(panes[id].style.display,'');assert.equal(buttons[id]['aria-expanded'],'true');}}
api.handleFoldButton(buttons.other);assert.equal(panes.other.style.display,'none');assert.equal(buttons.other['aria-expanded'],'false');
api.handleFoldButton(buttons.other);assert.equal(panes.other.style.display,'');assert.equal(buttons.other['aria-expanded'],'true');
assert.equal(api.setForwardingPaneFold('missing',false),false);
console.log('PASS - forwarding and scheduled pane folding');
