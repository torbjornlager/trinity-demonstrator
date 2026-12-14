'use strict';
// The Studio's sequence diagram (web/vendor/studio/js/local-web-sequence.js)
// with a lifeline per actor: from events that two nodes on swi-prolog-node
// with node events reported through Deployment/local_web_traffic.pl
// (tests/fixtures/local_web_actor_events.json), drawn in Chrome with no node
// running. It checks that the Nodes mode is as it was; that in the Actors mode
// each actor has a lifeline, named by its registered name, `toplevel` or its
// goal's functor, from its spawn to a cross where it stopped; that what a
// node reports and its actors say too is drawn once; that a remote spawn goes
// through the node asked and its reply back to the actor that asked; and that
// a node's heading folds its actors into one lifeline and unfolds them; that
// a node's actors can start folded (the Studio folds the hub's); and that an
// actor that only starts and ends is left out until the key's line shows it.
//
// Run it with Playwright, for example from eclipse-node:
//   NODE_PATH=~/eclipse-node/node_modules node tests/wasm/local_web_sequence_actors.cjs
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

const root = path.join(__dirname, '../..');
const chrome = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const script = fs.readFileSync(path.join(root, 'web/vendor/studio/js/local-web-sequence.js'), 'utf8');
const events = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/local_web_actor_events.json'), 'utf8')).events;
const A = 'http://localhost:3097';
const B = 'http://localhost:3098';
// The actors, by what they did: the toplevel on A, the pinged actor on B, echo, and the one stopped.
const spawnOf = goal => events.find(e => e.layer === 'actor' && e.kind === 'spawn' && e.what.includes(goal)).toActor;
const top = spawnOf('toplevel');
const ponger = spawnOf('ping');
const echo = spawnOf('hi');
const stopped = spawnOf('never');

const page = `<!DOCTYPE html><html><head><style>
:root{--line:#ccc;--muted:#666;--fg:#111;--link:#06c;--panel:#fff;--font-ui:sans-serif;--font-mono:monospace}
html,body{margin:0;height:100%} #box,#box2{position:relative;width:1100px;height:760px}
</style></head><body><div id="box"></div><div id="box2"></div><script>${script}</script></body></html>`;

