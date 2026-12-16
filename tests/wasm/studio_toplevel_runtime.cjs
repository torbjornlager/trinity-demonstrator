'use strict';
// Web Prolog Studio's terminal loop against the real pinned browser runtime:
// real SWI-Prolog WASM engines in worker threads, the session factory the
// terminal component uses, and a recording screen. No page, Vue or jQuery.
// Phase 4 of docs/EDITOR_UI_PLAN.md.
//   node tests/wasm/studio_toplevel_runtime.cjs   (after tools/setup_swi.py)
const assert = require('node:assert/strict');
const cp = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {Worker: Thread} = require('node:worker_threads');
const root = path.join(__dirname, '../..');
const setup = JSON.parse(cp.execFileSync('python3', [path.join(root, 'tools/setup_swi.py'), '--validate'], {encoding: 'utf8'}));
const web = path.join(root, 'web');
const BASE = 'http://studio.invalid/';

// A browser Worker made from a worker thread, serving the runtime's assets
// from the tracked links in web/ and the Prolog payloads from setup.
global.window = {clearTimeout, setTimeout, location: {origin: 'http://studio.invalid', href: BASE + 'studio'}};
class BrowserWorker {
  constructor(url) {
    assert.equal(url, BASE + 'swi_wasm_actor_worker.js');
    this.thread = new Thread(`
      const {parentPort, workerData} = require('node:worker_threads');
      const fs = require('node:fs'), path = require('node:path');
      global.self = {crypto: require('node:crypto').webcrypto, postMessage: m => parentPort.postMessage(m), close: () => {}};
      global.window = global.self;
      global.importScripts = url => {
        if (url !== workerData.base + 'swipl-bundle.js') throw new Error('unexpected engine URL ' + url);
        global.SWIPL = require(path.join(workerData.web, 'swipl-bundle.js'));
      };
      global.fetch = async url => {
        const prefix = workerData.base + 'wasm/';
        if (!url.startsWith(prefix)) throw new Error('unexpected payload URL ' + url);
        const text = fs.readFileSync(path.join(workerData.wasm, url.slice(prefix.length)), 'utf8');
        return {ok: true, text: async () => text};
      };
      (0, eval)(fs.readFileSync(path.join(workerData.web, 'swi_wasm_actor_worker.js'), 'utf8'));
      parentPort.on('message', data => self.onmessage({data}));
    `, {eval: true, workerData: {web, wasm: setup.wasm_root, base: BASE}});
    this.thread.on('message', data => { if (this.onmessage) this.onmessage({data}); });
    this.thread.on('error', error => { if (this.onerror) this.onerror(error); });
  }
  postMessage(message) { this.thread.postMessage(message); }
  terminate() { return this.thread.terminate(); }
}
global.Worker = BrowserWorker;

const runtime = require(path.join(web, 'vendor/swi-wasm-node.js'));
const client = {
  queryText: require(path.join(web, 'vendor/wp-client/query-text.js')),
  pidFormat: require(path.join(web, 'vendor/wp-client/pid-format.js')),
  logFormat: require(path.join(web, 'vendor/wp-client/log-format.js')),
  outputFormat: require(path.join(web, 'vendor/wp-client/output-format.js')).create(runtime.helpers)
};
const toplevel = require(path.join(web, 'vendor/studio/js/toplevel.js'));

// The terminal component's own session factory, with the static build's asset URLs.
const context = {console, URL, location: global.window.location, SwiWasmNode: runtime, WPClient: client,
  TrinityHost: {runtimeAssets: () => ({workerUrl: BASE + 'swi_wasm_actor_worker.js', engineUrl: BASE + 'swipl-bundle.js',
    prologBaseUrl: BASE + 'wasm/', sharedDatabaseUrl: null})}};
context.window = context;
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(web, 'vendor/studio/js/toplevel.js'), 'utf8'), context);
vm.runInContext(fs.readFileSync(path.join(web, 'vendor/studio/js/components/terminal.js'), 'utf8'), context);
const logged = [];
const record = (...entry) => logged.push(entry);

const doc = {label: 'facts.pl', kind: 'prolog', text: '% two facts\np(1).\np(2).\n'};
const out = [];
const sessions = [];
let prompt = '';
let state = '';
let settled = null;
const t = toplevel.create({
  client, preserveSource: true, program: () => doc,
  createSession: onEvent => { const s = context.WPStudio.browserNodeSession(onEvent, record); sessions.push(s); return s; },
  log: record,
  screen: {
    echo: x => out.push(['echo', x]), command: x => out.push(['command', x]), info: x => out.push(['info', x]),
    error: x => out.push(['error', x]), timing: x => out.push(['timing', x]),
    setPrompt: x => { prompt = x; }, getPrompt: () => prompt, updateLast: x => out.push(['update', x]),
    pause() {}, resume() {}, clear() {},
    state: name => { state = name; if (settled && name !== 'running' && name !== 'starting') { const r = settled; settled = null; r(name); } }
  }
});

function waitFor(names, ms = 60000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timed out waiting for ' + names + ' in ' + state)), ms);
    settled = name => { clearTimeout(timer); if (names.includes(name)) resolve(name); else reject(new Error('reached ' + name)); };
  });
}
async function type(line, expect = ['query']) {
  out.length = 0;
  const done = waitFor(expect);
  t.command(line);
  await done;
  return out.filter(entry => entry[0] !== 'command');
}

