'use strict';
// Web Prolog Studio's terminal: the query loop (web/vendor/studio/js/toplevel.js)
// against a fake browser-node session and screen, and the terminal component's
// wiring to jquery.terminal and SwiWasmNode.create, with fakes for both.
// Phase 4 of docs/EDITOR_UI_PLAN.md.
//   node tests/wasm/studio_toplevel.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '../..');
const runtime = require(path.join(root, 'web/vendor/swi-wasm-node.js'));
const toplevel = require(path.join(root, 'web/vendor/studio/js/toplevel.js'));
const client = {
  queryText: require(path.join(root, 'web/vendor/wp-client/query-text.js')),
  pidFormat: require(path.join(root, 'web/vendor/wp-client/pid-format.js')),
  logFormat: require(path.join(root, 'web/vendor/wp-client/log-format.js')),
  outputFormat: require(path.join(root, 'web/vendor/wp-client/output-format.js')).create(runtime.helpers),
  nodeInfo: require(path.join(root, 'web/vendor/wp-client/node-info.js'))
    .create(runtime.helpers, require(path.join(root, 'web/vendor/wp-client/examples.js')))
};
const studioNode = require(path.join(root, 'web/vendor/studio/js/node.js'));
const tick = () => new Promise(resolve => setImmediate(resolve));

