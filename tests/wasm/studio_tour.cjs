'use strict';
// Web Prolog Studio's guided tour (web/vendor/studio/js/tour.js and
// tour-storage.js): its steps, where its card goes, its text with icons, and
// the in-memory storage of the tour's copy of the page.
//   node tests/wasm/studio_tour.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const tour = require('../../web/vendor/studio/js/tour.js');
const storage = require('../../web/vendor/studio/js/tour-storage.js');
const root = path.join(__dirname, '../..');

// Twenty-two steps, ten of them SXML Studio's for SXML mode, the Network step only on a
// local Prolog Web; every icon is one Studio has.
assert.equal(tour.stepsFor({localWeb: false}).length, 22);
assert.equal(tour.stepsFor({localWeb: true}).length, 23);
assert.equal(tour.steps.filter(step => step.mode === 'statechart').length, 10);
assert.ok(tour.stepsFor({localWeb: true}).some(step => step.side === 'network'));
const icons = fs.readFileSync(path.join(root, 'web/vendor/studio/js/components/icons.js'), 'utf8');
for (const step of tour.steps) {
  assert.ok(step.title && step.text, 'a step has a title and a text');
  for (const part of tour.parts(step.text)) {
    if (part.icon) assert.match(icons, new RegExp("(^|\\s|')" + part.icon + "'?:"), step.title + ': icon ' + part.icon);
  }
}
assert.equal(tour.steps.filter(step => step.run).length, 1);
assert.equal(tour.steps.filter(step => step.chart).length, 1);
assert.deepEqual(tour.steps.filter(step => step.select || step.menu || step.sendEvent || step.stopChart).map(step => step.title),
  ['Work directly in the diagram', 'Let the layout do the work', 'Inspect and edit a selection', 'Send events', 'Follow the trace', 'Stop the chart']);
assert.deepEqual(tour.parts('{play} Run it, {stop} stop.'), [{icon: 'play'}, {text: ' Run it, '}, {icon: 'stop'}, {text: ' stop.'}]);

// The card: centred without a target, beside it when there is room, on screen always.
const viewport = {width: 1000, height: 700};
const card = {width: 300, height: 200};
assert.deepEqual(tour.placeCard(null, card, viewport), {left: 350, top: 250});
assert.deepEqual(tour.placeCard({left: 100, top: 100, right: 300, bottom: 200}, card, viewport), {left: 314, top: 100});
assert.deepEqual(tour.placeCard({left: 700, top: 100, right: 990, bottom: 200}, card, viewport), {left: 386, top: 100});
const all = {left: 0, top: 0, right: 1000, bottom: 700};
const spot = tour.placeCard(all, card, viewport);
assert.ok(spot.left >= 12 && spot.top >= 12 && spot.left + 300 <= 988 && spot.top + 200 <= 688);

// The tour's copy keeps its storage in memory, starting with the appearance settings only.
assert.equal(storage.isTourDemo('?tour=demo'), true);
assert.equal(storage.isTourDemo('?node=swi-wasm&tour=demo'), true);
assert.equal(storage.isTourDemo('?tour=demonstrator'), false);
assert.equal(storage.isTourDemo(''), false);
const real = storage.memoryStorage({'wb.themeMode': 'dark', 'wps.ui.v1': '{"fontSize":110}', 'wps.recovery.v1': '{"name":"mine.pl"}',
  'wps.layout.v1': '{}'});
const win = {localStorage: real};
storage.install(win);
assert.notEqual(win.localStorage, real);
assert.deepEqual(['wb.themeMode', 'wps.ui.v1', 'wps.recovery.v1', 'wps.layout.v1', 'wps.welcomeDismissed'].map(k => win.localStorage.getItem(k)),
  ['dark', '{"fontSize":110}', null, null, '1']);
win.localStorage.setItem('wps.recovery.v1', 'tour');
win.localStorage.removeItem('wb.themeMode');
assert.deepEqual([real.getItem('wps.recovery.v1'), real.getItem('wb.themeMode')], ['{"name":"mine.pl"}', 'dark'], 'the real storage is untouched');
assert.equal(win.localStorage.length, 3);
win.localStorage.clear();
assert.equal(win.localStorage.length, 0);
console.log('Web Prolog Studio tour: steps, card placement, text and storage check out');
