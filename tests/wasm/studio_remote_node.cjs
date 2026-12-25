'use strict';
// Trinity Studio on a remote node: choosing the node (web/vendor/studio/js/node.js),
// reading its announcement with the demonstrator's log lines, the labels the
// page shows, and the terminal running the toplevel loop on an ACTOR session
// over a fake WebSocket, an ISOTOPE or ISOBASE session over a fake fetch, or
// explaining that a node's profile cannot be run. Phase 5 of
// docs/EDITOR_UI_PLAN.md.
//   node tests/wasm/studio_remote_node.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '../..');
const runtime = require(path.join(root, 'web/vendor/swi-wasm-node.js'));
const examples = require(path.join(root, 'web/vendor/wp-client/examples.js'));
const studioNode = require(path.join(root, 'web/vendor/studio/js/node.js'));
const client = {
  queryText: require(path.join(root, 'web/vendor/wp-client/query-text.js')),
  pidFormat: require(path.join(root, 'web/vendor/wp-client/pid-format.js')),
  logFormat: require(path.join(root, 'web/vendor/wp-client/log-format.js')),
  outputFormat: require(path.join(root, 'web/vendor/wp-client/output-format.js')).create(runtime.helpers),
  nodeInfo: require(path.join(root, 'web/vendor/wp-client/node-info.js')).create(runtime.helpers, examples),
  actorSession: require(path.join(root, 'web/vendor/wp-client/actor-session.js')),
  isotopeSession: require(path.join(root, 'web/vendor/wp-client/isotope-session.js')),
  isobaseSession: require(path.join(root, 'web/vendor/wp-client/isobase-session.js')),
  httpRequest: require(path.join(root, 'web/vendor/wp-client/http-request.js'))
};
const TrinityHost = require(path.join(root, 'web/vendor/trinity-host.js'));
const tick = () => new Promise(resolve => setImmediate(resolve));
const plain = value => JSON.parse(JSON.stringify(value));

function hostFor(config, href = 'https://studio.test/studio') {
  return TrinityHost(config, new URL(href));
}
function fetchFail() { return () => { throw new Error('no request expected'); }; }
function fakeFetch(replies) {
  const calls = [];
  const f = (url, options) => {
    calls.push([url, options]);
    const reply = replies[new URL(url).pathname];
    if (reply instanceof Error) return Promise.reject(reply);
    const [status, body] = reply || [404, {}];
    return Promise.resolve({ok: status === 200, status, statusText: status === 401 ? 'Unauthorized' : 'Status', json: () => Promise.resolve(body)});
  };
  f.calls = calls;
  return f;
}

