'use strict';
// The ISOTOPE session (web/vendor/wp-client/isotope-session.js) against a fake
// node that answers each HTTP request as a node's API does, and JSON requests
// (web/vendor/wp-client/http-request.js). Covers lazy spawning with the
// program, polling after `responded` and output, the `timeout` that keeps a
// query running, prompts and their references, Next, Stop, Abort and its
// query generation, the node ending the session, errors, program reloads
// (spawn first, then a best-effort halt) and disposal.
// Phase 5 of docs/EDITOR_UI_PLAN.md.
//   node tests/wasm/wp_client_isotope_session.cjs
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.join(__dirname, '../..');
const runtime = require(path.join(root, 'web/vendor/swi-wasm-node.js'));
const isotopeSession = require(path.join(root, 'web/vendor/wp-client/isotope-session.js'));
const httpRequest = require(path.join(root, 'web/vendor/wp-client/http-request.js'));
const outputFormat = require(path.join(root, 'web/vendor/wp-client/output-format.js')).create(runtime.helpers);
const createHost = require(path.join(root, 'web/vendor/trinity-host.js'));
const tick = async (n = 6) => { for (let i = 0; i < n; i++) await new Promise(resolve => setImmediate(resolve)); };
const plain = value => JSON.parse(JSON.stringify(value));

// A node whose replies are queued per path; a reply may be a function of the request.
function fakeNode() {
  const requests = [];
  const queues = {};
  const waiting = [];
  const node = {
    requests,
    reply(path, ...events) { (queues[path] = queues[path] || []).push(...events); },
    // Requests answered later, by hand.
    hold(path) { (queues[path] = queues[path] || []).push('hold'); },
    release(index, event) { waiting[index](event); },
    request(path, options) {
      requests.push([path, plain(options.params || options.jsonBody || {})]);
      const next = (queues[path] || []).shift();
      if (next === 'hold') return new Promise((resolve, reject) => waiting.push(e => e instanceof Error ? reject(e) : resolve(e)));
      if (next instanceof Error) return Promise.reject(next);
      return Promise.resolve(next === undefined ? {type: 'failure'} : next);
    }
  };
  return node;
}

function make(node) {
  const events = [];
  const logs = [];
  const traces = [];
  const session = isotopeSession.create({
    request: node.request, methods: runtime.methods, outputFormat,
    onEvent: e => events.push(e), log: (...entry) => logs.push(entry),
    describeError: e => outputFormat.describeJsonError(e, false),
    traceText: (data, pid) => pid + ': ' + outputFormat.humanizeStatechartTrace(outputFormat.renderOutputData(data)),
    onTrace: (data, pid) => traces.push([data, pid])
  });
  return {session, events, logs, traces};
}

