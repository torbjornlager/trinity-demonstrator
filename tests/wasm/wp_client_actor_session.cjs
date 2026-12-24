'use strict';
// The ACTOR session (web/vendor/wp-client/actor-session.js) against a fake
// WebSocket that answers as a node's /ws does: lazy spawning with the program,
// answers, paging, prompts and their references, errors, timeouts, Abort,
// exits, program reloads, timeouts on spawn and retirement, and the socket
// failing or closing. Phase 5 of docs/EDITOR_UI_PLAN.md.
//   node tests/wasm/wp_client_actor_session.cjs
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.join(__dirname, '../..');
const runtime = require(path.join(root, 'web/vendor/swi-wasm-node.js'));
const actorSession = require(path.join(root, 'web/vendor/wp-client/actor-session.js'));
const logFormat = require(path.join(root, 'web/vendor/wp-client/log-format.js'));
const outputFormat = require(path.join(root, 'web/vendor/wp-client/output-format.js')).create(runtime.helpers);
const tick = () => new Promise(resolve => setImmediate(resolve));
const plain = value => JSON.parse(JSON.stringify(value));

const sockets = [];
class FakeSocket {
  constructor(url) { this.url = url; this.readyState = 0; this.sent = []; sockets.push(this); }
  send(text) { this.sent.push(JSON.parse(text)); }
  close() { this.readyState = 3; this.closed = true; }
  open() { this.readyState = 1; this.onopen(); }
  reply(event) { this.onmessage({data: JSON.stringify(event)}); }
  get last() { return this.sent[this.sent.length - 1]; }
}

function make(extra = {}) {
  const events = [];
  const logs = [];
  const timers = [];
  const traces = [];
  const session = actorSession.create(Object.assign({
    url: 'ws://node.test/ws', WebSocket: FakeSocket, methods: runtime.methods, logFormat, outputFormat,
    onEvent: e => events.push(e), log: (...entry) => logs.push(entry),
    describeError: e => outputFormat.describeJsonError(e, false),
    connectError: () => 'WebSocket error.',
    traceText: (data, pid) => pid + ': ' + outputFormat.humanizeStatechartTrace(outputFormat.renderOutputData(data)),
    onTrace: (data, pid) => traces.push([data, pid]),
    setTimeout: (fn, ms) => { const t = {fn, ms}; timers.push(t); return t; },
    clearTimeout: t => { if (t) t.cleared = true; }
  }, extra));
  return {session, events, logs, timers, traces};
}