function harness(doc, firstReplies, extra) {
  const out = [];
  const sessions = [];
  // Replies for the next session that is made.
  const queued = [];
  const timers = [];
  let prompt = '';
  const screen = {
    echo: t => out.push(['echo', t]), command: t => out.push(['command', t]), info: t => out.push(['info', t]),
    error: t => out.push(['error', t]), timing: t => out.push(['timing', t]),
    setPrompt: t => { prompt = t; }, getPrompt: () => prompt, updateLast: t => out.push(['update', t]),
    pause: () => {}, resume: () => {}, clear: () => out.push(['clear']), state: () => {}
  };
  function createSession(onEvent, sharedDb) {
    const s = {onEvent, sharedDb, calls: [], replies: sessions.length ? queued.splice(0) : (firstReplies || []).slice(), disposed: false, quote: t => "'" + t.replace(/'/g, "''") + "'"};
    const reply = name => (...args) => {
      s.calls.push([name, ...args]);
      const next = s.replies.shift();
      return typeof next === 'function' ? next() : Promise.resolve(next);
    };
    Object.assign(s, {open: reply('open'), query: reply('query'), next: reply('next'), stop: reply('stop'),
      abort: reply('abort'), reload: reply('reload'), input: t => s.calls.push(['input', t]),
      dispose: () => { s.disposed = true; }});
    sessions.push(s);
    return s;
  }
  const logs = [];
  const t = toplevel.create({screen, client, createSession, program: () => doc, log: (...entry) => logs.push(entry),
    setTimeout: (fn, ms) => { timers.push({fn, ms}); return timers.length; }, clearTimeout: id => { timers[id - 1] = null; },
    isLocal: url => url === 'http://localhost:3060', ...(extra || {})});
  return {t, out, sessions, timers, doc, logs, queued, prompt: () => prompt, session: () => sessions[sessions.length - 1]};
}

async function run(h, line, ...replies) {
  h.session().replies.push(...replies);
  h.out.length = 0;
  h.t.command(line);
  await tick(); await tick();
  return h.out.slice();
}

async function main() {
  // Start: the editor's Web Prolog program, comment lines stripped, is the shell's source.
  const doc = {label: 'q.pl', kind: 'prolog', text: '% facts\np(1).\np(2).\n'};
  const h = harness(doc);
  await h.t.start();
  assert.deepEqual(h.session().calls, [['open', 'p(1).\np(2).']]);
  assert.equal(h.t.state, 'query');
  assert.equal(h.prompt(), '?- ');

  // The first native query can fail at spawn, before any toplevel exists.
  const source = '% introductory comment\n/* two\n   lines */\n\np(a).\np(b.';
  let problem, restored;
  const native = harness({kind: 'prolog', text: source}, [], {
    loadProblem: p => { problem = p; }, restoreGoal: q => { restored = q; }
  });
  await native.t.start();
  await run(native, 'p(X).', {type: 'error', data: 'Session load failed: Syntax error: line 2: operator_expected'});
  assert.equal(problem.line, 6);
  assert.equal(problem.source, source);
  assert.match(problem.message, /Query not run/);
  assert.equal(restored, 'p(X).');
  native.doc.text = 'p(a).\np(b).\nwarn(X).';
  await run(native, restored, false, {type: 'success', data: [{X: 'a'}], more: true});
  assert.equal(problem, null);
  assert.equal(native.t.state, 'more');

  const recovery = harness({kind: 'prolog', text: ''}, null, {restoreGoal: q => { restored = q; }});
  await recovery.t.start();
  await run(recovery, 'write(hello)');
  assert.equal(restored, 'write(hello)');
  await run(recovery, 'X = .', {type: 'error', data: 'Syntax error: line 1: operator_balance'});
  assert.equal(restored, 'X = .');
  assert.equal(recovery.t.state, 'query');
  recovery.t.bindings = {Pid: '123'};
  await recovery.t.restart();
  assert.deepEqual(recovery.t.bindings, {});
  // The demonstrator's rules for terminal lines.
  assert.deepEqual(await run(h, 'p(X)'), [['command', '?- p(X)'], ['error', 'Queries must end with a full stop in the terminal.']]);
  assert.deepEqual(await run(h, ':help'), [['command', '?- :help'], ['echo', toplevel.HELP_TEXT]]);
  assert.deepEqual(await run(h, ''), [['command', '?- ']]);

  // A deterministic answer, then one with more: ; asks for the next and Enter stops.
  assert.deepEqual(await run(h, 'X = 1.', {type: 'success', data: [{X: '1'}], more: false}),
    [['command', '?- X = 1.'], ['echo', 'X = 1.']]);
  assert.deepEqual(h.session().calls.pop(), ['query', 'X = 1']);
  await run(h, 'p(X).', {type: 'success', data: [{X: '1'}], more: true});
  assert.equal(h.t.state, 'more');
  assert.equal(h.prompt(), 'X = 1 ');
  assert.deepEqual(await run(h, 'x'), [['command', 'X = 1 x'], ['error', 'Type ; for the next solution, or press Enter to stop.']]);
  assert.deepEqual(await run(h, ';', {type: 'success', data: [{X: '2'}], more: true}), [['command', 'X = 1 ;']]);
  assert.deepEqual(h.session().calls.pop(), ['next']);
  assert.deepEqual(await run(h, '', {type: 'stop'}), [['command', 'X = 2 '], ['update', 'X = 2.']]);
  assert.deepEqual(h.session().calls.pop(), ['stop']);
  assert.equal(h.t.state, 'query');
  // Space or ; from the keyboard calls next() without a typed line.
  await run(h, 'p(X).', {type: 'success', data: [{X: '1'}], more: true});
  h.out.length = 0;
  h.session().replies.push({type: 'success', data: [{X: '2'}], more: false});
  h.t.next(false);
  await tick();
  assert.deepEqual(h.out, [['command', 'X = 1 ;'], ['echo', 'X = 2.']]);

  // Failure, errors with the short summary, true without bindings, and local pids.
  assert.deepEqual((await run(h, 'fail.', {type: 'failure'})).pop(), ['echo', 'false.']);
  assert.deepEqual((await run(h, 'foo.', {type: 'error', data: 'error(existence_error(procedure,foo/0),foo/0)'})).pop(),
    ['error', 'Unknown procedure: foo/0']);
  assert.deepEqual((await run(h, 'true.', {type: 'success', data: [{}], more: false})).pop(), ['echo', 'true.']);
  assert.deepEqual((await run(h, 'self(S).', {type: 'success', data: [{S: '42@localhost'}], more: false})).pop(), ['echo', 'S = 42.']);

  // The demonstrator's log lines for answers, failures, errors and rejected input.
  assert.deepEqual(h.logs.filter(e => e[2] === 'query').slice(0, 3), [
    ['success', 'X = 1.', 'query'], ['success', 'X = 1', 'query'], ['success', 'X = 2', 'query']]);
  assert.ok(h.logs.some(e => e[0] === 'failure' && e[1] === 'false.'));
  assert.ok(h.logs.some(e => e[0] === 'error' && e[1] === 'Unknown procedure: foo/0' && e[2] === 'query'));
  assert.deepEqual(h.logs.find(e => e[0] === 'warn'), ['warn', 'Rejected terminal input without trailing full stop.']);
  assert.deepEqual(h.logs.find(e => e[0] === 'ui'), ['ui', 'Terminal help requested.']);

  // $Var refers to the latest binding; a missing one is reported, not sent.
  await run(h, 'X = 5.', {type: 'success', data: [{X: '5'}], more: false});
  await run(h, 'Y is $X + 1.', {type: 'success', data: [{Y: '6'}], more: false});
  assert.deepEqual(h.session().calls.pop(), ['query', 'Y is 5 + 1']);
  assert.deepEqual((await run(h, 'Z = $Q.')).pop(), ['error', 'No previous binding for $Q.']);
  assert.deepEqual((await run(h, 'Z = f($Q, $R).')).pop(), ['error', 'No previous bindings for $Q, $R.']);

  // A changed program is loaded into a new shell first; the new shell forgets bindings.
  doc.text = 'p(3).';
  const calls = h.session().calls.length;
  const changed = await run(h, 'p(X).', undefined, {type: 'success', data: [{X: '3'}], more: false});
  assert.deepEqual(h.session().calls.slice(calls), [['reload', 'p(3).'], ['query', 'p(X)']]);
  assert.deepEqual(changed, [['command', '?- p(X).'], ['info', '% Spawned new session and loaded q.pl'], ['echo', 'X = 3.']]);
  h.session().onEvent({type: 'session_replaced', pid: '7'});
  assert.deepEqual(h.t.bindings, {});
  await run(h, 'true.', {type: 'success', data: [{}], more: false});
  assert.equal(h.session().calls.filter(c => c[0] === 'reload').length, 1, 'an unchanged program is not reloaded');

  // src_text(<editor>) needs an SXML editor, whose text is sent quoted.
  assert.deepEqual((await run(h, 'statechart_spawn(P, [src_text(<editor>)]).')).pop(),
    ['error', 'src_text(<editor>) requires an active SXML editor.']);
  assert.deepEqual((await run(h, 'X = <editor>.')).pop(), ['error', 'The <editor> placeholder is only valid as src_text(<editor>).']);
  const sxml = harness({label: 'chart.xml', kind: 'statechart', text: "<statechart a='1'/>"});
  await sxml.t.start();
  assert.deepEqual(sxml.session().calls, [['open', '']], 'SXML documents are not loaded as Prolog');
  const spawned = await run(sxml, 'statechart_spawn(P, [src_text(<editor>)]).', {type: 'success', data: [{P: '9@localhost'}], more: false});
  assert.deepEqual(spawned.slice(1), [['info', '% <editor> expanded from "chart.xml".'], ['echo', 'P = 9.']]);
  assert.deepEqual(sxml.session().calls.pop(), ['query', "statechart_spawn(P, [src_text('<statechart a=''1''/>')])"]);
  // With the two modes, the program is loaded and src_text(<editor>) sends the SXML document.
  const both = harness({label: 'q.pl', kind: 'prolog', text: 'p(1).\n'}, null,
    {chart: () => ({label: 'door.sxml', kind: 'statechart', text: '<statechart/>'})});
  await both.t.start();
  assert.deepEqual(both.session().calls, [['open', 'p(1).']], 'the program is the shell\'s source');
  const fromChart = await run(both, 'statechart_spawn(P, [src_text(<editor>)]).', {type: 'success', data: [{P: '9@localhost'}], more: false});
  assert.deepEqual(fromChart.slice(1, 2), [['info', '% <editor> expanded from "door.sxml".']]);
  assert.deepEqual(both.session().calls.pop(), ['query', "statechart_spawn(P, [src_text('<statechart/>')])"]);

  // Output is tidied as in the demonstrator; timing lines are marked.
  h.out.length = 0;
  h.session().onEvent({type: 'output', data: '"hello\\n% 18 inferences in 0.5 seconds"'});
  h.session().onEvent({type: 'output', data: 'Warning: /worker_user_code.pl:3:'});
  h.session().onEvent({type: 'output', data: 'got 42@localhost', source: 'terminal'});
  assert.deepEqual(h.out, [['echo', 'hello'], ['timing', '% 0.500 seconds elapsed'], ['echo', 'got 42']]);

  // Input prompts are answered from the terminal.
  let pending;
  h.session().replies.push(() => new Promise(resolve => { pending = resolve; }));
  h.t.command('read(X).');
  await tick();
  h.session().onEvent({type: 'prompt', data: '|:'});
  assert.equal(h.t.state, 'prompt');
  assert.equal(h.prompt(), '|: ');
  h.t.command('hello.');
  assert.deepEqual(h.session().calls.pop(), ['input', 'hello.']);
  assert.equal(h.t.state, 'running');
  pending({type: 'success', data: [{X: 'hello'}], more: false});
  await tick();
  assert.equal(h.t.state, 'query');

  // Abort: the runtime's answer, or a restart when the Worker does not respond.
  h.session().replies.push(() => new Promise(resolve => { pending = resolve; }), undefined);
  h.t.command('repeat, fail.');
  await tick();
  h.out.length = 0;
  h.t.abort();
  assert.equal(h.timers.at(-1).ms, toplevel.ABORT_GRACE_MS);
  pending({type: 'abort'});
  await tick();
  assert.deepEqual(h.out, [['error', 'Computation aborted.']]);
  assert.equal(h.timers.at(-1), null, 'the restart timer is cancelled by the answer');
  h.session().replies.push(() => new Promise(resolve => { pending = resolve; }), undefined);
  h.t.command('repeat, fail.');
  await tick();
  h.out.length = 0;
  const stuck = h.session();
  h.t.abort();
  stuck.replies.length = 0;
  h.timers.at(-1).fn();
  assert.ok(stuck.disposed, 'the unresponsive node is disposed');
  assert.notEqual(h.session(), stuck);
  assert.deepEqual(h.session().calls, [['open', 'p(3).']], 'the new node loads the same program');
  assert.match(h.out[0][1], /^Computation aborted\. The browser node did not respond/);
  await tick();
  pending({type: 'abort'});
  stuck.onEvent({type: 'output', data: 'late'});
  await tick();
  assert.equal(h.out.length, 1, 'answers and events from the old node are ignored');
  assert.equal(h.t.state, 'query');

  // A Worker shell that rejects a query (a syntax error ends it) is replaced.
  const before = h.session();
  h.session().replies.push(() => Promise.reject(new Error('syntax_error(operator_expected)')));
  h.out.length = 0;
  h.t.command('broken(.');
  await tick(); await tick();
  assert.deepEqual(h.out.slice(1), [['error', 'Query syntax error (operator expected).']]);
  assert.ok(before.disposed && h.session() !== before);
  await tick();
  assert.equal(h.t.state, 'query');

  // :clear clears the screen; lines typed while a query runs are ignored.
  assert.deepEqual((await run(h, ':clear')).pop(), ['clear']);
  h.session().replies.push(() => new Promise(() => {}));
  h.t.command('receive({x -> true}).');
  await tick();
  h.out.length = 0;
  h.t.command('true.');
  assert.deepEqual(h.out, []);

  // A node that fails to start is reported.
  const failing = harness(doc, [() => Promise.reject(new Error('engine missing'))]);
  await failing.t.start();
  assert.deepEqual(failing.out, [['error', 'Could not start the browser node: engine missing']]);
  assert.equal(failing.t.state, 'query');

  // The component: jquery.terminal for the screen, SwiWasmNode.create for the session.
  const created = [];
  const node = {
    calls: [], swiWasm2ShellPid: '3', toplevelCallOptionsText: runtime.methods.toplevelCallOptionsText, open(o) { this.calls.push(['open', o]); return Promise.resolve(); },
    query(g, o) { this.calls.push(['query', g, o]); return Promise.resolve({type: 'success', data: [{X: '[[b;;]x]'}], more: false}); },
    replaceSwiWasm2Shell(s) { this.calls.push(['reload', s]); return Promise.resolve('8'); },
    prologQuotedText: runtime.methods.prologQuotedText, dispose() { this.calls.push(['dispose']); }
  };
  const echoed = [];
  let interpreter, termOptions;
  const term = {echo: (t, o) => echoed.push(t), set_prompt() {}, pause() {}, resume() {}, focus() {}, update() {},
    clear() {}, destroy() {}, resize() {}};
  const jq = host => ({terminal: (fn, options) => { interpreter = fn; termOptions = options; return term; }});
  jq.terminal = {escape_brackets: t => t.replace(/\[/g, '&#91;').replace(/\]/g, '&#93;')};
  const context = {console, URL, Promise, setTimeout, clearTimeout, location: {origin: 'http://localhost:3060'},
    jQuery: jq, Vue: {markRaw: x => x}, confirm: () => true,
    TrinityHost: {runtimeAssets: () => ({workerUrl: '/r/swi_wasm_actor_worker.js'}), nodeBase: null},
    SwiWasmNode: {create: options => { created.push(options); return node; }},
    WPClient: client};
  context.window = context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'web/vendor/studio/js/toplevel.js'), 'utf8'), context);
  vm.runInContext(fs.readFileSync(path.join(root, 'web/vendor/studio/js/components/terminal.js'), 'utf8'), context);
  const component = context.WPStudio.components.WpTerminal;
  const emitted = [];
  const browserNode = Object.assign({auth: 'open'}, studioNode.describe({kind: 'browser'}, context.TrinityHost, client.nodeInfo));
  const pane = Object.assign(component.data(), {$refs: {host: {}}, visible: true, node: browserNode,
    program: () => ({label: 'w.pl', kind: 'prolog', text: 'w(1).'}), $emit: (...a) => emitted.push(a)});
  for (const [name, method] of Object.entries(component.methods)) pane[name] = method.bind(pane);
  component.mounted.call(pane);
  await tick();
  assert.equal(created[0].mode, 'worker');
  assert.equal(created[0].workerUrl, '/r/swi_wasm_actor_worker.js', 'the static build supplies its runtime asset URLs');
  assert.equal(termOptions.greetings, false, 'the greeting waits for the node');
  assert.equal(echoed[0], 'Welcome to [[b;;]Web Prolog], running\nthe [[b;;]ACTOR] profile on node [[b;;]SWI-WASM,]\n' +
    'powered by [[!u;;;;https://www.swi-prolog.org/]SWI-Prolog].\n', "the demonstrator's greeting");
  const plain = value => JSON.parse(JSON.stringify(value));
  assert.deepEqual(plain(node.calls[0]), ['open', {source: 'w(1).'}]);
  assert.deepEqual(emitted.filter(e => e[0] === 'status').map(e => e[1]), ['starting', 'query']);
  interpreter('X = 1.');
  await tick(); await tick();
  assert.deepEqual(plain(node.calls[1]), ['query', 'X = 1', {limit: 1}]);
  assert.equal(echoed.at(-1), 'X = &#91;&#91;b;;&#93;x&#93;.', 'answers are escaped from jquery.terminal formatting');
  const logged = emitted.filter(e => e[0] === 'log').map(e => e.slice(1));
  assert.deepEqual(plain(logged.map(e => [e[0], e[2], e[3] || null])), [['info', 'goal', null], ['transport', 'wasm-worker', 'request'], ['success', 'query', null]],
    'the shell command and the answer reach the logger');
  pane.clear();
  assert.deepEqual(plain(emitted.at(-1).slice(0, 3)), ['log', 'ui', 'Terminal cleared.']);
  pane.program = () => ({label: 'w.pl', kind: 'prolog', text: 'w(2).'});
  interpreter('w(X).');
  await tick(); await tick();
  assert.deepEqual(plain(node.calls.slice(2, 4)), [['reload', 'w(2).'], ['query', 'w(X)', {limit: 1}]]);
  component.beforeUnmount.call(pane);
  assert.deepEqual(plain(node.calls.at(-1)), ['dispose']);

  // The browser node's shared database: the node starts with the one it
  // runs, a query never changes it, and applySharedDb restarts the node with
  // another one, or its own, forgetting bindings.
  let shared = 'kept(1).';
  const sh = harness({label: 's.pl', kind: 'prolog', text: 'p(1).'}, [], {sharedDb: () => shared});
  await sh.t.start();
  assert.equal(sh.session().sharedDb, 'kept(1).');
  shared = 'kept(2).';
  assert.deepEqual(await run(sh, 'kept(X).', {type: 'success', data: [{X: '1'}], more: false}),
    [['command', '?- kept(X).'], ['echo', 'X = 1.']]);
  assert.equal(sh.sessions.length, 1, 'a query keeps the node and the shared database it runs');
  sh.t.bindings = {Y: '7'};
  sh.queued.push(undefined);
  sh.out.length = 0;
  await sh.t.applySharedDb('kept(2).', 'mine.pl');
  assert.equal(sh.sessions.length, 2);
  assert.equal(sh.sessions[0].disposed, true);
  assert.equal(sh.session().sharedDb, 'kept(2).');
  assert.deepEqual(sh.session().calls, [['open', 'p(1).']]);
  assert.deepEqual(sh.out, [['info', '% Restarted the browser node with the shared database mine.pl and loaded s.pl']]);
  assert.equal(sh.t.state, 'query');
  assert.deepEqual(sh.t.bindings, {}, 'bindings from the old node are forgotten');
  assert.ok(sh.logs.some(entry => entry[0] === 'ui' && entry[1] === 'Browser node restarted with the shared database mine.pl.'));
  sh.queued.push(undefined);
  sh.out.length = 0;
  await sh.t.applySharedDb(null, 'shared_db.pl');
  assert.deepEqual(sh.out, [['info', '% Restarted the browser node with its own shared database and loaded s.pl']]);
  assert.equal(sh.sessions.length, 3);
  assert.equal(sh.session().sharedDb, null);
  sh.t.restart();
  assert.equal(sh.session().sharedDb, null, 'Restart keeps the shared database the node runs');

  console.log('Web Prolog Studio terminal: queries, answers, bindings, program loading, prompts, Abort and the shared database check out');
}

main().catch(error => { console.error(error); process.exit(1); });
