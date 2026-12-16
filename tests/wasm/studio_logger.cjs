'use strict';
// Web Prolog Studio's logger: the entry store (web/vendor/studio/js/log-store.js),
// the logger component, and what the terminal's browser-node session logs,
// with fakes for the runtime. Phase 4 of docs/EDITOR_UI_PLAN.md.
//   node tests/wasm/studio_logger.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '../..');
const runtime = require(path.join(root, 'web/vendor/swi-wasm-node.js'));
const logStore = require(path.join(root, 'web/vendor/studio/js/log-store.js'));
const client = {
  queryText: require(path.join(root, 'web/vendor/wp-client/query-text.js')),
  pidFormat: require(path.join(root, 'web/vendor/wp-client/pid-format.js')),
  logFormat: require(path.join(root, 'web/vendor/wp-client/log-format.js')),
  outputFormat: require(path.join(root, 'web/vendor/wp-client/output-format.js')).create(runtime.helpers)
};
const plain = value => JSON.parse(JSON.stringify(value));

// The store: batched, newest first, bounded, with the demonstrator's kinds and default scope.
let timer = null;
let published = [];
const store = logStore.create({logFormat: client.logFormat, now: () => '12:00:00', publish: e => { published = e; },
  setTimeout: (fn, ms) => { assert.equal(ms, logStore.FLUSH_MS); timer = fn; return 1; }, clearTimeout: () => { timer = null; }});
assert.equal(store.add('success', 'X = 1.', 'query'), 1);
assert.equal(store.add('transport', '{}', 'wasm-worker', 'request'), 2);
assert.deepEqual(published, [], 'nothing is published before the batch ends');
timer();
assert.deepEqual(published.map(e => [e.id, e.kind, e.scope, e.direction, e.time]),
  [[2, 'transport', 'wasm-worker', 'request', '12:00:00'], [1, 'info', 'query', null, '12:00:00']]);
store.add('warn', 'w');
store.flush();
assert.equal(published[0].scope, logStore.DEFAULT_SCOPE);
for (let i = 0; i < logStore.MAX_ENTRIES + 5; i++) store.add('info', 'n' + i);
store.flush();
assert.equal(published.length, logStore.MAX_ENTRIES);
assert.equal(published[0].message, 'n' + (logStore.MAX_ENTRIES + 4));
store.add('info', 'dropped');
store.clear();
assert.deepEqual(published, []);
assert.equal(timer, null, 'clearing cancels the pending batch');
assert.equal(store.add('info', 'again'), 1, 'ids start again after Clear');

// The component and the session factory, in a context like the page's.
const recorded = [];
let nodeOptions;
const node = {
  swiWasm2ShellPid: '17', toplevelCallOptionsText: runtime.methods.toplevelCallOptionsText,
  open: () => Promise.resolve(), query: () => Promise.resolve({type: 'success'}), next: () => Promise.resolve(),
  stop: () => Promise.resolve(), abort: () => Promise.resolve(), input: () => {}, dispose: () => {}
};
const context = {console, URL, location: {origin: 'http://localhost:3060'}, WPClient: client, TrinityHost: {nodeBase: null},
  SwiWasmNode: {create: options => { nodeOptions = options; return node; }}};
context.window = context;
vm.createContext(context);
for (const file of ['toplevel.js', 'components/logger.js', 'components/terminal.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, 'web/vendor/studio/js', file), 'utf8'), context);
}
const events = [];
const session = context.WPStudio.browserNodeSession(e => events.push(e.type), (...entry) => recorded.push(entry));
session.query('member(X, [a])');
session.next();
session.stop();
session.abort();
session.input('hello.');
assert.deepEqual(recorded.map(e => [e[0], e[2], e[3]]), Array(5).fill(['transport', 'wasm-worker', 'request']));
assert.deepEqual(recorded.map(e => e[1].match(/command: "(\w+)"/)[1]),
  ['toplevel_call', 'toplevel_next', 'toplevel_stop', 'toplevel_abort', 'toplevel_respond']);
assert.equal(recorded[0][1], '{\n  command: "toplevel_call",\n  pid: 17,\n  goal: "member(X, [a])",\n  options: "[limit(1)]"\n}');
recorded.length = 0;
nodeOptions.onEvent({type: 'answer', message: {type: 'success', data: [{X: 'a'}], more: false}});
nodeOptions.onEvent({type: 'traffic', message: {command: 'toplevel_halt', pid: 3}, direction: 'request'});
nodeOptions.onEvent({type: 'log', level: 'info', text: 'SWI-WASM worker toplevel actor ready.', scope: 'swi-wasm'});
nodeOptions.onEvent({type: 'prompt', data: '|:'});
nodeOptions.onEvent({type: 'output', data: 'hi'});
nodeOptions.onEvent({type: 'output', data: 'from a remote node', source: 'remote'});
nodeOptions.onEvent({type: 'statechart_trace', data: 'configuration([idle])'});
nodeOptions.onEvent({type: 'statechart_trace', data: 'microstep(a,b)'});
assert.deepEqual(plain(recorded.map(e => [e[0], e[2], e[3] || null])), [
  ['transport', 'wasm-worker', 'response'], ['transport', 'wasm-worker', 'request'], ['info', 'swi-wasm', null],
  ['transport', 'wasm-worker', 'response'], ['transport', 'wasm-worker', 'response'], ['info', 'output', null], ['trace', 'statechart', null]]);
assert.equal(recorded[6][1], 'swi-wasm: In: [idle]', 'traces in the demonstrator wording');
assert.equal(events.length, 8, 'every event still reaches the terminal');

const logger = context.WPStudio.components.WpLogger;
const filters = client.logFormat.loggerFilters('actor');
const entries = [
  {id: 4, kind: 'transport', scope: 'wasm-worker', direction: 'response', time: 't', message: '{"type":"success","data":[{"P":"5@localhost"}]}'},
  {id: 3, kind: 'trace', scope: 'statechart', time: 't', message: 'swi-wasm: In: [idle]'},
  {id: 2, kind: 'error', scope: 'query', time: 't', message: 'error(type_error(integer,a),_)'},
  {id: 1, kind: 'info', scope: 'query', time: 't', message: 'S = 9@localhost.'}
];
const view = {entries, filters, visibleKinds: ['info', 'transport'], emitted: [], $emit(...a) { this.emitted.push(a); }};
for (const [name, method] of Object.entries(logger.methods)) view[name] = method.bind(view);
assert.deepEqual(logger.computed.shown.call(view).map(e => e.id), [4, 2, 1], 'traces hidden; errors count as Info');
assert.equal(view.kindLabel(entries[0]), 'API');
assert.equal(view.scopeLabel(entries[0]), 'STATEFUL WORKER · JS OBJECT');
// Pretty-printed JSON is shown as sent, as in the demonstrator.
assert.equal(view.message(entries[0]), '{\n  "type": "success",\n  "data": [\n    {\n      "P": "5@localhost"\n    }\n  ]\n}');
assert.equal(view.message(entries[2]), 'Type error: integer expected, found a (an atom)');
assert.equal(view.message(entries[3]), 'S = 9.');
view.toggle('trace', true);
assert.deepEqual(plain(view.emitted.pop()), ['update-kinds', ['info', 'trace', 'transport']], 'filters keep their order');
view.toggle('info', false);
assert.deepEqual(plain(view.emitted.pop()), ['update-kinds', ['transport']]);

console.log('Web Prolog Studio logger: entries, filters, formatting and browser-node traffic check out');