(async () => {
  try {
    const started = waitFor(['query'], 120000);
    t.start();
    await started;

    // Answers one at a time: ; for the next, Enter to stop.
    assert.deepEqual(await type('p(X).', ['more']), []);
    assert.equal(prompt, 'X = 1 ');
    assert.deepEqual(await type(';', ['query', 'more']), [['echo', 'X = 2.']]);
    await type('member(X, [a,b,c]).', ['more']);
    assert.deepEqual(await type(''), [['update', 'X = a.']]);
    assert.deepEqual(await type('X = 5.'), [['echo', 'X = 5.']]);
    assert.deepEqual(await type('Y is $X * 2.'), [['echo', 'Y = 10.']]);
    assert.deepEqual(await type('fail.'), [['echo', 'false.']]);
    assert.deepEqual(await type('nope.'), [['error', 'Unknown procedure: nope/0']]);

    // Output, then the answer.
    assert.deepEqual(await type('writeln(hello), X = 1.'), [['echo', 'hello'], ['echo', 'X = 1.']]);

    // An input prompt answered from the terminal.
    await type('read(X).', ['prompt']);
    assert.deepEqual(await type('hello.'), [['echo', 'X = hello.']]);

    // A prior valid program cannot mask a partial replacement.
    doc.text = '% line one\ncolour(red).\ncolour(blue.\n';
    for (let i=0; i<2; i++) {
      const bad = await type('colour(X).');
      assert.equal(bad.length, 1);
      assert.equal(bad[0][0], 'error');
      assert.match(bad[0][1], /Program load failed at line 3.*Query not run/);
    }
    doc.text = 'colour(red).\ncolour(blue).\nwarn(X).\n';
    await type('colour(X).', ['more']);
    assert.equal(prompt, 'X = red ');
    assert.deepEqual(await type(';'), [['echo', 'X = blue.']]);

    // The changed program is loaded into a new shell; the old definitions are gone.
    doc.text = 'q(7).';
    assert.deepEqual(await type('q(X).'), [['info', '% Spawned new session and loaded facts.pl'], ['echo', 'X = 7.']]);
    assert.deepEqual(await type('p(X).'), [['error', 'Unknown procedure: p/1']]);
    out.length = 0;
    t.command('X = $Y.');
    assert.deepEqual(out.slice(1), [['error', 'No previous binding for $Y.']], 'the new shell forgets bindings');

    // Actors outlive a program reload, as in the demonstrator.
    await type('spawn(receive({ping(F) -> F ! pong}), P, [alias(keeper)]).');
    doc.text = 'q(8).';
    assert.deepEqual((await type('self(S), keeper ! ping(S), receive({pong -> true})).')).slice(0, 1),
      [['info', '% Spawned new session and loaded facts.pl']]);

    // Abort reaches a query waiting in receive.
    out.length = 0;
    const aborted = waitFor(['query']);
    t.command('receive({never -> true}).');
    setTimeout(() => t.abort(), 300);
    await aborted;
    assert.deepEqual(out.filter(entry => entry[0] !== 'command'), [['error', 'Computation aborted.']]);
    assert.deepEqual(await type('X = after.'), [['echo', 'X = after.']]);

    // The logger gets the shell commands, the replies, the runtime's lines and statechart traces.
    logged.length = 0;
    await type('statechart_spawn(P, [trace(true), src_text(\'<statechart version="0.2" initial="s"><state id="s"/></statechart>\')]), sleep(0.3).');
    await new Promise(resolve => setTimeout(resolve, 200));
    const requests = logged.filter(e => e[0] === 'transport' && e[3] === 'request').map(e => e[1]);
    assert.ok(requests.some(text => /command: "toplevel_call"/.test(text) && /statechart_spawn/.test(text)), 'the call is logged');
    assert.ok(logged.some(e => e[0] === 'transport' && e[3] === 'response' && /type: "success"/.test(e[1])), 'the answer is logged');
    assert.ok(logged.some(e => e[0] === 'trace' && /^[0-9]+: In: /.test(e[1]) && e[2] === 'statechart'), 'traces are logged');
    assert.ok(logged.some(e => e[0] === 'success' && e[2] === 'query'), 'the answer line is logged');

    // The Worker's engine sees Abort even in a goal with no I/O, so the
    // restart after toplevel.ABORT_GRACE_MS stays a safety net.
    out.length = 0;
    const spun = waitFor(['query'], 120000);
    t.command('repeat, fail.');
    setTimeout(() => t.abort(), 300);
    await spun;
    assert.deepEqual(out.filter(entry => entry[0] === 'error'), [['error', 'Computation aborted.']]);
    assert.deepEqual(await type('q(X).'), [['echo', 'X = 8.']], 'the program is loaded after Abort');

    // A syntax error ends the Worker shell; a new one takes its place.
    out.length = 0;
    const replaced = waitFor(['query'], 120000);
    t.command('broken(.');
    await replaced;
    assert.equal(out.filter(entry => entry[0] === 'error').length, 1);
    // Keep Worker implementation details out of the correction prompt.
    assert.match(out.find(entry => entry[0] === 'error')[1], /^Query syntax error \(end of clause\)\./);
    assert.deepEqual(await type('q(X).'), [['echo', 'X = 8.']], 'the new shell has the program');

    console.log('Web Prolog Studio terminal on the real browser runtime: answers, paging, prompts, reloads, Abort and recovery check out');
  } finally {
    t.dispose();
    sessions.forEach(s => s.dispose());
  }
  setTimeout(() => process.exit(0), 50);
})().catch(error => { console.error(error); t.dispose(); process.exit(1); });
