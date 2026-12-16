'use strict';
// The shared ISOBASE session (web/vendor/wp-client/isobase-session.js) against
// a fake node, through the shared request function as Studio uses it: the
// demonstrator's /call requests, offsets for the next answer, the program on
// every request (none on RELATION), replies and failures as the demonstrator
// reports them, and nothing sent for Stop, Abort, input or a changed program.
// Phase 5 of docs/EDITOR_UI_PLAN.md.
//   node tests/wasm/wp_client_isobase_session.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../..');
const runtime = require(path.join(root, 'web/vendor/swi-wasm-node.js'));
const outputFormat = require(path.join(root, 'web/vendor/wp-client/output-format.js')).create(runtime.helpers);
const httpRequest = require(path.join(root, 'web/vendor/wp-client/http-request.js'));
const isobaseSession = require(path.join(root, 'web/vendor/wp-client/isobase-session.js'));
const TrinityHost = require(path.join(root, 'web/vendor/trinity-host.js'));

const host = TrinityHost({}, new URL('http://localhost:3051/studio'));

function fakeNode() {
  const node = {requests: [], replies: [], logs: []};
  node.fetch = (url, init) => {
    node.requests.push({url, init});
    const reply = node.replies.shift();
    if (reply instanceof Error) return Promise.reject(reply);
    const [status, body] = Array.isArray(reply) ? reply : [200, reply];
    return Promise.resolve({status, ok: status >= 200 && status < 300, statusText: 'Status',
      text: () => Promise.resolve(typeof body === 'string' ? body : JSON.stringify(body))});
  };
  node.session = options => isobaseSession.create(Object.assign({
    request: (p, o) => httpRequest.requestJson(p, o, {host, fetch: node.fetch, log: (...a) => node.logs.push(a)}),
    log: (...a) => node.logs.push(a),
    methods: runtime.methods,
    describeError: json => outputFormat.describeJsonError(json, false)
  }, options || {}));
  return node;
}

(async () => {
  // A query, the next answer and the end, with the program on every request.
  let node = fakeNode();
  let session = node.session();
  await session.open('p(1).\np(2).');
  node.replies.push({type: 'success', data: [{X: '1'}], more: true}, {type: 'success', data: [{X: '2'}]});
  assert.deepEqual(await session.query('p(X)'), {type: 'success', data: [{X: '1'}], more: true});
  assert.deepEqual(await session.next(), {type: 'success', data: [{X: '2'}], more: false});
  assert.deepEqual(node.requests.map(r => [r.url, r.init.method, r.init.credentials, r.init.body]), [
    ['http://localhost:3051/call?goal=p%28X%29&format=json&offset=0&limit=1&src_text=p%281%29.%0Ap%282%29.', 'GET', 'same-origin', undefined],
    ['http://localhost:3051/call?goal=p%28X%29&format=json&offset=1&limit=1&src_text=p%281%29.%0Ap%282%29.', 'GET', 'same-origin', undefined]]);
  // Logged as the demonstrator logs it: the request line, then the reply under "http".
  assert.deepEqual(node.logs.slice(0, 2), [
    ['transport', 'GET http://localhost:3051/call?goal=p%28X%29&format=json&offset=0&limit=1&src_text=p%281%29.%0Ap%282%29.', 'http', 'request'],
    ['transport', JSON.stringify({type: 'success', data: [{X: '1'}], more: true}, null, 2), 'http', 'response']]);

  // A new query starts again at offset 0; a changed program goes with the next request and replaces nothing.
  assert.equal(await session.reload('q(a).'), false);
  node.replies.push({type: 'failure'});
  assert.deepEqual(await session.query('q(b)'), {type: 'failure'});
  assert.equal(node.requests.at(-1).url, 'http://localhost:3051/call?goal=q%28b%29&format=json&offset=0&limit=1&src_text=q%28a%29.');
  // No program, no src_text.
  await session.reload('');
  node.replies.push({type: 'failure'});
  await session.query('true');
  assert.equal(node.requests.at(-1).url, 'http://localhost:3051/call?goal=true&format=json&offset=0&limit=1');

  // Errors as the demonstrator shows them.
  node.replies.push({type: 'error', data: 'Unknown procedure: nope/0', details: 'error(existence_error(procedure,nope/0),_)'});
  assert.deepEqual(await session.query('nope'), {type: 'error', data: 'Unknown procedure: nope/0'});
  node.replies.push({type: 'surprise'});
  assert.deepEqual(await session.query('x'), {type: 'error', data: 'Unexpected response from node.'});
  node.replies.push([429, {type: 'error', data: 'Too many requests'}]);
  assert.deepEqual(await session.query('x'), {type: 'error', data: 'Transport failure: Too many requests'});
  node.replies.push(new Error('Failed to fetch'));
  assert.deepEqual(await session.query('x'), {type: 'error', data: 'Transport failure: Failed to fetch'});

  // Stop, Abort and input send nothing; the next answer needs a query.
  const sent = node.requests.length;
  assert.deepEqual(await session.stop(), {type: 'stop'});
  assert.deepEqual(await session.next(), {type: 'error', data: 'No active query.'});
  await session.abort();
  session.input('x');
  session.dispose();
  assert.equal(node.requests.length, sent);
  assert.equal(session.quote("it's"), "'it''s'");

  const slow = fakeNode();
  slow.fetch = (_, init) => new Promise((resolve, reject) => {
    init.signal.addEventListener('abort', () => reject(init.signal.reason));
  });
  const pending = slow.session();
  const response = pending.query('slow');
  await pending.abort();
  assert.deepEqual(await response, {type: 'abort'});

  // A RELATION node gets no program.
  node = fakeNode();
  session = node.session({loadsProgram: false});
  await session.open('p(1).');
  node.replies.push({type: 'success', data: [], more: false});
  await session.query('p(X)');
  assert.equal(node.requests[0].url, 'http://localhost:3051/call?goal=p%28X%29&format=json&offset=0&limit=1');

  // The demonstrator builds the same request.
  const html = fs.readFileSync(path.join(root, 'web/demonstrator.html'), 'utf8');
  const demo = html.slice(html.indexOf('fetchStatelessSlice: function(term) {'), html.indexOf('ensureIsotopeSession: function('));
  for (const line of ['goal: this.activeGoal,', 'format: "json",', 'offset: String(this.activeOffset),', 'limit: String(this.solutionLimit)',
    'params.src_text = this.activeLoadText;', 'this.requestJson("/call", {', 'method: "GET",',
    'self.log("transport", JSON.stringify(json, null, 2), "http", "response");', '"Unexpected response from node."',
    'var transportErrorText = "Transport failure: " + error.message;']) {
    assert.ok(demo.includes(line), line);
  }
  assert.ok(html.includes('solutionLimit: 1,'));

  console.log('wp-client ISOBASE session: requests, offsets, programs, replies, failures and RELATION nodes check out');
})().catch(error => { console.error(error); process.exit(1); });
