'use strict';
// The browser node's actor events, as swi-wasm-node reports them
// (SwiWasmNode.listenActorEvents), mapped to the Studio's sequence diagram
// (web/vendor/studio/js/local-web-actor-events.js) as the native nodes'
// reporter maps theirs (Deployment/local_web_traffic.pl). The events are those
// a ping_pong in the browser node reported, with the times shifted.
const assert = require('node:assert/strict');
const path = require('node:path');
const E = require(path.join(__dirname, '../../web/vendor/studio/js/local-web-actor-events.js'));

const O = 'http://localhost:3096', B = 'browser:' + O;
const TOP = '9803507336', PONG = '6824668132', PING = '1121038790';
const a = id => id + '@' + B;
const t = 1000;
const ev = (type, fields) => Object.assign({type, time: t}, fields);

function only(e) { const d = E.toDiagram(e, O); assert.ok(d, JSON.stringify(e)); return d; }

// spawned: from the actor that spawns, to the new actor, named by its goal's functor.
assert.deepEqual(only(ev('spawned', {parent: TOP + '@localhost', pid: PONG + '@localhost', goal: ':(user,pong)', options: {link: true}})),
  {t, from: B, to: B, fromActor: a(TOP), toActor: a(PONG), kind: 'spawn', dir: 'req', what: 'spawn(pong)', name: 'pong', layer: 'actor'});
assert.deepEqual(only(ev('spawned', {parent: TOP + '@localhost', pid: PING + '@localhost', goal: ':(user,ping(3,@(' + PONG + ',localhost)))'})),
  {t, from: B, to: B, fromActor: a(TOP), toActor: a(PING), kind: 'spawn', dir: 'req', what: 'spawn(ping(3,pid@browser))', name: 'ping', arg: '3', layer: 'actor'});
// The page's toplevel: no parent, so from the browser node itself; named toplevel.
assert.deepEqual(only(ev('spawned', {parent: 'none', pid: TOP + '@localhost', goal: 'swi_wasm_actor_bridge:ptcp(' + TOP + '@localhost,terminal,true)'})),
  {t, from: B, to: B, toActor: a(TOP), kind: 'spawn', dir: 'req', what: 'spawn(toplevel)', name: 'toplevel', layer: 'actor'});
assert.equal(E.goalName("'$wrap'(x)"), '$wrap');
// The goal's first argument, when it is a short atom, string or number: what tells actors of
// one name apart.
assert.equal(only(ev('spawned', {parent: 'none', pid: PING + '@localhost', goal: ":(user,philosopher('Kant',{1,2},20))"})).arg, 'Kant');
assert.equal(only(ev('spawned', {parent: 'none', pid: PING + '@localhost', goal: ':(user,greet("Ann"))'})).arg, 'Ann');
assert.equal(only(ev('spawned', {parent: 'none', pid: PING + '@localhost', goal: ':(user,worker([1,2]))'})).arg, undefined);
assert.equal(only(ev('spawned', {parent: 'none', pid: PING + '@localhost', goal: ':(user,echo)'})).arg, undefined);
assert.equal(E.goalName(''), 'actor');
console.log('ok   spawned: an arrow from the parent, or the page, to the actor, named by its goal');

// sent: between actors, the message's pids shortened as the nodes shorten them.
assert.deepEqual(only(ev('sent', {from: PING + '@localhost', to: PONG + '@localhost', pid: PONG + '@localhost', message: 'ping(@(' + PING + ',localhost))'})),
  {t, from: B, to: B, fromActor: a(PING), toActor: a(PONG), kind: 'send', dir: 'req', what: 'ping(pid@browser)', layer: 'actor'});
// To an actor on a node: to that node's lifeline and actor.
assert.deepEqual(only(ev('sent', {from: PING + '@localhost', to: "77@'http://localhost:3097'", pid: "77@'http://localhost:3097'", message: "hi(@(5,'http://localhost:3097'))"})),
  {t, from: B, to: 'http://localhost:3097', fromActor: a(PING), toActor: '77@http://localhost:3097', kind: 'send', dir: 'req', what: 'hi(pid@:3097)', layer: 'actor'});
// To Name@Node: the node's lifeline, as the sender's node does not know the pid.
assert.deepEqual(only(ev('sent', {from: PING + '@localhost', to: "echo@'http://localhost:3098'", pid: 'unknown', message: 'hi'})),
  {t, from: B, to: 'http://localhost:3098', fromActor: a(PING), kind: 'send', dir: 'req', what: 'echo ! hi', layer: 'actor'});
// A name not registered here: nothing to draw (the send raises its error).
assert.equal(E.toDiagram(ev('sent', {from: PING + '@localhost', to: 'nobody', pid: 'unknown', message: 'hi'}), O), null);
// A monitor's down, which the node sends: from the actor that stopped to the watcher.
assert.deepEqual(only(ev('sent', {from: 'system', to: TOP + '@localhost', pid: TOP + '@localhost', message: 'down(@(' + PONG + ',localhost),8900000001,exception(error(type_error(integer,a),context(foo/1,_))))'})),
  {t, from: B, to: B, fromActor: a(PONG), toActor: a(TOP), kind: 'down', dir: 'rep', what: 'down(exception(error(type_error(integer,a),context(foo/1,_))))', layer: 'actor'});