async function main() {
  // Nothing happens on the node until the first query, which spawns the toplevel with the program.
  let h = make();
  await h.session.open('p(1).\np(2).');
  assert.equal(sockets.length, 0, 'opening sends nothing');
  let answer = h.session.query('p(X)');
  await tick();
  let ws = sockets.at(-1);
  assert.equal(ws.url, 'ws://node.test/ws');
  ws.open();
  await tick();
  assert.deepEqual(ws.sent, [{command: 'toplevel_spawn', options: "[session(true),src_text('p(1).\\np(2).')]"}]);
  assert.equal(h.timers.at(-1).ms, actorSession.SPAWN_TIMEOUT_MS);
  ws.reply({type: 'spawned', pid: 'a1@n'});
  await tick();
  assert.ok(h.timers.at(-1).cleared, 'the spawn timer stops');
  assert.deepEqual(ws.last, {command: 'toplevel_call', goal: 'p(X)', options: '[limit(1)]', pid: 'a1@n'}, 'commands go out sorted');
  ws.reply({type: 'success', pid: 'a1@n', data: [{X: '1'}], more: true});
  assert.deepEqual(await answer, {type: 'success', data: [{X: '1'}], more: true});
  assert.equal(h.session.pid, 'a1@n');

  // Abort before the first spawn reply must not send the cancelled goal.
  // A second query may already be waiting for the same toplevel.
  {
    const slow = make().session;
    await slow.open('');
    const cancelled = slow.query('sleep(60)');
    await tick();
    const socket = sockets.at(-1);
    socket.open();
    await tick();
    assert.equal(socket.last.command, 'toplevel_spawn');
    await slow.abort();
    const next = slow.query('true');
    socket.reply({type: 'spawned', pid: 'late@n'});
    await tick();
    assert.deepEqual(socket.sent.filter(m => m.command === 'toplevel_call').map(m => m.goal), ['true']);
    assert.deepEqual(await cancelled, {type: 'abort'});
    socket.reply({type: 'success', pid: 'late@n', data: [{}], more: false});
    assert.equal((await next).type, 'success');
    slow.dispose();
  }

  // The next answer, then Stop, which does not wait for the node.
  answer = h.session.next();
  assert.deepEqual(ws.last, {command: 'toplevel_next', pid: 'a1@n'});
  ws.reply({type: 'success', pid: 'a1@n', data: [{X: '2'}], more: true});
  assert.deepEqual((await answer).data, [{X: '2'}]);
  assert.deepEqual(await h.session.stop(), {type: 'stop'});
  assert.deepEqual(ws.last, {command: 'toplevel_stop', pid: 'a1@n'});
  ws.reply({type: 'stop', pid: 'a1@n'});

  // The log has the demonstrator's lines: commands sorted and pretty, replies as sent.
  assert.deepEqual(h.logs[0], ['session', 'ACTOR socket connected.', 'actor']);
  assert.deepEqual(h.logs[1], ['transport', '{\n  "command": "toplevel_spawn",\n  "options": "[session(true),src_text(\'p(1).\\\\np(2).\')]"\n}', 'ws', 'request']);
  assert.deepEqual(h.logs[2], ['transport', '{\n  "type": "spawned",\n  "pid": "a1@n"\n}', 'ws', 'response']);
  assert.deepEqual(h.logs[3], ['session', 'ACTOR session spawned: a1@n', 'actor']);
  assert.ok(h.logs.some(e => e[0] === 'session' && e[1] === 'ACTOR paging stopped.'));

  // Failure, a node error, a timeout and Abort end the query.
  for (const [reply, expected] of [
    [{type: 'failure'}, {type: 'failure'}],
    [{type: 'error', data: 'Unknown procedure: q/0', details: 'error(existence_error(procedure,q/0),q/0)'}, {type: 'error', data: 'Unknown procedure: q/0'}],
    [{type: 'timeout'}, {type: 'error', data: 'Timeout exceeded'}],
    [{type: 'abort'}, {type: 'abort'}]]) {
    answer = h.session.query('q');
    await tick();
    ws.reply(Object.assign({pid: 'a1@n'}, reply));
    assert.deepEqual(await answer, expected);
  }
  answer = h.session.query('repeat, fail');
  await tick();
  await h.session.abort();
  assert.deepEqual(ws.last, {command: 'toplevel_abort', pid: 'a1@n'});
  ws.reply({type: 'abort', pid: 'a1@n'});
  assert.deepEqual(await answer, {type: 'abort'});

  // Output and statechart traces reach the loop and the log.
  answer = h.session.query('writeln(hi)');
  await tick();
  ws.reply({type: 'output', pid: 'a1@n', data: 'hi\n'});
  ws.reply({type: 'output', pid: 'a1@n', data: 'ho', stdout: 'ho\n'});
  ws.reply({type: 'statechart_trace', pid: 'c7@n', data: 'configuration([idle])'});
  ws.reply({type: 'success', pid: 'a1@n', data: [], more: false});
  await answer;
  assert.deepEqual(plain(h.events.filter(e => e.type === 'output')), [{type: 'output', data: 'hi\n'}, {type: 'output', data: 'ho', stdout: 'ho\n'}]);
  assert.deepEqual(h.logs.filter(e => e[0] === 'info' || e[0] === 'trace'),
    [['info', 'hi\n', 'actor'], ['info', 'ho', 'actor'], ['trace', 'c7@n: In: [idle]', 'statechart']]);
  assert.deepEqual(h.traces, [['configuration([idle])', 'c7@n']], 'every trace reaches onTrace, with the chart\'s pid');

  // An input prompt: the reply carries the prompt's reference; a refused reply keeps the prompt open.
  answer = h.session.query('read(X)');
  await tick();
  ws.reply({type: 'prompt', pid: 'a1@n', data: '|:', prompt_ref: 41});
  assert.deepEqual(h.events.at(-1), {type: 'prompt', data: '|:'});
  h.session.input('  hello.  ');
  assert.deepEqual(ws.last, {command: 'toplevel_respond', input: 'hello.', pid: 'a1@n', prompt_ref: '41'});
  ws.reply({type: 'error', code: 'invalid_prompt_ref', pid: 'a1@n', data: 'stale'});
  assert.deepEqual(h.events.at(-1), {type: 'prompt', data: '|:'}, 'the prompt is shown again');
  assert.deepEqual(h.logs.at(-1), ['warn', 'Input rejected: invalid or missing prompt reference.', 'actor']);
  h.session.input('');
  assert.equal(ws.last.input, "''", 'an empty reply is the empty atom');
  ws.reply({type: 'responded', pid: 'a1@n'});
  ws.reply({type: 'success', pid: 'a1@n', data: [{X: 'hello'}], more: false});
  assert.deepEqual((await answer).data, [{X: 'hello'}]);

  // Another actor's abnormal exit is reported; a normal one is not.
  ws.reply({type: 'down', pid: 'c7@n', reason: 'exception(boom)'});
  ws.reply({type: 'down', pid: 'c8@n', reason: 'true'});
  assert.deepEqual(h.events.filter(e => e.type === 'actor_down'), [{type: 'actor_down', pid: 'c7@n', reason: 'exception(boom)'}]);

  // A changed program: the toplevel is halted, then a new one spawned with it.
  let reloaded = h.session.reload('p(3).');
  assert.deepEqual(ws.last, {command: 'toplevel_halt', pid: 'a1@n'});
  ws.reply({type: 'halted', pid: 'a1@n'});
  await tick();
  assert.deepEqual(h.events.at(-1), {type: 'session_replaced'});
  assert.deepEqual(ws.last, {command: 'toplevel_spawn', options: "[session(true),src_text('p(3).')]"});
  ws.reply({type: 'spawned', pid: 'a2@n'});
  assert.equal(await reloaded, true);
  assert.equal(h.session.pid, 'a2@n');

  // The toplevel itself exiting ends the query; the next query spawns a new one with the program.
  answer = h.session.query('halt');
  await tick();
  ws.reply({type: 'down', pid: 'a2@n', reason: 'killed'});
  assert.deepEqual(await answer, {type: 'error', data: 'Toplevel exited: killed'});
  assert.deepEqual(h.logs.at(-1), ['down', 'Toplevel exited: killed', 'actor']);
  answer = h.session.query('p(X)');
  await tick();
  assert.deepEqual(ws.last, {command: 'toplevel_spawn', options: "[session(true),src_text('p(3).')]"});
  ws.reply({type: 'spawned', pid: 'a3@n'});
  await tick();
  ws.reply({type: 'success', pid: 'a3@n', data: [{X: '3'}], more: false});
  assert.deepEqual((await answer).data, [{X: '3'}]);

  // A retirement the node does not confirm: the socket is replaced.
  reloaded = h.session.reload('p(4).');
  const retireTimer = h.timers.at(-1);
  assert.equal(retireTimer.ms, actorSession.RETIRE_TIMEOUT_MS);
  retireTimer.fn();
  await tick();
  assert.ok(ws.closed, 'the old socket is closed');
  assert.deepEqual(h.logs.find(e => e[0] === 'warn' && /Timed out retiring/.test(e[1])),
    ['warn', 'Timed out retiring ACTOR session a3@n; reconnecting the socket.', 'actor']);
  ws = sockets.at(-1);
  ws.open();
  await tick();
  ws.reply({type: 'spawned', pid: 'a4@n'});
  assert.equal(await reloaded, true);

  // The socket closing ends a waiting query; the next query reconnects.
  answer = h.session.query('receive({x -> true})');
  await tick();
  ws.onclose();
  assert.deepEqual(await answer, {type: 'error', data: 'ACTOR socket closed.'});
  assert.deepEqual(h.logs.at(-1), ['session', 'ACTOR socket closed.', 'actor']);
  assert.equal(h.session.pid, null);
  h.session.dispose();

  // Without a toplevel yet, a reload only changes the program the first query loads.
  h = make();
  await h.session.open('');
  const socketCount = sockets.length;
  assert.equal(await h.session.reload('r(1).'), false);
  assert.equal(sockets.length, socketCount, 'nothing is sent');
  answer = h.session.query('r(X)');
  await tick();
  ws = sockets.at(-1);
  ws.open();
  await tick();
  assert.deepEqual(ws.sent[0], {command: 'toplevel_spawn', options: "[session(true),src_text('r(1).')]"});
  // A program the node refuses to load.
  ws.reply({type: 'error', data: 'Syntax error: operator expected'});
  assert.deepEqual(await answer, {type: 'error', data: 'Session load failed: Syntax error: operator expected'});
  // A spawn the node never confirms.
  answer = h.session.query('r(X)');
  await tick();
  h.timers.at(-1).fn();
  assert.deepEqual(await answer, {type: 'error', data: 'Failed to spawn WebSocket toplevel.'});
  assert.deepEqual(await h.session.next(), {type: 'error', data: 'No active WebSocket toplevel.'});
  h.session.input('x.');
  h.session.dispose();
  assert.ok(ws.closed);

  // Actor frames belong to this toplevel only. Keep them out of the logger.
  const observed = [];
  h = make({onActorEvent: event => observed.push(event)});
  answer = h.session.query('true');
  await tick();
  ws = sockets.at(-1);
  ws.open();
  await tick();
  assert.equal(ws.last.session_actor_events, true);
  ws.reply({type: 'spawned', pid: 42});
  await tick();
  const own = {type: 'actor_event', session: '42', text: 'own'};
  ws.reply({...own, session: '43', text: 'foreign'});
  ws.reply(own);
  assert.deepEqual(observed, [own]);
  assert(!h.logs.some(entry => entry[1].includes('"actor_event"')));
  ws.reply({type: 'success', pid: 42, data: []});
  await answer;
  h.session.dispose();
  ws.reply(own);
  assert.deepEqual(observed, [own, null]);

  // A socket that cannot connect.
  h = make({connectError: () => 'WebSocket connection failed. Sign in to the node in the other tab, then choose Reconnect.'});
  answer = h.session.query('true');
  await tick();
  sockets.at(-1).onerror();
  assert.deepEqual(await answer, {type: 'error', data: 'WebSocket connection failed. Sign in to the node in the other tab, then choose Reconnect.'});
  assert.equal(h.session.quote("it's"), "'it''s'");

  console.log('wp-client actor session: spawning, answers, prompts, errors, exits, reloads and socket failures check out');
}

main().catch(error => { console.error(error); process.exit(1); });
