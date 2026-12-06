const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('panel/web/forward-groups.js','utf8');
const values={wrelay_active_fg:'d',wrelay_active_xfg:'x',wrelay_active_bilibili_fg:'b',wrelay_active_youtube_fg:'y',wrelay_active_qqfg:'q'};
const ctx=vm.createContext({localStorage:{getItem:key=>values[key]}});vm.runInContext(source,ctx);const c=ctx.createForwardContexts();
for(const [key,name,field,id] of [['discord','FG_DISCORD','forwarding_groups','d'],['x','FG_X','x_forwarding_groups','x'],['bilibili','FG_BILIBILI','bilibili_forwarding_groups','b'],['youtube','FG_YOUTUBE','youtube_forwarding_groups','y'],['qq','FG_QQ','qq_forwarding_groups','q']]){
 assert.equal(c[name].field,field);assert.equal(c[name].activeId,id);assert.equal(c.FG_CTX[key],c[name]);
}
assert.equal(c.FG_BILIBILI.memberField.biliSource,'sources');assert.equal(c.FG_YOUTUBE.memberField.youtubeSource,'sources');assert.equal(c.FG_QQ.memberField.group,'groups');
const blocked=vm.createContext({localStorage:{getItem:()=>{throw Error('unavailable')}}});vm.runInContext(source,blocked);const fallback=blocked.createForwardContexts();
for(const item of Object.values(fallback.FG_CTX))assert.equal(item.activeId,null);
const second=ctx.createForwardContexts();assert.notEqual(second.FG_DISCORD,c.FG_DISCORD);
console.log('PASS - forwarding group context initialization');