// As the runtime writes a local down: the dead actor's pid as Id@localhost.
assert.deepEqual(only(ev('sent', {from: 'system', to: TOP + '@localhost', pid: TOP + '@localhost', message: 'down(' + PONG + '@localhost,' + PONG + '@localhost,kill)'})),
  {t, from: B, to: B, fromActor: a(PONG), toActor: a(TOP), kind: 'down', dir: 'rep', what: 'down(kill)', layer: 'actor'});
// The node's own protocol messages come from the node, with their $ names.
assert.deepEqual(only(ev('sent', {from: 'system', to: TOP + '@localhost', pid: TOP + '@localhost', message: "'$worker_scope_closed'('s1')"})),
  {t, from: B, to: B, toActor: a(TOP), kind: 'send', dir: 'req', what: "'$worker_scope_closed'('s1')", layer: 'actor'});
console.log('ok   sent: between actors, to a node\'s actor or Name@Node, and a monitor\'s down');

assert.deepEqual(only(ev('exit_sent', {from: TOP + '@localhost', to: PONG + '@localhost', reason: 'kill'})),
  {t, from: B, to: B, fromActor: a(TOP), toActor: a(PONG), kind: 'exit', dir: 'req', what: 'exit(kill)', layer: 'actor'});
assert.deepEqual(only(ev('down', {pid: PONG + '@localhost', reason: 'true'})),
  {t, from: B, to: B, fromActor: a(PONG), toActor: a(PONG), kind: 'exited', dir: 'rep', what: 'true', layer: 'actor'});
assert.deepEqual(only(ev('registered', {name: 'echo', pid: PONG + '@localhost'})),
  {t, from: B, to: B, fromActor: a(PONG), toActor: a(PONG), kind: 'registered', dir: 'rep', what: 'echo', name: 'echo', layer: 'actor'});
assert.deepEqual(only(ev('undelivered', {from: TOP + '@localhost', pid: PONG + '@localhost', message: 'late'})),
  {t, from: B, to: B, fromActor: a(TOP), toActor: a(TOP), kind: 'undelivered', dir: 'rep', what: 'pid@browser ! late', layer: 'actor'});
assert.equal(E.toDiagram(ev('unregistered', {name: 'echo', pid: PONG + '@localhost'}), O), null);
assert.equal(E.toDiagram(ev('received', {pid: PONG + '@localhost'}), O), null, 'an event a later runtime adds');
assert.equal(E.toDiagram({type: 'down', pid: PONG + '@localhost', reason: 'true'}, O), null, 'no time, no event');
assert.equal(E.short('x'.repeat(200)).length, 160);
console.log('ok   exit_sent, down (exited), registered and undelivered; unregistered is not drawn');

// listen: through the runtime's switch, and nothing from a runtime without it.
let listener = null, unlistened = false;
const runtime = {listenActorEvents(f) { listener = f; return () => { unlistened = true; }; }};
const added = [];
const stop = E.listen(runtime, O, list => added.push(...list));
listener(ev('down', {pid: PONG + '@localhost', reason: 'true'}));
listener(ev('unregistered', {name: 'echo', pid: PONG + '@localhost'}));
assert.deepEqual(added.map(d => d.kind), ['exited']);
stop();
assert.ok(unlistened);
assert.equal(typeof E.listen({}, O, () => {}), 'function');
assert.equal(typeof E.listen(undefined, O, () => {}), 'function');
console.log('ok   listen adds what it maps, stops on request, and does nothing on an older swi-wasm-node');

// Both views use the same public identity, even with no directory response.
const sandbox = {URL, LocalWebActorEvents: E};
require('node:vm').runInNewContext(require('node:fs').readFileSync(
  path.join(__dirname, '../../web/vendor/studio/js/components/local-network.js'), 'utf8'), sandbox);
const panel = sandbox.WPStudio.components.WpLocalNetwork;
const n3 = 'https://n3.elfenbenstornet.se', n4 = 'https://n4.elfenbenstornet.se';
for (const browserNode of [true, false]) {
  const view = {browserNode, sessionActors: !browserNode, rows: [], seqMode: 'actors'};
  assert.equal(panel.data.call(view).seqMode, 'actors');
  assert.equal(panel.methods.endpointLabel.call(view, n3).main, 'N3');
  assert.equal(panel.methods.endpointLabel.call(view, n4).main, 'N4');
}
assert.equal(panel.data.call({}).seqMode, 'nodes');
const text = "ping(1234567890@'" + n4 + "')";
assert.equal(E.short("ping(@(1234567890,'" + n4 + "'))"), 'ping(pid@N4)');
assert.equal(only(ev('sent', {from:"1234567890@'"+n4+"'", pid:"9876543210@'"+n3+"'", message:text})).what, 'ping(pid@N4)');
const items = [];
panel.methods.recordActor.call({sessionActors:true,seq:{add:list=>items.push(...list)}}, n3,
  {session:TOP,kind:'send',from:PING,to:PONG,from_node:n4,to_node:n3,text});
assert.equal(items.at(-1).what, 'ping(pid@N4)');
console.log('ok   native and browser node labels, message PIDs and default views');