async function main() {
  // Which node: as the demonstrator, ?node=swi-wasm picks the browser node; so
  // does a static build without a node; otherwise the page's own node.
  const served = hostFor({}, 'http://localhost:3053/studio');
  const statik = hostFor({mode: 'static'});
  const configured = hostFor({mode: 'static', nodeUrl: 'https://n3.elfenbenstornet.se', credentials: 'include', loginPath: '/oauth2/sign_in'});
  assert.equal(studioNode.choose(served, ''), 'remote');
  assert.equal(studioNode.choose(served, '?node=swi-wasm'), 'browser');
  assert.equal(studioNode.choose(served, '?node=swi-wasm-2'), 'browser');
  assert.equal(studioNode.choose(statik, ''), 'browser');
  assert.equal(studioNode.choose(configured, ''), 'remote');
  assert.equal(studioNode.choose(configured, '?node=swi-wasm'), 'browser');

  // The announcement, with the demonstrator's defaults and log lines.
  let fetch = fakeFetch({
    '/node_info': [200, {self_url: 'https://n3.elfenbenstornet.se', profile: 'actor', studio_languages: ['portable','swi'], session_actor_events: true, statechart_inspection: true, auth: 'open', sandbox: 'blacklist',
      principal_id: 'anon:visitor:abc', principal_execution: true}],
    '/version': [200, {swipl: '11.0.0'}]});
  let result = await studioNode.announce({host: served, nodeInfo: client.nodeInfo, fetch});
  assert.deepEqual(fetch.calls.map(c => [c[0], c[1].credentials, c[1].headers.Accept]),
    [['http://localhost:3053/node_info', 'same-origin', 'application/json'], ['http://localhost:3053/version', 'same-origin', 'application/json']]);
  assert.deepEqual(plain(result.state), {kind: 'remote', available: true, sessionActorEvents: true, swiLanguage: true, statechartInspection: true, selfUrl: 'https://n3.elfenbenstornet.se', profile: 'actor',
    auth: 'open', sandbox: 'blacklist', principalId: 'anon:visitor:abc', principalExecution: true,
    versions: {swipl: '11.0.0', trealla: '', gprolog: ''}});
  assert.deepEqual(result.logs, [['ui', 'Principal: anonymous.', 'transport']]);
  let described = studioNode.describe(result.state, served, client.nodeInfo);
  assert.deepEqual(plain(described), {browser: false, sessionActorEvents: true, swiLanguage: true, statechartInspection: true, label: 'N3', address: 'https://n3.elfenbenstornet.se', profile: 'actor', transport: 'actor',
    profileLabel: 'ACTOR', nodeProfileLabel: 'ACTOR', runtimeName: 'SWI-Prolog', runtimeUrl: 'https://www.swi-prolog.org/',
    runtimeVersion: '11.0.0', supported: true});

  // A private node, a principal without execution access and a workbench node.
  fetch = fakeFetch({
    '/node_info': [200, {profile: 'workbench', auth: 'private', principal_id: 'alice', principal_execution: false}],
    '/version': [200, {trealla: '2.9'}]});
  result = await studioNode.announce({host: configured, nodeInfo: client.nodeInfo, fetch});
  assert.deepEqual(fetch.calls[0][1].credentials, 'include');
  assert.deepEqual(result.logs.map(e => e.slice(0, 2)), [
    ['ui', 'Node announces WORKBENCH.'],
    ['ui', 'Node auth: PRIVATE.'],
    ['warn', 'Sign in to the node in the other tab, then choose Reconnect.'],
    ['ui', 'Principal: alice (no execution access).'],
    ['warn', 'Current principal is not authorized for node execution.']]);
  described = studioNode.describe(result.state, configured, client.nodeInfo);
  assert.equal(described.swiLanguage, false, 'older nodes cannot select SWI');
  assert.equal(described.statechartInspection, false, 'older nodes do not opt in');
  assert.deepEqual([described.label, described.transport, described.profileLabel, described.runtimeName, described.supported],
    ['N3', 'actor', 'ACTOR', 'Trealla Prolog', true], 'a workbench node runs ACTOR, and the node falls back to the configured address');

  // A static page whose node refuses it: marked private, as the demonstrator does, with its warning.
  fetch = fakeFetch({'/node_info': [401, {}], '/version': new Error('offline')});
  result = await studioNode.announce({host: configured, nodeInfo: client.nodeInfo, fetch});
  assert.equal(result.state.available, false);
  assert.equal(result.state.auth, 'private');
  assert.equal(result.state.principalExecution, false);
  assert.deepEqual(result.logs, [['warn', 'Node connection unavailable: 401 Unauthorized. Sign in if required, then Reconnect.', 'transport']]);
  assert.equal(fetch.calls.length, 2, 'authentication failures do not retry');

  // Recover the advertised capabilities before creating the first session.
  for (const failure of [[502, {}], [503, {}], [200, {}], new Error('reset')]) {
    const replies = {'/node_info': failure, '/version': [503, {}]};
    const get = fakeFetch(replies);
    const recovered = await studioNode.announce({host: served, nodeInfo: client.nodeInfo, fetch(url, init) {
      const response = get(url, init);
      if (new URL(url).pathname === '/node_info') {
        replies['/node_info'] = [200, {profile: 'actor', session_actor_events: true, statechart_inspection: true}];
      }
      return response;
    }});
    assert.equal(get.calls.filter(([url]) => url.endsWith('/node_info')).length, 2);
    assert.equal(recovered.state.available, true);
    assert.equal(recovered.state.sessionActorEvents, true);
    assert.equal(recovered.state.statechartInspection, true);
  }
  for (const status of [403, 404, 502]) {
    fetch = fakeFetch({'/node_info': [status, {}]});
    result = await studioNode.announce({host: served, nodeInfo: client.nodeInfo, fetch});
    assert.equal(fetch.calls.length, status === 502 ? 3 : 2);
    assert.match(result.logs[0][1], /Reconnect/);
    assert.equal(result.state.principalExecution, false);
    const description = studioNode.describe(result.state, served, client.nodeInfo);
    assert.equal(studioNode.forTerminal(description, result.state, null, client.nodeInfo).announcementFailed, true);
  }

  // Every profile maps onto a transport Studio runs.
  for (const [profile, label, nodeLabel, supported] of [['isotope', 'ISOTOPE', 'ISOTOPE', true], ['session', 'ISOTOPE', 'ISOTOPE', true],
    ['isobase', 'ISOBASE', 'ISOBASE', true], ['relation', 'ISOBASE', 'RELATION', true]]) {
    const state = Object.assign({}, result.state, {profile: client.nodeInfo.normalizeAnnouncedNodeProfile(profile)});
    described = studioNode.describe(state, served, client.nodeInfo);
    assert.deepEqual([described.profileLabel, described.nodeProfileLabel, described.supported], [label, nodeLabel, supported]);
  }
  assert.deepEqual(plain(studioNode.describe({kind: 'browser'}, served, client.nodeInfo)).label, 'SWI-WASM');

  // The terminal component on a remote ACTOR node, over a fake WebSocket.
  const sockets = [];
  class FakeSocket {
    constructor(url) { this.url = url; this.readyState = 0; this.sent = []; sockets.push(this); setImmediate(() => { this.readyState = 1; this.onopen(); }); }
    send(text) { this.sent.push(JSON.parse(text)); }
    close() { this.readyState = 3; }
    reply(event) { this.onmessage({data: JSON.stringify(event)}); }
  }
  const echoed = [];
  let interpreter, termOptions;
  const term = {echo: (t, o) => echoed.push([t, o]), set_prompt() {}, pause() {}, resume() {}, focus() {}, update() {},
    clear() {}, destroy() {}, resize() {}};
  const jq = () => ({terminal: (fn, options) => { interpreter = fn; termOptions = options; return term; }});
  jq.terminal = {escape_brackets: t => t.replace(/\[/g, '&#91;').replace(/\]/g, '&#93;')};
  const context = {console, URL, Promise, setTimeout, clearTimeout, setImmediate, location: new URL('http://localhost:3053/studio'),
    jQuery: jq, Vue: {markRaw: x => x}, confirm: () => true, WebSocket: FakeSocket, TrinityHost: served,
    SwiWasmNode: {methods: runtime.methods, create: () => { throw new Error('no browser node here'); }},
    WPClient: client, webPrologNodeSelfUrl: 'https://n3.elfenbenstornet.se'};
  context.window = context;
  vm.createContext(context);
  for (const file of ['toplevel.js', 'components/terminal.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, 'web/vendor/studio/js', file), 'utf8'), context);
  }
  const component = context.WPStudio.components.WpTerminal;
  const emitted = [];
  const pane = Object.assign(component.data(), {$refs: {host: {}}, visible: true, node: null,
    program: () => ({label: 'facts.pl', kind: 'prolog', text: 'p(1).'}), $emit: (...a) => emitted.push(a)});
  for (const [name, method] of Object.entries(component.methods)) pane[name] = method.bind(pane);
  for (const [name, fn] of Object.entries(component.computed)) Object.defineProperty(pane, name, {get: fn.bind(pane)});
  component.mounted.call(pane);
  assert.equal(termOptions.greetings, false);
  assert.equal(pane.state, 'waiting');
  assert.equal(pane.stateLabel, 'Waiting for the node…');
  assert.equal(pane.canRestart, false);
  assert.deepEqual(echoed, [], 'nothing is shown until the node is known');

  // Exhausted retries leave the terminal disconnected until a new announcement.
  pane.node = studioNode.forTerminal(studioNode.describe(result.state, served, client.nodeInfo),
    result.state, null, client.nodeInfo);
  component.watch.node.call(pane, pane.node);
  await tick();
  assert.equal(pane.state, 'disconnected');
  assert.match(echoed.at(-1)[0], /Reconnect/);
  assert.equal(pane.toplevel, null);
  assert.equal(sockets.length, 0);
  component.watch.node.call(pane, null, pane.node);
  echoed.length = 0;

  // The node becomes known: the demonstrator's greeting, then queries over /ws.
  pane.node = Object.assign({auth: 'open'}, studioNode.describe({kind: 'remote', selfUrl: 'https://n3.elfenbenstornet.se', profile: 'actor',
    versions: {swipl: '11.0.0', trealla: '', gprolog: ''}}, served, client.nodeInfo));
  component.watch.node.call(pane, pane.node);
  await tick();
  assert.equal(echoed[0][0], 'Welcome to [[b;;]Web Prolog], running\nthe [[b;;]ACTOR] profile on node [[b;;]N3,]\n' +
    'powered by [[!u;;;;https://www.swi-prolog.org/]SWI-Prolog].\n');
  assert.equal(pane.state, 'query');
  assert.equal(sockets.length, 0, 'the toplevel is spawned for the first query');
  assert.match(pane.restartTitle, /New session: .*forgetting this session's bindings/);
  interpreter('spawn(worker, P), p(X).');
  await tick(); await tick();
  const ws = sockets[0];
  assert.equal(ws.url, 'ws://localhost:3053/ws');
  assert.deepEqual(ws.sent[0], {command: 'toplevel_spawn', options: "[session(true),src_text('p(1).')]"});
  ws.reply({type: 'spawned', pid: '7@https://n3.elfenbenstornet.se'});
  await tick();
  assert.equal(ws.sent[1].goal, 'spawn(worker, P), p(X)');
  ws.reply({type: 'success', pid: '7@https://n3.elfenbenstornet.se', data: [{P: '9@https://n3.elfenbenstornet.se', X: '1'}], more: false});
  await tick();
  assert.equal(echoed.at(-1)[0], 'P = 9,\nX = 1.', "pids on the page's own node are shown without it");
  // Program output is a character stream (N3 sends stdout as written); the
  // open line is ended before the answer, as in the demonstrator.
  echoed.length = 0;
  interpreter('write(a), nl, nl, writeln(b), write(c).');
  await tick();
  for (const stdout of ['a', '\n', '\n', 'b\n', 'c']) ws.reply({type: 'output', pid: '7@https://n3.elfenbenstornet.se', data: stdout.trim(), stdout});
  ws.reply({type: 'output', pid: '7@https://n3.elfenbenstornet.se', data: '% 0.002 seconds elapsed', stdout: '% 0.002 seconds elapsed\n', kind: 'timing'});
  ws.reply({type: 'success', pid: '7@https://n3.elfenbenstornet.se', data: [], more: false});
  await tick();
  // Output is written in batches, as in the demonstrator: the pieces that
  // arrived together are one write, then the open line is ended.
  assert.deepEqual(plain(echoed.slice(1).map(([text, o]) => [text, (o || {}).newline === false ? 'stream' : 'line'])), [
    ['a\n\nb\nc', 'stream'], ['', 'line'], ['% 0.002 seconds elapsed', 'line'], ['true.', 'line']]);

  // Another actor going down is shown and logged, as the demonstrator does.
  ws.reply({type: 'down', pid: '9@https://n3.elfenbenstornet.se', reason: 'exception(error(type_error(integer,a),_))'});
  assert.equal(echoed.at(-1)[0], 'Actor 9@https://n3.elfenbenstornet.se exited: Type error: integer expected, found a (an atom)');
  // Abort waits for the node; it does not restart anything.
  interpreter('repeat, fail.');
  await tick();
  pane.abort();
  assert.deepEqual(ws.sent.at(-1), {command: 'toplevel_abort', pid: '7@https://n3.elfenbenstornet.se'});
  ws.reply({type: 'abort', pid: '7@https://n3.elfenbenstornet.se'});
  await tick();
  assert.equal(echoed.at(-1)[0], 'Computation aborted.');
  assert.equal(sockets.length, 1);
  // A statechart trace and the wire traffic reach the logger.
  ws.reply({type: 'statechart_trace', pid: '12@https://n3.elfenbenstornet.se', data: 'configuration([idle])'});
  const logged = emitted.filter(e => e[0] === 'log').map(e => e.slice(1));
  assert.ok(logged.some(e => e[0] === 'trace' && e[1] === '12: In: [idle]' && e[2] === 'statechart'));
  assert.ok(logged.some(e => e[0] === 'transport' && e[2] === 'ws' && e[3] === 'request' && /"command": "toplevel_call"/.test(e[1])));
  assert.ok(logged.some(e => e[0] === 'session' && e[1] === 'ACTOR socket connected.'));
  interpreter('read(X).');
  await tick();
  ws.close(); ws.onclose();
  await tick();
  assert.equal(pane.state, 'disconnected');
  assert.match(echoed.at(-1)[0], /Connection lost.*Reconnect.*outcome is unknown/);
  assert.deepEqual(plain(pane.toplevel.bindings), {});
  component.beforeUnmount.call(pane);
  assert.equal(ws.readyState, 3, 'the socket is closed with the terminal');

  // A node whose transport Studio does not know: described, not run.
  echoed.length = 0;
  const other = Object.assign(component.data(), {$refs: {host: {}}, visible: true, program: () => null, $emit: () => {},
    node: Object.assign({auth: 'open'}, studioNode.describe({kind: 'remote', selfUrl: 'https://n1.elfenbenstornet.se', profile: 'stateless',
      versions: {swipl: '11.0.0', trealla: '', gprolog: ''}}, served, client.nodeInfo), {transport: 'carrier-pigeon', supported: false})});
  for (const [name, method] of Object.entries(component.methods)) other[name] = method.bind(other);
  component.mounted.call(other);
  assert.match(echoed[0][0], /the \[\[b;;\]ISOBASE\] profile on node \[\[b;;\]N1,\]/);
  assert.equal(echoed[1][0], '% This node announces ISOBASE. Trinity Studio cannot run queries on it yet; the demonstrator runs this node.');
  assert.equal(other.state, 'unsupported');
  assert.equal(other.toplevel, undefined);
  other.next(); other.stop(); other.abort(); other.restart();

  // The terminal on an ISOTOPE node: queries over HTTP through the shared request function.
  echoed.length = 0;
  const posted = [];
  const isotopeReplies = [];
  context.fetch = async (url, init) => {
    posted.push([url, init]);
    const reply = isotopeReplies.shift() || {type: 'failure'};
    return {status: 200, ok: true, statusText: 'OK', text: async () => JSON.stringify(reply)};
  };
  const n2 = Object.assign(component.data(), {$refs: {host: {}}, visible: true, $emit: (...a) => emitted.push(a),
    program: () => ({label: 'facts.pl', kind: 'prolog', text: 'p(1).'}),
    node: Object.assign({auth: 'open'}, studioNode.describe({kind: 'remote', selfUrl: 'https://n2.elfenbenstornet.se', profile: 'isotope',
      versions: {swipl: '11.0.0', trealla: '', gprolog: ''}}, served, client.nodeInfo))});
  for (const [name, method] of Object.entries(component.methods)) n2[name] = method.bind(n2);
  component.mounted.call(n2);
  await tick();
  assert.match(echoed[0][0], /the \[\[b;;\]ISOTOPE\] profile on node \[\[b;;\]N2,\]/);
  assert.equal(n2.state, 'query');
  isotopeReplies.push({type: 'spawned', pid: '21'}, {type: 'output', data: 'hi', stdout: 'hi\n'}, {type: 'success', data: [{X: '1'}], more: false});
  emitted.length = 0;
  interpreter('writeln(hi), p(X).');
  for (let i = 0; i < 12; i++) await tick();
  assert.deepEqual(posted.map(([url, init]) => [new URL(url).pathname, init.body]), [
    ['/toplevel_spawn', '{"options":"[session(true),src_text(\'p(1).\')]"}'],
    ['/toplevel_call', 'pid=21&goal=writeln%28hi%29%2C+p%28X%29&limit=1&format=json'],
    ['/toplevel_poll', 'pid=21&format=json']]);
  assert.deepEqual(plain(echoed.slice(2).map(([text]) => text)), ['hi\n', 'X = 1.']);
  assert.ok(emitted.some(e => e[0] === 'log' && e[1] === 'transport' && e[2] === 'POST http://localhost:3053/toplevel_call body=pid=21&goal=writeln%28hi%29%2C+p%28X%29&limit=1&format=json'),
    "requests are logged as the demonstrator's requestJson logs them");
  component.beforeUnmount.call(n2);
  assert.equal(new URL(posted.at(-1)[0]).pathname, '/toplevel_halt', 'the session is halted with the terminal');

  // The terminal on an ISOBASE node: one GET /call per answer, with the
  // program each time; no Abort or Restart, as in the demonstrator.
  for (const [profile, sendsProgram] of [['stateless', true], ['relation', false]]) {
    echoed.length = 0;
    posted.length = 0;
    isotopeReplies.push({type: 'success', data: [{X: '1'}], more: true}, {type: 'success', data: [{X: '2'}], more: false});
    const n1 = Object.assign(component.data(), {$refs: {host: {}}, visible: true, $emit: (...a) => emitted.push(a),
      program: () => ({label: 'facts.pl', kind: 'prolog', text: '% facts\np(1).\np(2).'}),
      node: Object.assign({auth: 'open'}, studioNode.describe({kind: 'remote', selfUrl: 'https://n1.elfenbenstornet.se', profile,
        versions: {swipl: '11.0.0', trealla: '', gprolog: ''}}, served, client.nodeInfo))});
    for (const [name, method] of Object.entries(component.methods)) n1[name] = method.bind(n1);
    for (const [name, fn] of Object.entries(component.computed)) Object.defineProperty(n1, name, {get: fn.bind(n1)});
    component.mounted.call(n1);
    await tick();
    assert.equal(n1.state, 'query');
    assert.deepEqual([n1.canAbort, n1.canRestart], [false, false]);
    assert.equal(n1.restartTitle, 'An ISOBASE node keeps no session to restart');
    interpreter('p(X).');
    for (let i = 0; i < 6; i++) await tick();
    assert.equal(n1.state, 'more');
    assert.equal(n1.canAbort, false);
    interpreter(';');
    for (let i = 0; i < 6; i++) await tick();
    const program = sendsProgram ? '&src_text=p%281%29.%0Ap%282%29.' : '';
    assert.deepEqual(posted.map(([url, init]) => [url, init.method, init.body]), [
      ['http://localhost:3053/call?goal=p%28X%29&format=json&offset=0&limit=1' + program, 'GET', undefined],
      ['http://localhost:3053/call?goal=p%28X%29&format=json&offset=1&limit=1' + program, 'GET', undefined]]);
    assert.deepEqual(plain(echoed.slice(1).map(([text]) => text)), ['?- p(X).', 'X = 1 ;', 'X = 2.']);
    assert.ok(!echoed.some(([text]) => /Spawned new session/.test(text)), 'no session to spawn');
    n1.abort(); n1.restart();
    assert.equal(posted.length, 2, 'Abort and Restart send nothing');
    component.beforeUnmount.call(n1);
  }

  // The node menu's links, as the demonstrator's header: N1 to N4 as their
  // /studio pages, the Discovery Hub, the shared database; sign-in only on a static page.
  let menu = studioNode.links({kind: 'remote', selfUrl: 'https://n3.elfenbenstornet.se'}, served, client.nodeInfo, 'http://localhost:3053');
  assert.deepEqual(plain(menu), {
    browser: {label: 'SWI-WASM', href: '?node=swi-wasm', active: false},
    discoveryHub: 'https://n0.elfenbenstornet.se/discovery-hub', local: false,
    nodes: ['N1', 'N2', 'N3', 'N4'].map(label => ({label, href: 'https://' + label.toLowerCase() + '.elfenbenstornet.se/studio', active: label === 'N3'})),
    sharedDb: 'https://n3.elfenbenstornet.se', signIn: '', signOut: '', admin: 'http://localhost:3053/admin', secureAdmin: ''});
  menu = studioNode.links({kind: 'remote', selfUrl: ''}, served, client.nodeInfo, 'http://localhost:3053');
  assert.deepEqual(menu.nodes.map(n => n.href), ['http://localhost:3051/studio', 'http://localhost:3052/studio',
    'http://localhost:3053/studio', 'http://localhost:3055/studio'], 'the local deployment without self_url');
  assert.equal(menu.sharedDb, 'http://localhost:3053');
  menu = studioNode.links({kind: 'browser'}, served, client.nodeInfo, 'http://localhost:3053');
  assert.deepEqual([menu.browser.active, menu.nodes.some(n => n.active), menu.sharedDb, menu.admin],
    [true, false, 'http://localhost:3053/wasm/shared_db.pl', '']);
  const signed = hostFor({mode: 'static', nodeUrl: 'https://n2.elfenbenstornet.se', credentials: 'include',
    loginPath: '/oauth2/sign_in', logoutPath: '/oauth2/sign_out', discoveryHubUrl: 'https://hub.example.org/'}, 'https://pages.example.org/studio');
  menu = studioNode.links({kind: 'remote', selfUrl: 'https://n2.elfenbenstornet.se'}, signed, client.nodeInfo, 'https://pages.example.org');
  assert.deepEqual([menu.signIn, menu.signOut, menu.discoveryHub, menu.nodes.find(n => n.active).label],
    ['https://n2.elfenbenstornet.se/oauth2/sign_in', 'https://n2.elfenbenstornet.se/oauth2/sign_out', 'https://hub.example.org', 'N2']);
  assert.equal(studioNode.links({kind: 'browser'}, signed, client.nodeInfo, 'https://pages.example.org').signIn, '', 'not for the browser node');

  const adminDestination = 'https://admin.example/nodes/n3/admin';
  const adminHost = hostFor({nodeUrl: 'https://n3.elfenbenstornet.se', adminUrl: adminDestination});
  assert.equal(studioNode.links({kind: 'remote'}, adminHost, client.nodeInfo, 'https://studio.test').secureAdmin,
    adminDestination, 'explicit server Admin entry');
  assert.equal(studioNode.links({kind: 'browser'}, adminHost, client.nodeInfo, 'https://studio.test').secureAdmin,
    '', 'browser nodes have no secure Admin entry');
  const localAdminHost = hostFor({localWebHub: 'http://localhost:3060', adminUrl: adminDestination},
    'http://localhost:3061/studio');
  assert.equal(studioNode.links({kind: 'remote'}, localAdminHost, client.nodeInfo, 'http://localhost:3061').secureAdmin,
    '', 'local webs retain their own Admin flow');

  // On the home node of a local Prolog Web (docs/LOCAL_WEB_PLAN.md): the browser
  // node by default, and the nodes the local hub lists in place of N1 to N4.
  const home = hostFor({localWebHub: 'http://localhost:3060/'}, 'http://localhost:3060/studio');
  assert.deepEqual([home.localWebHub, home.defaultNode, studioNode.choose(home, '')], ['http://localhost:3060', 'swi-wasm', 'browser']);
  const hubRows = [{Id: 'n0', Status: 'up', Profile: 'relation', Url: "'http://localhost:3060'"},
    {Id: "'localhost:3061'", Status: 'up', Profile: 'actor', Url: "'http://localhost:3061'"}];
  let asked = '';
  const listed = await studioNode.localNodes(home, url => {
    asked = url;
    return Promise.resolve({ok: true, json: () => Promise.resolve({type: 'success', data: hubRows})});
  });
  assert.deepEqual(plain(listed), [{id: 'localhost:3061', url: 'http://localhost:3061', status: 'up', profile: 'actor'}], 'the hub itself is left out');
  assert.equal(new URL(asked).origin + new URL(asked).pathname, 'http://localhost:3060/call');
  assert.equal(new URL(asked).searchParams.get('goal'), '(node_directory_row(Id,Status,Profile,_,_,_,Url,_,_,_))');
  const homeMenu = studioNode.links({kind: 'browser'}, home, client.nodeInfo, 'http://localhost:3060', listed);
  assert.deepEqual(plain([homeMenu.local, homeMenu.discoveryHub, homeMenu.nodes]),
    [true, 'http://localhost:3060/discovery-hub', [{label: 'localhost:3061', href: 'http://localhost:3061/studio', active: false,
      status: 'up', profile: 'actor', port: '3061'}]]);
  assert.deepEqual(plain(studioNode.links({kind: 'browser'}, home, client.nodeInfo, 'http://localhost:3060').nodes), [], 'none before the hub answers');
  assert.deepEqual(plain(studioNode.sharedDbSources(home, client.nodeInfo, 'http://localhost:3060', listed)).map(s => [s.url, s.credentials]),
    [['http://localhost:3060/', 'same-origin'], ['http://localhost:3061/', 'omit']]);
  assert.deepEqual(plain(await studioNode.localNodes(home, () => Promise.reject(new Error('down')))), [], 'a hub that does not answer');
  assert.deepEqual(plain(await studioNode.localNodes(home, () => Promise.resolve({ok: false}))), []);
  assert.deepEqual(plain(await studioNode.localNodes(served, fetchFail())), [], 'not on a local hub');

  // Open from node in the browser node's shared database pane: the page's
  // own node first, with its credentials, then the others, without.
  assert.deepEqual(plain(studioNode.sharedDbSources(served, client.nodeInfo, 'http://localhost:3053')), [
    {label: 'N3', url: 'http://localhost:3053/', credentials: 'same-origin'},
    {label: 'N1', url: 'http://localhost:3051/', credentials: 'omit'},
    {label: 'N2', url: 'http://localhost:3052/', credentials: 'omit'},
    {label: 'N4', url: 'http://localhost:3055/', credentials: 'omit'}]);
  assert.deepEqual(plain(studioNode.sharedDbSources(signed, client.nodeInfo, 'https://pages.example.org')).map(s => [s.label, s.url, s.credentials]), [
    ['N2', 'https://n2.elfenbenstornet.se/', 'include'],
    ['N1', 'https://n1.elfenbenstornet.se/', 'omit'], ['N3', 'https://n3.elfenbenstornet.se/', 'omit'],
    ['N4', 'https://n4.elfenbenstornet.se/', 'omit']]);
  assert.deepEqual(plain(studioNode.sharedDbSources(hostFor({mode: 'static'}, 'https://pages.example.org/studio'), client.nodeInfo,
    'https://pages.example.org')).map(s => s.url), ['N1', 'N2', 'N3', 'N4'].map(l => 'https://' + l.toLowerCase() + '.elfenbenstornet.se/'),
    'a static page without a node offers N1 to N4');

  // The node menu's notes, and the node as the terminal runs it.
  const wbState = {kind: 'remote', selfUrl: 'https://n4.elfenbenstornet.se', profile: 'workbench', auth: 'dev',
    principalId: 'alice', principalExecution: false, versions: {swipl: '11.0.0', trealla: '', gprolog: ''}};
  assert.deepEqual(studioNode.notes(wbState, client.nodeInfo), ['Node: WORKBENCH', 'Principal: alice (no execution access)', 'Auth: DEV']);
  assert.deepEqual(studioNode.notes({kind: 'browser'}, client.nodeInfo), ['Runtime: ACTOR']);
  assert.deepEqual(studioNode.notes(null, client.nodeInfo), []);
  const wbDescription = studioNode.describe(wbState, served, client.nodeInfo);
  assert.deepEqual([wbDescription.profile, wbDescription.transport, wbDescription.profileLabel], ['workbench', 'actor', 'ACTOR']);
  let forTerminal = studioNode.forTerminal(wbDescription, wbState, 'isotope', client.nodeInfo);
  assert.deepEqual([forTerminal.auth, forTerminal.transport, forTerminal.profileLabel], ['dev', 'isotope', 'ISOTOPE']);
  forTerminal = studioNode.forTerminal(studioNode.describe(Object.assign({}, wbState, {profile: 'isotope'}), served, client.nodeInfo),
    wbState, 'actor', client.nodeInfo);
  assert.deepEqual([forTerminal.transport, forTerminal.profileLabel], ['isotope', 'ISOTOPE'], 'only a WORKBENCH node chooses');
  assert.equal(studioNode.forTerminal(null, null, null, client.nodeInfo), null);
  assert.equal(studioNode.forTerminal(studioNode.describe({kind: 'browser'}, served, client.nodeInfo), {kind: 'browser'}, null,
    client.nodeInfo).auth, 'open');

  // The admin probe: a GET of /admin/config, 200 for an admin.
  for (const [reply, admin] of [[[200, {}], true], [[403, {}], false], [new Error('down'), false]]) {
    fetch = fakeFetch({'/admin/config': reply});
    assert.equal(await studioNode.probeAdmin(served, fetch), admin);
  }
  assert.deepEqual([fetch.calls[0][0], fetch.calls[0][1].credentials], ['http://localhost:3053/admin/config', 'same-origin']);
  assert.equal(await studioNode.probeAdmin(statik, fetchFail()), false, 'no node, no probe');

  // A WORKBENCH node: the Profile menu chooses the transport, as the demonstrator's.
  echoed.length = 0;
  posted.length = 0;
  const workbenchNode = Object.assign({auth: 'open'}, studioNode.describe({kind: 'remote', selfUrl: 'https://n4.elfenbenstornet.se',
    profile: 'workbench', versions: {swipl: '11.0.0', trealla: '', gprolog: ''}}, served, client.nodeInfo));
  const wbEmitted = [];
  const wb = Object.assign(component.data(), {$refs: {host: {}}, visible: true, $emit: (...a) => wbEmitted.push(a),
    program: () => ({label: 'facts.pl', kind: 'prolog', text: 'p(1).'}), node: workbenchNode});
  for (const [name, method] of Object.entries(component.methods)) wb[name] = method.bind(wb);
  for (const [name, fn] of Object.entries(component.computed)) Object.defineProperty(wb, name, {get: fn.bind(wb)});
  component.mounted.call(wb);
  await tick();
  assert.equal(wb.state, 'query');
  assert.deepEqual(plain(wb.profileChoices), [{mode: 'actor', label: 'ACTOR', allowed: true},
    {mode: 'isotope', label: 'ISOTOPE', allowed: true}, {mode: 'stateless', label: 'ISOBASE', allowed: true}]);
  wb.chooseProfile(wb.profileChoices[0]);
  assert.equal(wbEmitted.filter(e => e[0] === 'choose-transport').length, 0, 'the current transport is no change');
  wb.chooseProfile(wb.profileChoices[2]);
  assert.deepEqual(wbEmitted.find(e => e[0] === 'choose-transport'), ['choose-transport', 'stateless']);
  // The page passes the chosen transport down; the session ends and the next one uses it.
  const before = wb.node;
  wb.node = Object.assign({}, workbenchNode, {transport: 'stateless', profileLabel: 'ISOBASE'});
  component.watch.node.call(wb, wb.node, before);
  await tick();
  assert.ok(wbEmitted.some(e => e[0] === 'log' && e[1] === 'ui' && e[2] === 'Profile set to ISOBASE.'));
  assert.equal(echoed.at(-1)[0], '% Profile: ISOBASE');
  assert.deepEqual([wb.state, wb.canAbort, wb.canRestart], ['query', false, false]);
  isotopeReplies.push({type: 'success', data: [{X: '1'}], more: false});
  interpreter('p(X).');
  for (let i = 0; i < 6; i++) await tick();
  assert.equal(new URL(posted.at(-1)[0]).pathname, '/call', 'the query went over /call');
  assert.equal(studioNode.describe({kind: 'remote', profile: 'actor', versions: {}}, served, client.nodeInfo).profile, 'actor');

  // Disconnected (Sign out, or a 401): the session ends until Reconnect;
  // a changed node does not start it again, and typed queries are not run.
  wb.disconnect('Signed out. Choose Reconnect in the node menu after signing in again.');
  assert.equal(echoed.at(-1)[0], '% Signed out. Choose Reconnect in the node menu after signing in again.');
  assert.deepEqual([wb.state, wb.stateLabel, wb.canRestart, wb.toplevel], ['disconnected', 'Disconnected: choose Reconnect in the node menu', false, null]);
  const sentBefore = posted.length;
  component.watch.node.call(wb, Object.assign({}, wb.node), wb.node);
  assert.equal(wb.toplevel, null, 'a new principal does not reconnect');
  interpreter('p(X).');
  await tick();
  assert.equal(posted.length, sentBefore);
  // Reconnect: the node is read again (null), then known; no second greeting.
  const greetings = echoed.filter(([text]) => /^Welcome to/.test(text)).length;
  component.watch.node.call(wb, null, wb.node);
  assert.equal(wb.state, 'waiting');
  wb.node = Object.assign({}, workbenchNode);
  component.watch.node.call(wb, wb.node, null);
  await tick();
  assert.equal(wb.state, 'query');
  assert.equal(echoed.filter(([text]) => /^Welcome to/.test(text)).length, greetings, 'greeted once');
  component.beforeUnmount.call(wb);

  // A static page's node that answers 401: the terminal reports it, and the
  // error carries the sign-in hint of a PRIVATE node.
  echoed.length = 0;
  const privateEmitted = [];
  context.TrinityHost = signed;
  context.fetch = async (url, init) => {
    posted.push([url, init]);
    return {status: 401, ok: false, statusText: 'Unauthorized', text: async () => JSON.stringify({type: 'error', data: 'Authentication required'})};
  };
  const n2private = Object.assign(component.data(), {$refs: {host: {}}, visible: true, $emit: (...a) => privateEmitted.push(a),
    program: () => null, node: Object.assign({}, studioNode.describe({kind: 'remote', selfUrl: 'https://n2.elfenbenstornet.se', profile: 'isotope',
      versions: {swipl: '11.0.0', trealla: '', gprolog: ''}}, signed, client.nodeInfo), {auth: 'private'})});
  for (const [name, method] of Object.entries(component.methods)) n2private[name] = method.bind(n2private);
  component.mounted.call(n2private);
  await tick();
  interpreter('true.');
  for (let i = 0; i < 8; i++) await tick();
  assert.ok(privateEmitted.some(e => e[0] === 'unauthorized'), 'the 401 is reported to the page');
  assert.ok(echoed.some(([text]) => text === 'Authentication required Sign in to the node in the other tab, then choose Reconnect.'),
    'the sign-in hint: ' + JSON.stringify(echoed.map(e => e[0])));
  component.beforeUnmount.call(n2private);
  context.TrinityHost = served;

  // The node menu component: opens with its links, closes on Escape or a
  // click elsewhere, and reports Sign out and Reconnect.
  const listeners = {};
  context.document = {addEventListener: (type, fn) => { listeners[type] = fn; }, removeEventListener: (type) => { delete listeners[type]; }};
  vm.runInContext(fs.readFileSync(path.join(root, 'web/vendor/studio/js/components/node-menu.js'), 'utf8'), context);
  const NodeMenu = context.WPStudio.components.WpNodeMenu;
  const menuEmitted = [];
  const inside = {};
  const nm = Object.assign(NodeMenu.data(), {label: 'N2', links: menu, notes: [], admin: false,
    $el: {contains: target => target === inside}, $emit: (...a) => menuEmitted.push(a)});
  for (const [name, method] of Object.entries(NodeMenu.methods)) nm[name] = method.bind(nm);
  for (const [name, fn] of Object.entries(NodeMenu.computed)) Object.defineProperty(nm, name, {get: fn.bind(nm)});
  NodeMenu.mounted.call(nm);
  assert.deepEqual([nm.menuOpen, nm.sessionControls, nm.adminLink], [false, true, '']);
  nm.toggle();
  assert.equal(nm.menuOpen, true);
  listeners.pointerdown({type: 'pointerdown', target: inside});
  assert.equal(nm.open, true, 'a click in the menu keeps it open');
  listeners.keydown({type: 'keydown', key: 'a'});
  assert.equal(nm.open, true);
  listeners.keydown({type: 'keydown', key: 'Escape'});
  assert.equal(nm.open, false);
  nm.toggle();
  listeners.pointerdown({type: 'pointerdown', target: {}});
  assert.equal(nm.open, false, 'a click elsewhere closes it');
  nm.toggle(); nm.signOut();
  nm.toggle(); nm.reconnect();
  assert.deepEqual([menuEmitted.filter(e => e[0] !== 'open'), nm.open], [[['sign-out'], ['reconnect']], false]);
  assert.equal(menuEmitted.filter(e => e[0] === 'open').length, 4, 'each opening is reported, for a local hub\'s nodes');
  nm.admin = true;
  assert.equal(nm.adminLink, 'https://n2.elfenbenstornet.se/admin', 'for an admin, on the configured node');
  nm.links = studioNode.links({kind: 'remote', selfUrl: 'https://n3.elfenbenstornet.se'}, served, client.nodeInfo, 'http://localhost:3053');
  assert.deepEqual([nm.adminLink, nm.sessionControls], ['http://localhost:3053/admin', true]);
  NodeMenu.beforeUnmount.call(nm);
  assert.deepEqual(Object.keys(listeners), []);
  delete context.document;

  // A screen without stream() gets whole lines; a partial line is shown before the next output.
  const lines = [];
  let onEvent;
  const loop = context.WPStudio.toplevel.create({
    program: () => null, client,
    createSession: e => { onEvent = e; return {open: () => Promise.resolve(), query: () => new Promise(() => {}), dispose() {}}; },
    screen: {echo: x => lines.push(x), command() {}, info: x => lines.push('info: ' + x), error: x => lines.push('error: ' + x),
      timing: x => lines.push('timing: ' + x), setPrompt() {}, getPrompt: () => '', updateLast() {}, pause() {}, resume() {}, clear() {}}
  });
  await loop.start();
  loop.command('go.');
  for (const stdout of ['a', 'b\nc', '\n\nd']) onEvent({type: 'output', data: stdout, stdout});
  onEvent({type: 'prompt', data: '|:'});
  assert.deepEqual(lines, ['ab', 'c', '', 'd']);

  console.log('Trinity Studio remote node: choice, announcement, labels, node menu, admin probe, profiles, ' +
    'disconnect and the terminal on ACTOR, ISOTOPE and ISOBASE nodes check out');
}

main().catch(error => { console.error(error); process.exit(1); });