async function main() {
  // The first query spawns the session with the program, then calls; `responded`
  // and output are followed by a poll; a `timeout` is noted once and polled again.
  let node = fakeNode();
  let h = make(node);
  await h.session.open('p(1).');
  assert.deepEqual(node.requests, [], 'opening sends nothing');
  node.reply('/toplevel_spawn', {type: 'spawned', pid: '5'});
  node.reply('/toplevel_call', {type: 'responded', pid: '5'});
  node.reply('/toplevel_poll', {type: 'output', pid: '5', data: 'hi', stdout: 'hi\n'}, {type: 'timeout', pid: '5'}, {type: 'timeout', pid: '5'},
    {type: 'statechart_trace', pid: '9', data: 'configuration([a])'}, {type: 'success', pid: '5', data: [{X: '1'}], more: true});
  let answer = await h.session.query('slow(X)');
  assert.deepEqual(answer, {type: 'success', data: [{X: '1'}], more: true});
  assert.deepEqual(node.requests.map(r => r[0]), ['/toplevel_spawn', '/toplevel_call', '/toplevel_poll', '/toplevel_poll',
    '/toplevel_poll', '/toplevel_poll', '/toplevel_poll']);
  assert.deepEqual(node.requests[0][1], {options: "[session(true),src_text('p(1).')]"});
  assert.deepEqual(node.requests[1][1], {pid: '5', goal: 'slow(X)', limit: '1', format: 'json'});
  assert.deepEqual(node.requests[2][1], {pid: '5', format: 'json'});
  assert.deepEqual(plain(h.events), [{type: 'session_replaced'}, {type: 'output', data: 'hi', stdout: 'hi\n'}]);
  assert.deepEqual(h.traces, [['configuration([a])', '9']], 'every trace reaches onTrace, with the chart\'s pid');
  assert.deepEqual(h.logs.filter(e => e[0] !== 'transport'), [
    ['session', 'ISOTOPE session spawned: 5', 'isotope'],
    ['info', 'hi', 'isotope'],
    ['info', 'Still running. Press Abort to interrupt it.', 'isotope'],
    ['trace', '9: In: [a]', 'statechart']]);
  assert.deepEqual(h.logs[0], ['transport', '{\n  "type": "spawned",\n  "pid": "5"\n}', 'isotope', 'response']);

  // Next, then Stop, which waits for the node and then logs.
  node.reply('/toplevel_next', {type: 'success', pid: '5', data: [{X: '2'}], more: true});
  assert.deepEqual((await h.session.next()).data, [{X: '2'}]);
  node.reply('/toplevel_stop', {type: 'stop'});
  assert.deepEqual(await h.session.stop(), {type: 'stop'});
  assert.deepEqual(h.logs.at(-1), ['session', 'ISOTOPE paging stopped.', 'isotope']);
  node.reply('/toplevel_stop', new Error('503 Service Unavailable'));
  assert.deepEqual(await h.session.stop(), {type: 'error', data: '503 Service Unavailable'});

  // Failure, an error, an unexpected reply and a request that fails.
  for (const [reply, expected] of [
    [{type: 'failure'}, {type: 'failure'}],
    [{type: 'error', data: 'Unknown procedure: q/0'}, {type: 'error', data: 'Unknown procedure: q/0'}],
    [{type: 'mystery'}, {type: 'error', data: 'Unexpected response from node.'}],
    [new Error('Too many requests'), {type: 'error', data: 'Too many requests'}]]) {
    node.reply('/toplevel_call', reply);
    assert.deepEqual(await h.session.query('q'), expected);
  }

  // A prompt: the reply carries its reference; a refused reply keeps the prompt open.
  node.reply('/toplevel_call', {type: 'prompt', pid: '5', data: '|:', prompt_ref: 3});
  answer = h.session.query('read(X)');
  await tick();
  assert.deepEqual(h.events.at(-1), {type: 'prompt', data: '|:'});
  const refused = new Error('stale prompt');
  refused.json = {type: 'error', code: 'invalid_prompt_ref'};
  node.reply('/toplevel_respond', refused, {type: 'success', pid: '5', data: [{X: 'hi'}], more: false});
  h.session.input(' hi. ');
  await tick();
  assert.deepEqual(node.requests.at(-1), ['/toplevel_respond', {pid: '5', input: 'hi.', format: 'json', prompt_ref: '3'}]);
  assert.deepEqual(h.logs.at(-1), ['warn', 'Input rejected: invalid or missing prompt reference.', 'isotope']);
  assert.deepEqual(h.events.at(-1), {type: 'prompt', data: '|:'}, 'the prompt is shown again');
  h.session.input('');
  assert.equal(node.requests.at(-1)[1].input, "''");
  assert.deepEqual((await answer).data, [{X: 'hi'}]);

  // Abort: the waiting call becomes stale; the reply to /toplevel_abort ends the query.
  node.hold('/toplevel_call');
  node.reply('/toplevel_abort', {type: 'abort', pid: '5'});
  answer = h.session.query('repeat, fail');
  await tick();
  await h.session.abort();
  assert.deepEqual(node.requests.at(-1), ['/toplevel_abort', {pid: '5', format: 'json'}]);
  assert.deepEqual(await answer, {type: 'abort'});
  node.release(0, {type: 'timeout', pid: '5'});
  await tick();
  assert.equal(node.requests.at(-1)[0], '/toplevel_abort', 'the stale call is not polled again');

  // A changed program: the replacement is spawned first, then the old session halted.
  node.reply('/toplevel_spawn', {type: 'spawned', pid: '6'});
  node.reply('/toplevel_halt', {type: 'halted', pid: '5'});
  assert.equal(await h.session.reload('p(2).'), true);
  await tick();
  assert.deepEqual(node.requests.slice(-2), [['/toplevel_spawn', {options: "[session(true),src_text('p(2).')]"}], ['/toplevel_halt', {pid: '5', format: 'json'}]]);
  assert.equal(h.session.pid, '6');
  // An older node without /toplevel_halt, and a reply that is not `halted`, are only warned about.
  node.reply('/toplevel_spawn', {type: 'spawned', pid: '7'}, {type: 'spawned', pid: '8'});
  node.reply('/toplevel_halt', new Error('404 Not Found'), {type: 'error'});
  await h.session.reload('p(3).');
  await tick();
  assert.deepEqual(h.logs.at(-1), ['warn', "Could not retire ISOTOPE session 6; the node's idle-session cleanup will reclaim it. 404 Not Found", 'isotope']);
  await h.session.reload('p(4).');
  await tick();
  assert.deepEqual(h.logs.at(-1), ['warn', 'Could not confirm retirement of ISOTOPE session 7.', 'isotope']);
  // A replacement the node refuses keeps the old session.
  node.reply('/toplevel_spawn', {type: 'error', data: 'Syntax error: operator expected'});
  await assert.rejects(h.session.reload('p('), /^Error: Session load failed: Syntax error: operator expected$/);
  assert.equal(h.session.pid, '8');

  // The node ends the session: forgotten, and the next query spawns a new one with the program.
  node.reply('/toplevel_call', {type: 'down', pid: '8'});
  assert.deepEqual(await h.session.query('loop'), {type: 'error',
    data: 'The node ended this session, for example at its resource limit. Its private database is gone; the next query starts a new session.'});
  assert.deepEqual(h.logs.at(-1), ['session', 'ISOTOPE session ended: 8', 'isotope']);
  assert.equal(h.session.pid, null);
  assert.deepEqual(await h.session.next(), {type: 'error', data: 'No active ISOTOPE session.'});
  node.reply('/toplevel_spawn', {type: 'spawned', pid: '9'});
  node.reply('/toplevel_call', {type: 'error', code: 'session_lost', data: 'gone'});
  assert.deepEqual(await h.session.query('p(X)'), {type: 'error',
    data: 'The node no longer has this session (it ended or expired). The next query starts a new session.'});
  assert.deepEqual(node.requests.find(r => r[0] === '/toplevel_spawn' && r[1].options.includes('p(4)')), ['/toplevel_spawn', {options: "[session(true),src_text('p(4).')]"}]);

  // Spawns that fail.
  node.reply('/toplevel_spawn', {type: 'error', data: 'Syntax error'}, {type: 'odd'});
  assert.deepEqual(await h.session.query('p(X)'), {type: 'error', data: 'Session load failed: Syntax error'});
  assert.deepEqual(await h.session.query('p(X)'), {type: 'error', data: 'Failed to spawn ISOTOPE session.'});

  // Disposal halts the session, best effort, as resetIsotopeTransport does.
  node.reply('/toplevel_spawn', {type: 'spawned', pid: '10'});
  node.reply('/toplevel_call', {type: 'success', data: [], more: false});
  await h.session.query('true');
  node.reply('/toplevel_halt', new Error('offline'));
  h.session.dispose();
  await tick();
  assert.deepEqual(node.requests.at(-1), ['/toplevel_halt', {pid: '10', format: 'json'}]);
  assert.deepEqual(h.logs.at(-1), ['session', 'ISOTOPE session reset: 10', 'isotope']);
  assert.equal(h.session.quote("a'b"), "'a''b'");

  // Without a session yet, a reload only changes the program the first query loads; input has nowhere to go.
  node = fakeNode();
  h = make(node);
  assert.equal(await h.session.reload('r(1).'), false);
  answer = h.session.query('true');
  h.session.input('x.');
  assert.deepEqual(await answer, {type: 'error', data: 'No active prompt session.'});
  assert.deepEqual(node.requests[0], ['/toplevel_spawn', {options: "[session(true),src_text('r(1).')]"}]);

  // JSON requests, as the demonstrator's requestJson makes them.
  const host = createHost({mode: 'static', nodeUrl: 'https://node.example/prolog', credentials: 'include'}, new URL('https://ui.example/studio'));
  const calls = [], logs = [];
  let unauthorized = 0;
  const context = reply => ({host, log: (...e) => logs.push(e), onUnauthorized: () => unauthorized++,
    fetch: async (url, init) => { calls.push([url, init]); return reply; }});
  const reply = (status, text) => ({status, ok: status === 200, statusText: 'Status ' + status, text: async () => text});
  assert.deepEqual(await httpRequest.requestJson('/toplevel_call', {method: 'POST', logScope: 'isotope', params: {pid: '1', goal: 'X = a b'}},
    context(reply(200, '{"type":"success"}'))), {type: 'success'});
  assert.deepEqual(calls[0], ['https://node.example/prolog/toplevel_call', {method: 'POST', credentials: 'include', body: 'pid=1&goal=X+%3D+a+b',
    headers: {Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8'}}]);
  assert.deepEqual(logs[0], ['transport', 'POST https://node.example/prolog/toplevel_call body=pid=1&goal=X+%3D+a+b', 'isotope', 'request']);
  await httpRequest.requestJson('/toplevel_spawn', {method: 'POST', jsonBody: {options: '[]'}}, context(reply(200, '')));
  assert.equal(calls[1][1].body, '{"options":"[]"}');
  assert.deepEqual(logs[1], ['transport', 'POST https://node.example/prolog/toplevel_spawn body={"options":"[]"}', 'http', 'request']);
  await httpRequest.requestJson('/admin/runtime', {params: {q: 'a'}}, context(reply(200, '{}')));
  assert.equal(calls[2][0], 'https://node.example/prolog/admin/runtime?q=a');
  await assert.rejects(httpRequest.requestJson('/call', {}, context(reply(401, '{"message":"Authentication required"}'))),
    error => error.message === 'Authentication required' && error.status === 401 && error.json.message === 'Authentication required');
  assert.equal(unauthorized, 1, 'a static page is told its node refused it');
  await assert.rejects(httpRequest.requestJson('/call', {}, context(reply(502, 'Bad gateway'))), error => error.message === 'Bad gateway' && error.status === 502);
  await assert.rejects(httpRequest.requestJson('/call', {}, context(reply(500, ''))), error => error.message === '500 Status 500' && error.status === 500);

  console.log('wp-client ISOTOPE session: spawning, polling, timeouts, prompts, Abort, ended sessions, reloads and requests check out');
}

main().catch(error => { console.error(error); process.exit(1); });
