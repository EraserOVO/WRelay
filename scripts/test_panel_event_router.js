const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const context = vm.createContext({});
vm.runInContext(fs.readFileSync('panel/web/panel-event-router.js', 'utf8'), context);
const calls = [], button = {id: 'button'}, input = {id: 'input'};
let release;
const router = context.createPanelEventRouter({
  clickRoutes: [
    [element => element.id === 'button', element => { calls.push(['first', element]); return new Promise(resolve => { release = resolve; }); }],
    [() => true, () => calls.push(['second'])],
  ],
  changeRoutes: [[element => element.id === 'input', element => calls.push(['change', element])]],
});
(async () => {
  const pending = router.handleClick({target: {closest: selector => selector === 'button' ? button : null}});
  assert.deepEqual(calls, [['first', button]]);
  release('done'); assert.equal(await pending, 'done');
  await router.handleClick({target: {closest: () => null}});
  await router.handleChange({target: {id: 'other'}});
  assert.deepEqual(calls, [['first', button]]);
  await router.handleChange({target: input}); assert.deepEqual(calls, [['first', button], ['change', input]]);
  const failing = context.createPanelEventRouter({clickRoutes: [[() => true, () => { throw Error('failure'); }]], changeRoutes: []});
  await assert.rejects(failing.handleClick({target: {closest: () => button}}), /failure/);
  console.log('PASS - ordered panel event routing');
})().catch(error => { console.error(error); process.exitCode = 1; });
