'use strict';
// Web Prolog Studio diagram (web/vendor/studio/js/components/diagram.js):
// following a running chart from its traces, the fired transitions, and the
// events a click on a transition sends. Run under Node with a fake drawing
// and a hand-made model; the drawing itself is checked in Chrome by
// tests/wasm/studio_terminal_browser.cjs.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '../..');
const context = {console, Set, Map, prompt: () => null, SXML: {machineSource: text => String(text).trim()}, Vue: {markRaw: x => x},
  SXMLDiagram: {normalizeExperiments: settings => Object.assign({}, settings)}};
context.window = context;
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root, 'web/vendor/studio/js/components/diagram.js'), 'utf8'), context);
const {termOf, listOf, firedTransition, hasVariables} = context.WPStudio.diagramTraces;
const plain = value => JSON.parse(JSON.stringify(value));

// Trace terms, as SXML Studio's runner reads them.
assert.deepEqual(plain(termOf("transition(idle,[busy],[idle],[busy])")), {name: 'transition', args: ['idle', '[busy]', '[idle]', '[busy]']});
assert.deepEqual(plain(listOf("[idle,'Two words']")), ['idle', 'Two words']);
assert.deepEqual(plain(termOf('macrostep_complete')), {name: 'macrostep_complete', args: []});
assert.equal(hasVariables('go'), false);
assert.equal(hasVariables('set(X)'), true);
assert.equal(hasVariables("say('Hello')"), false);

// A chart: idle --start--> busy, busy --done--> idle, busy --tick(N)--> busy, busy --after 2--> busy.
function state(id) { return {id, kind: 'state', key: id, transitions: [], parent: null}; }
const idle = state('idle');
const busy = state('busy');
const done = Object.assign(state('end'), {kind: 'final'});
const go = (source, to, extra) => {
  const t = Object.assign({kind: 'go', key: source.id + '/go' + source.transitions.length, source, to, on: null, after: null}, extra);
  source.transitions.push(t);
  return t;
};
const start = go(idle, ['busy'], {on: 'start'});
const finish = go(busy, ['idle'], {on: 'done'});
const tick = go(busy, ['busy'], {on: 'tick(N)'});
const later = go(busy, ['busy'], {after: '2'});
const model = {root: {kind: 'statechart', key: '#root'}, nodes: [idle, busy, done], nested: new Map(), byId: new Map([['idle', idle], ['busy', busy], ['end', done]]),
  byKey: new Map([['idle', idle], ['busy', busy], ['end', done]]),
  items: new Map([start, finish, tick, later].map(t => [t.key, t])), transitions: [start, finish, tick, later]};
for (const s of [idle, busy, done]) s.parent = model.root;
assert.equal(firedTransition(model, 'busy', ['busy'], termOf('tick(3)')), tick, 'the event picks among several');
assert.equal(firedTransition(model, 'busy', ['busy'], termOf('after(busy,2)')), later);
assert.equal(firedTransition(model, 'idle', ['busy'], null), start);

// The component, with a fake drawing.
const component = context.WPStudio.components.WpDiagram;
const painted = [];
const emitted = [];
const d = Object.assign(component.data.call({layoutPrefs: {horizontalSpacing: 50, verticalSpacing: 50, layout: {}}}), {text: '<chart/>', model,
  diagram: {setRun: (...args) => painted.push(args), select: key => painted.push(['select', key]), collapsed: new Set(), tool: null,
    closeEditor() {}, _renderStateBar() {}},
  $refs: {},
  // The selection's place in the source is not followed here.
  $emit: (...event) => { if (event[0] !== 'source-range') emitted.push(event); }});
for (const [name, method] of Object.entries(component.methods)) d[name] = method.bind(d);
for (const [name, getter] of Object.entries(component.computed)) Object.defineProperty(d, name, {get: getter.bind(d)});
d.seen = new Set();
d.fired = new Set();

d.trace({text: 'configuration([other])', pid: '1'});
assert.equal(d.run, null, 'a chart with other states is not followed');
d.trace({text: 'configuration([idle])', pid: '1'});
assert.equal(d.run, null, 'nor later: it was seen first with other states');
d.trace({text: 'configuration([idle])', pid: '2'});
assert.deepEqual([d.run.pid, plain(d.run.active)], ['2', ['idle']], 'a new chart with these states is followed');
assert.deepEqual(plain(painted.pop()), [true, ['idle'], [], null]);
d.trace({text: 'external_event(start)', pid: '2'});
d.trace({text: 'transition(idle,[busy],[idle],[busy])', pid: '2'});
d.trace({text: 'configuration([busy])', pid: '2'});
assert.deepEqual(plain(painted.pop()), [true, ['busy'], [start.key], null], 'the transition taken is lit');
d.trace({text: 'configuration([idle])', pid: '1'});
assert.equal(d.run.pid, '2', 'an older chart does not take over');
// Where the runtime names the transition, that is used, not worked out
// (which would give tick for this event).
d.trace({text: 'external_event(tick(1))', pid: '2'});
d.trace({text: 'guard_result(busy,2,true)', pid: '2'});
const line = d.trace({text: 'transition(busy,[busy],[busy],[busy])', pid: '2'});
d.trace({text: 'transition_fired(busy,2)', pid: '2'});
assert.equal(line.key, later.key);
assert.deepEqual(plain(line.fired), [later.key]);
assert.deepEqual(plain(painted.pop()), [true, ['busy'], [later.key], null]);
d.trace({text: 'configuration([busy])', pid: '2'});
assert.deepEqual(plain(painted.pop()), [true, ['busy'], [later.key], null]);
const internal = d.trace({text: 'internal_event(check)', pid: '2'});
assert.equal(internal.step, line.step);
assert.equal(internal.label, 'tick(1)');
assert.deepEqual(plain(line.fired), [later.key], 'later events preserve the reviewed transition');
d.fired = new Set();

// A click on a transition sends its event; a pattern with variables asks first.
d.clicked(finish.key);
assert.deepEqual(plain(emitted.pop()), ['send-event', {pid: '2', event: 'done'}]);
context.prompt = () => 'tick(7)';
d.clicked(tick.key);
assert.deepEqual(plain(emitted.pop()), ['send-event', {pid: '2', event: 'tick(7)'}]);
context.prompt = () => null;
d.clicked(tick.key);
assert.equal(emitted.length, 0, 'cancelled');
d.clicked('busy');
assert.deepEqual(painted.pop(), ['select', 'busy'], 'a state is selected');
d.trace({text: 'unmatched(nothing)', pid: '2'});
assert.equal(d.run.feedback, 'Unmatched event: nothing');
d.trace({text: 'external_event(done)', pid: '2'});
d.trace({text: 'configuration([idle])', pid: '2'});
assert.equal(d.run.feedback, 'done → idle');
assert.equal(d.followedPid, '2');

// A final state at the top ends the run: transitions are then only selected.
d.trace({text: 'configuration([end])', pid: '2'});
assert.equal(d.run, null);
assert.equal(d.diagram.readOnly, false);
assert.deepEqual(plain(painted.pop()), [false, ['end']]);
d.clicked('busy');
assert.deepEqual(plain(painted.pop()), ['select', 'busy']);
assert.deepEqual(plain(painted.pop()), [false]);
assert.equal(d.completedRun, null);
d.clicked(finish.key);
assert.deepEqual(painted.pop(), ['select', finish.key]);
d.unfollow();
assert.deepEqual([d.run, plain(painted.pop())], [null, [false]]);

console.log('Web Prolog Studio diagram: traces, following a chart, fired transitions and sending events check out');
