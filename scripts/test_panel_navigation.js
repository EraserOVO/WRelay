const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const calls = [];
const nodes = {
  destination: {scrollIntoView: options => calls.push(['scroll', options.block, options.behavior]), click: () => calls.push(['click'])},
  tip: {textContent: '详细说明'},
};
const context = vm.createContext({
  document: {getElementById: id => nodes[id]},
  window: {wrelayT: text => `translated:${text}`},
});
vm.runInContext(fs.readFileSync('panel/web/panel-navigation.js', 'utf8'), context);
const navigation = context.createPanelNavigation({
  openExternal: url => calls.push(['external', url]),
  showAlert: (title, text) => calls.push(['alert', title, text]),
});

const bothTargets = {dataset: {scrollTarget: 'destination', actionTarget: 'destination'}};
assert.equal(navigation.canHandleTarget(bothTargets), true);
navigation.handleTarget(bothTargets);
navigation.handleTarget({dataset: {actionTarget: 'destination'}});
navigation.handleTarget({dataset: {scrollTarget: 'missing'}});
assert.equal(navigation.canHandleTarget({dataset: {}}), false);
navigation.showHint({dataset: {hint: 'tip', title: '提示'}});
navigation.showHint({dataset: {hint: 'missing', title: '提示'}});
assert.deepEqual(calls.splice(0), [
  ['scroll', 'start', 'auto'], ['click'], ['alert', '提示', '详细说明'],
  ['alert', '提示', 'translated:当前无附加说明。'],
]);

for (const [id, url] of [
  ['btnQQPlatform', 'https://q.qq.com/qqbot/dashboard/'],
  ['btnDiscordDev', 'https://discord.com/developers/home'],
  ['personalQQNapCat', 'https://napneko.github.io/'],
  ['personalQQSnowLuma', 'https://github.com/SnowLuma/SnowLuma'],
  ['btnYoutubeApiKeyCreate', 'https://console.cloud.google.com/apis/credentials'],
]) {
  assert.equal(navigation.canHandleExternal({id}), true);
  navigation.handleExternal({id});
  assert.deepEqual(calls.pop(), ['external', url]);
}
assert.equal(navigation.canHandleExternal({id: 'unknown'}), false);
navigation.handleExternal({id: 'unknown'});
assert.equal(calls.length, 0);
console.log('PASS - panel navigation and external links');