async function main() {
  const browser = await chromium.launch({executablePath: chrome, headless: true});
  const errors = [];
  try {
    const tab = await browser.newPage({viewport: {width: 1120, height: 800}});
    tab.on('pageerror', e => errors.push(String(e)));
    await tab.setContent(page);
    await tab.evaluate(({events, A, B}) => {
      const label = ep => ep.startsWith('browser:') ? {main: 'browser node', sub: ''} :
        {main: ':' + new URL(ep).port, sub: {[A]: 'alpha', [B]: 'beta'}[ep] || ''};
      window.seq = LocalWebSequence.create({box: document.getElementById('box'), label});
      window.seq.add(events);
    }, {events, A, B});
    // The diagram draws at the next animation frame; two frames later it has.
    const settle = () => tab.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const cols = () => tab.$$eval('.lws-col', cs => cs.map(c => c.getAttribute('data-ep')));
    const arrows = () => tab.$$eval('.lws-msg', gs => gs.map(g => [g.getAttribute('data-kind'), g.getAttribute('data-from'), g.getAttribute('data-to')]));
    const has = (list, kind, from, to) => list.some(([k, f, t]) => k === kind && f === from && t === to);
    await settle();

    // Nodes: as before, a lifeline per node and none per actor.
    assert.equal(await tab.evaluate(() => seq.mode()), 'nodes');
    assert.deepEqual(await cols(), [A, B]);
    let list = await arrows();
    assert.ok(has(list, 'send', A, B) && has(list, 'spawn', A, B) && has(list, 'spawned', B, A), JSON.stringify(list));
    assert.ok(!list.some(([k]) => ['exited', 'registered', 'undelivered'].includes(k)), 'no actor events');
    assert.equal(await tab.$$eval('.lws-grp', bs => bs.length), 0);
    console.log('ok   the nodes mode draws what the nodes see cross their boundaries, as before');

    // Actors: a lifeline per actor, after its node's own lifeline, with the node's name above.
    await tab.evaluate(() => seq.mode('actors'));
    await settle();
    const a = id => 'a:' + id;
    const lifelines = await cols();
    assert.deepEqual(lifelines, [A, a(top), a(echo), a(stopped), B, a(ponger)], lifelines.join(' '));
    const heads = await tab.$$eval('.lws-col', cs => cs.map(c => c.innerText.replace(/\s+/g, ' ').trim()));
    assert.deepEqual(heads.slice(1, 4).map(h => h.split(' ')[0]), ['toplevel', 'echo', 'receive'], heads.join(' | '));
    assert.match(heads[1], /:3097 alpha/);
    assert.deepEqual(await tab.$$eval('.lws-grp', bs => bs.map(b => b.textContent)), [':3097 alpha', ':3098 beta']);
    console.log('ok   an actor is named by its registered name, toplevel or its goal\'s functor, under its node');

    list = await arrows();
    // The messages between actors, on one node and across nodes, each once.
    assert.ok(has(list, 'send', a(top), a(ponger)) && has(list, 'send', a(ponger), a(top)) && has(list, 'send', a(top), a(echo)), JSON.stringify(list));
    assert.equal(list.filter(([k]) => k === 'send').length, 4, 'ping, pong, hi and late, without the nodes\' own reports of them');
    assert.ok(has(list, 'down', a(ponger), a(top)) && has(list, 'down', a(echo), a(top)) && has(list, 'down', a(stopped), a(top)));
    assert.equal(list.filter(([k]) => k === 'down').length, 3);
    assert.ok(has(list, 'exit', a(top), a(stopped)));
    assert.ok(has(list, 'undelivered', a(top), a(top)));
    assert.ok(!list.some(([k]) => k === 'registered'), 'a name is the heading, not an arrow');
    console.log('ok   messages, exit signals and down notices go between actors, each drawn once');
    // An arrow's label is 11.5px, scaled by the Studio's font size setting, and redrawn when it changes.
    const labelPx = () => tab.$eval('#box .lws-msg text', t => parseFloat(getComputedStyle(t).fontSize));
    assert.equal(await labelPx(), 11.5);
    await tab.evaluate(() => document.documentElement.style.setProperty('--ui-font-scale', '1.5'));
    await settle();
    assert.equal(await labelPx(), 17.25);
    await tab.evaluate(() => document.documentElement.style.removeProperty('--ui-font-scale'));
    await settle();
    console.log('ok   an arrow\'s label follows the font size setting');
    // A remote spawn: the toplevel asks beta, beta spawns the actor, and its reply goes back to the toplevel.
    assert.ok(has(list, 'spawn', a(top), B) && has(list, 'spawn', B, a(ponger)) && has(list, 'spawned', B, a(top)), JSON.stringify(list));
    assert.ok(has(list, 'spawn', a(top), a(echo)) && has(list, 'spawn', A, a(top)));
    console.log('ok   a remote spawn goes through the node asked, and its reply back to the actor that asked');

    // A lifeline from its spawn to a cross with the reason it stopped.
    const life = await tab.$$eval('.lws-life', ls => Object.fromEntries(ls.map(l => [l.getAttribute('data-ep'), [+l.getAttribute('y1'), +l.getAttribute('y2')]])));
    const H = await tab.$eval('.lws-body svg', s => +s.getAttribute('height'));
    assert.equal(life[A][0], 0); assert.equal(life[A][1], H, 'a node lives throughout');
    for (const id of [top, echo, stopped, ponger]) assert.ok(life[a(id)][0] > 0 && life[a(id)][1] < H, id + ' ' + life[a(id)]);
    assert.ok(life[a(echo)][0] > life[a(top)][0] && life[a(echo)][1] < life[a(top)][1], 'echo lives within the toplevel');
    const ends = await tab.$$eval('.lws-end', gs => Object.fromEntries(gs.map(g => [g.getAttribute('data-ep'), g.querySelector('text').textContent])));
    assert.deepEqual(ends, {[a(ponger)]: 'true', [a(echo)]: 'true', [a(stopped)]: 'stop', [a(top)]: 'kill'});
    console.log('ok   an actor\'s lifeline runs from its spawn to a cross labelled with how it stopped');
    await tab.screenshot({path: process.env.SHOT || path.join(require('node:os').tmpdir(), 'local-web-actors.png')});

    // A node's heading folds its actors into the node's lifeline, and unfolds them.
    await tab.click('.lws-grp[data-node="' + A + '"]');
    await settle();
    assert.deepEqual(await cols(), [A, B, a(ponger)]);
    list = await arrows();
    assert.ok(has(list, 'send', A, a(ponger)) && has(list, 'send', a(ponger), A), JSON.stringify(list));
    assert.ok(!list.some(([k, f, t]) => f === A && t === A && ['spawn', 'send', 'undelivered', 'exit', 'down'].includes(k)),
      'what alpha\'s actors do among themselves stays inside it: ' + JSON.stringify(list));
    assert.equal(await tab.getAttribute('.lws-grp[data-node="' + A + '"]', 'aria-expanded'), 'false');
    assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('data-node')), A, 'the heading keeps the focus');
    await tab.click('.lws-grp[data-node="' + A + '"]');
    await settle();
    assert.deepEqual(await cols(), lifelines);
    console.log('ok   a node\'s heading folds its actors into one lifeline and unfolds them');

    // A node's actors folded to begin with, and a quiet actor: one that starts and ends on
    // alpha, sending and getting nothing but its node's query, as a page's toplevel may.
    const last = events[events.length - 1].t;
    const quietPid = '4242@' + A;
    const extra = [{from: A, to: A, kind: 'spawn', dir: 'req', t: last + 1, what: 'spawn(toplevel)', layer: 'actor', toActor: quietPid, name: 'toplevel'},
      // The node's own protocol message to it ('$call', a query) is no talk.
      {from: A, to: A, kind: 'send', dir: 'req', t: last + 1.5, what: "'$call'(node_engine:true, [])", layer: 'actor', toActor: quietPid},
      {from: A, to: A, kind: 'exited', dir: 'rep', t: last + 2, what: 'true', layer: 'actor', fromActor: quietPid, toActor: quietPid}];
    await tab.evaluate(({events, B}) => {
      window.seq2 = LocalWebSequence.create({box: document.getElementById('box2'), label: ep => ({main: ep, sub: ''}), mode: 'actors',
        foldFirst: ep => ep === B});
      seq2.add(events);
    }, {events: events.concat(extra), B});
    await settle();
    const cols2 = () => tab.$$eval('#box2 .lws-col', cs => cs.map(c => c.getAttribute('data-ep')));
    assert.deepEqual(await cols2(), [A, a(top), a(echo), a(stopped), B], 'beta\'s actors start folded, and the quiet actor is left out');
    assert.equal(await tab.getAttribute('#box2 .lws-grp[data-node="' + B + '"]', 'aria-expanded'), 'false');
    assert.ok(!(await tab.$$eval('#box2 .lws-msg', gs => gs.map(g => g.getAttribute('data-to')))).includes(A),
      'no spawn or end of the quiet actor on alpha\'s own lifeline');
    assert.equal(await tab.textContent('#box2 .lws-lines button[data-quiet]'), 'Show 1 quiet actor');
    await tab.click('#box2 .lws-lines button[data-quiet]');
    await settle();
    assert.deepEqual(await cols2(), [A, a(top), a(echo), a(stopped), a(quietPid), B]);
    assert.equal(await tab.textContent('#box2 .lws-lines button[data-quiet]'), 'Hide 1 quiet actor');
    await tab.click('#box2 .lws-grp[data-node="' + B + '"]');
    await settle();
    assert.deepEqual(await cols2(), [A, a(top), a(echo), a(stopped), a(quietPid), B, a(ponger)], 'a click unfolds a node folded first');
    console.log('ok   a node\'s actors may start folded, and an actor that only starts and ends is shown on request');
    // Only what a quiet actor did: nothing is hidden, and there is no message between actors.
    await tab.evaluate(extra => { seq2.clear(); seq2.add(extra.map(e => Object.assign({}, e, {t: Date.now() + e.t}))); }, extra);
    await settle();
    // Quiet actors are still shown, from above: the key's line leaves them out again.
    assert.equal(await tab.textContent('#box2 .lws-lines button[data-quiet]'), 'Hide 1 quiet actor');
    await tab.click('#box2 .lws-lines button[data-quiet]');
    await settle();
    assert.deepEqual(await cols2(), []);
    assert.equal(await tab.textContent('#box2 .lws-empty'), 'No messages between actors yet.');
    assert.equal(await tab.textContent('#box2 .lws-lines button[data-quiet]'), 'Show 1 quiet actor');
    console.log('ok   what folded nodes and quiet actors keep is not called hidden');
    await tab.evaluate(() => { seq2.stop(); document.getElementById('box2').remove(); });

    // Nodes whose swi-prolog-node reports no actors: the actors mode says so.
    await tab.evaluate(evs => { seq.clear(); seq.add(evs.filter(e => e.layer !== 'actor').map(e => Object.assign({}, e, {t: Date.now() + e.t}))); },
      events);
    await settle();
    assert.deepEqual(await cols(), []);
    assert.match(await tab.textContent('.lws-empty'), /do not report their actors/);
    await tab.evaluate(() => seq.mode('nodes'));
    await settle();
    assert.deepEqual(await cols(), [A, B]);
    console.log('ok   with nodes that report no actors, the actors mode says so');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}

main().catch(e => { console.error(e); process.exit(1); });
