'use strict';
// Shared example and tutorial catalogue (web/vendor/wp-client/examples.js),
// used by the demonstrator and Web Prolog Studio. Moved unchanged from
// web/demonstrator.html; tools/test_open_exercises.py reads its curation.
//   node tests/wasm/wp_client_examples.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const file = path.join(__dirname, '../../web/vendor/wp-client/examples.js');
const e = require(file);

// Experimental entries are hidden from the drawer while curation is on.
assert.equal(e.HIDE_EXPERIMENTAL_EXAMPLES, true);
assert.equal(e.isDrawerExampleVisible({name: '20 expert-system-agent.pl', kind: 'prolog'}), true);
assert.equal(e.isDrawerExampleVisible({name: '21 model-actor.pl', kind: 'prolog'}), false);
assert.equal(e.isDrawerExampleVisible({name: '14 spawn-toplevel.xml', kind: 'statechart'}), true);
assert.equal(e.isDrawerExampleVisible({name: '15 spawn-server.xml', kind: 'statechart'}), false);

// Profiles: statecharts and unknown examples need ACTOR.
assert.equal(e.exampleRequiredProfile({name: '01 queens.pl', kind: 'prolog'}), 'stateless');
assert.equal(e.exampleRequiredProfile({name: '03 expert-system.pl', kind: 'prolog'}), 'isotope');
assert.equal(e.exampleRequiredProfile({name: '01 queens.pl', kind: 'statechart'}), 'actor');
assert.equal(e.exampleRequiredProfile({name: 'mine.pl', kind: 'prolog'}), 'actor');
assert.deepEqual(['stateless', 'isotope', 'actor', 'other'].map(e.transportModeRank), [1, 2, 3, 3]);
assert.equal(e.isExampleUnavailable({name: '03 expert-system.pl', kind: 'prolog'}, 'stateless'), true);
assert.equal(e.isExampleUnavailable({name: '03 expert-system.pl', kind: 'prolog'}, 'isotope'), false);
assert.equal(e.exampleUnavailableTitle({name: '03 expert-system.pl', kind: 'prolog'}, 'stateless'), 'Requires an ISOTOPE node');
assert.equal(e.exampleUnavailableTitle({name: '04 count_server.pl', kind: 'prolog'}, 'isotope'), 'Requires an ACTOR node');
assert.equal(e.exampleUnavailableTitle({name: '04 count_server.pl', kind: 'prolog'}, 'actor'), null);

// The index: invalid entries are dropped; the browser node prefers its own list.
const index = {actors: [{name: 'a.pl', url: '/a'}, {name: 2, url: '/b'}, null], statecharts: [{name: 's.xml', url: '/s'}],
  swi_wasm: [{name: 'w.pl', url: '/w'}]};
assert.deepEqual(e.examplesFromIndex(index, false), {actors: [{url: '/a', name: 'a.pl', kind: 'prolog'}],
  statecharts: [{url: '/s', name: 's.xml', kind: 'statechart'}]});
assert.deepEqual(e.examplesFromIndex(index, true).actors, [{url: '/w', name: 'w.pl', kind: 'prolog'}]);
assert.deepEqual(e.examplesFromIndex({actors: index.actors, swi_wasm: []}, true).actors, [{url: '/a', name: 'a.pl', kind: 'prolog'}]);
assert.deepEqual(e.examplesFromIndex(null, true), {actors: [], statecharts: []});
assert.equal(e.examplesIndexUrl({isStatic: false}), '/examples_index');
assert.equal(e.examplesIndexUrl({isStatic: true, asset: p => '/release/' + p}), '/release/examples_index.json');

// Tutorials per profile; the Jev experiment is hidden with the curation.
assert.deepEqual(e.tutorialsForProfile('actor'), {profile: 'actor', path: '/actor-profile-tutorial',
  label: 'The ACTOR profile', apiPath: '/actor-api-tutorial', apiLabel: 'The stateful WebSocket API',
  behaviourPath: '', behaviourLabel: 'Jev agent experiment'});
assert.equal(e.tutorialsForProfile('isobase').apiLabel, 'The stateless HTTP API');
assert.equal(e.tutorialsForProfile('isotope').path, '/isotope-profile-tutorial');

// Every named example exists in examples/actors.
const actors = new Set(fs.readdirSync(path.join(__dirname, '../../examples/actors')));
for (const name of Object.keys(e.REQUIRED_PROFILES)) assert.ok(actors.has(name), name);

// In a browser the module registers on the WPClient global without replacing it.
const window = {WPClient: {other: true}};
vm.runInNewContext(fs.readFileSync(file, 'utf8'), {window});
assert.equal(window.WPClient.other, true);
assert.equal(typeof window.WPClient.examples.examplesFromIndex, 'function');

// Studio lists an example without its extension.
assert.deepEqual(['06 ping-pong.pl', '02 spaghetti.xml', 'chart.sxml', 'notes.txt', ''].map(window.WPClient.examples.exampleLabel),
  ['06 ping-pong', '02 spaghetti', 'chart', 'notes.txt', '']);

console.log('wp-client examples: all checks passed');
