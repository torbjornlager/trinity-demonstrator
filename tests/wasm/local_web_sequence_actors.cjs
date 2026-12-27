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
html,body{margin:0;height:100%} #box,#box2,#box3{position:relative;width:1100px;height:760px}
</style></head><body><div id="box"></div><div id="box2"></div><div id="box3"></div><script>${script}</script></body></html>`;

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

    // Measure synchronously, while the SVG still contains the previous frame.
    // A height-only resize must not create even a temporary vertical scrollbar.
    const overflow = await tab.$eval('#box', box => {
      const body = box.querySelector('.lws-body');
      const heights = [740, 714, 690, 660, 760];
      const result = heights.map(h => {
        box.style.height = h + 'px';
        return body.scrollHeight - body.clientHeight;
      });
      box.style.removeProperty('height');
      return result;
    });
    assert.ok(overflow.every(px => px === 0), 'short sequence follows each resize immediately: ' + overflow);
    await settle();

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
    const find = tab.locator('#box .lws-find input');
    await find.fill('late');
    assert.match(await tab.innerText('#box .lws-detail'), /Sent after the recorded exit/);
    assert.ok((await tab.innerText('#box .lws-detail')).includes(stopped.split('@')[0]));
    assert.deepEqual(await arrows(), list, 'search keeps the surrounding exchange');
    await find.fill(stopped.split('@')[0]);
    await find.press('Enter');
    await find.press('Shift+Enter');
    assert.equal(await tab.getAttribute('#box [data-current]', 'data-kind'), 'spawn');
    await find.press('Escape');
    assert.equal(await tab.isVisible('#box .lws-detail'), false);
    console.log('ok   search by PID, keyboard navigation and a send after exit');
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

    // Terminal I/O: an actor on beta that only writes to a page, and the page's acknowledgement.
    // The node names the actor that wrote: in the actors mode the output starts at its lifeline,
    // and the actor is not quiet; in the nodes mode it starts at beta.
    const P = 'browser:http://localhost:3060', writer = '4343@' + B;
    const io = [{from: B, to: B, kind: 'spawn', dir: 'req', t: last + 1, what: 'spawn(greet)', layer: 'actor', toActor: writer, name: 'greet'},
      {from: B, to: P, kind: 'browser_io_request', dir: 'rep', t: last + 2, what: 'output("hello")', fromActor: writer},
      {from: P, to: B, kind: 'browser_io_reply', dir: 'req', t: last + 3, what: '', toActor: writer},
      {from: B, to: B, kind: 'exited', dir: 'rep', t: last + 4, what: 'true', layer: 'actor', fromActor: writer, toActor: writer}];
    await tab.evaluate(({io}) => {
      window.seq3 = LocalWebSequence.create({box: document.getElementById('box3'), label: ep => ({main: ep, sub: ''}), mode: 'actors',
        showActors: () => seq3.mode('actors')});
      seq3.add(io);
    }, {io: events.concat(io)});
    await settle();
    const arrows3 = () => tab.$$eval('#box3 .lws-msg', gs => gs.map(g => [g.getAttribute('data-kind'), g.getAttribute('data-from'), g.getAttribute('data-to')]));
    let list3 = await arrows3();
    assert.ok(has(list3, 'browser_io_request', a(writer), P) && has(list3, 'browser_io_reply', P, a(writer)), JSON.stringify(list3));
    assert.ok(has(list3, 'spawn', B, a(writer)), 'an actor that writes to a page is not quiet: ' + JSON.stringify(list3));
    const longWrite = 'i'.repeat(100);
    await tab.evaluate(({B, P, writer, last, longWrite}) => {
      seq3.add(['output', 'io_request'].map((kind, i) => ({
        from: B, to: P, fromActor: writer, layer: 'actor', kind, what: longWrite, t: last + 5 + i
      })));
    }, {B, P, writer, last, longWrite});
    await settle();
    for (const kind of ['output', 'io_request']) {
      const row = tab.locator('#box3 .lws-msg[data-kind="' + kind + '"]').last();
      assert.match(await row.locator('text').textContent({timeout: 2000}), /^i{1,47}…$/);
      assert.equal(await row.locator('title').textContent(), longWrite);
    }
    await tab.evaluate(() => seq3.mode('nodes'));
    await settle();
    list3 = await arrows3();
    assert.ok(has(list3, 'browser_io_request', B, P) && has(list3, 'browser_io_reply', P, B), JSON.stringify(list3));
    await tab.evaluate(events => {
      seq3.clear();
      seq3.add(events.filter(e => e.layer === 'actor').map(e => ({...e, t: Date.now() + e.t})));
    }, events);
    await settle();
    const jump = tab.locator('#box3 .lws-empty button');
    const count = parseInt((await jump.innerText({timeout: 3000})).match(/\d+/)[0], 10);
    assert.ok(count > 0);
    await jump.click();
    await settle();
    assert.equal(await tab.locator('#box3 .lws-msg, #box3 .lws-end').count(), count);
    console.log('ok   empty node view links to the correct number of actor entries');
    await tab.evaluate(() => { seq3.stop(); document.getElementById('box3').remove(); });
    console.log('ok   terminal I/O starts at the actor that wrote, or at its node');

    // A long run: only the latest 500 events are kept, but an actor registered at the start keeps
    // its name, and the diagram says how many earlier events it no longer keeps.
    const W1 = '5151@' + A, W2 = '5252@' + A, t0 = last + 10;
    const long = [{from: A, to: A, kind: 'spawn', dir: 'req', t: t0, what: 'spawn(doWaiter([]))', layer: 'actor', toActor: W1, name: 'doWaiter'},
      {from: A, to: A, kind: 'registered', dir: 'rep', t: t0 + 0.1, what: 'waiter', layer: 'actor', fromActor: W1, toActor: W1, name: 'waiter'},
      {from: A, to: A, kind: 'spawn', dir: 'req', t: t0 + 0.2, what: 'spawn(guest(1))', layer: 'actor', toActor: W2, name: 'guest'}];
    for (let i = 0; i < 600; i++)
      long.push({from: A, to: A, kind: 'send', dir: 'req', t: t0 + 1 + i, what: '{waiting}', layer: 'actor', fromActor: W2, toActor: W1});
    await tab.evaluate(long => {
      const box = document.createElement('div'); box.id = 'box4'; box.style.cssText = 'position:relative;width:1100px;height:760px';
      document.body.appendChild(box);
      window.seq4 = LocalWebSequence.create({box, label: ep => ({main: ep, sub: ''}), mode: 'actors'});
      seq4.add(long);
    }, long);
    await settle();
    assert.equal(await tab.evaluate(() => seq4.count()), 500);
    assert.equal(await tab.evaluate(() => seq4.older()), 103);
    assert.deepEqual(await tab.evaluate(() => seq4.lifelines().map(ep => seq4.label(ep).main).sort()), ['guest', 'waiter']);
    assert.equal(await tab.textContent('#box4 .lws-older text'), '103 earlier events are no longer kept');
    assert.equal(await tab.textContent('#box4 .lws-older title'), '103 earlier events are no longer kept: the diagram keeps the latest 500.');
    assert.ok(await tab.$eval('#box4 .lws-body', body => {
      body.scrollTop = body.scrollHeight;
      return body.scrollTop > 0 && body.querySelector('.lws-msg:last-child').getBoundingClientRect().bottom <= body.getBoundingClientRect().bottom + 1;
    }), 'long sequences still scroll to the final message');
    await tab.evaluate(() => seq4.clear());
    await settle();
    assert.equal(await tab.evaluate(() => seq4.older()), 0);
    assert.equal(await tab.$('#box4 .lws-older'), null);
    await tab.evaluate(() => { seq4.stop(); document.getElementById('box4').remove(); });
    console.log('ok   in a long run an actor keeps its name, and the earlier events no longer kept are counted');

    // Actors of one name on a node are told apart: by the goal's first argument when theirs all
    // differ (philosopher(Kant)), else by spawn order (worker 2). A registered name, or a name no
    // other actor there has, stays as it is. The heading's tooltip names the goal.
    const t1 = t0 + 700, sp = (id, what, name, arg, dt) => Object.assign({from: A, to: A, kind: 'spawn', dir: 'req', t: t1 + dt, what,
      layer: 'actor', toActor: id + '@' + A, name}, arg === undefined ? {} : {arg});
    const many = [sp(6001, "spawn(philosopher('Kant', {1, 2}, 20))", 'philosopher', 'Kant', 0),
      sp(6002, "spawn(philosopher('Marx', {3, 4}, 20))", 'philosopher', 'Marx', 1),
      sp(6003, 'spawn(worker([1]))', 'worker', undefined, 2), sp(6004, 'spawn(worker([2]))', 'worker', undefined, 3),
      sp(6005, 'spawn(doWaiter([]))', 'doWaiter', undefined, 4), sp(6006, 'spawn(doWaiter([]))', 'doWaiter', undefined, 5),
      {from: A, to: A, kind: 'registered', dir: 'rep', t: t1 + 6, what: 'waiter', layer: 'actor', fromActor: '6005@' + A, toActor: '6005@' + A, name: 'waiter'}];
    for (let i = 6001; i <= 6006; i++)
      many.push({from: A, to: A, kind: 'send', dir: 'req', t: t1 + 10 + i - 6001, what: 'hi', layer: 'actor', fromActor: i + '@' + A, toActor: '6001@' + A});
    await tab.evaluate(many => {
      const box = document.createElement('div'); box.id = 'box5'; box.style.cssText = 'position:relative;width:1100px;height:760px';
      document.body.appendChild(box);
      window.seq5 = LocalWebSequence.create({box, label: ep => ({main: ep, sub: ''}), mode: 'actors'});
      seq5.add(many);
    }, many);
    await settle();
    const heads5 = await tab.evaluate(() => Object.fromEntries(seq5.lifelines().filter(ep => ep.startsWith('a:')).map(ep => [ep.slice(2, 6), seq5.label(ep).main])));
    assert.deepEqual(heads5, {6001: 'philosopher(Kant)', 6002: 'philosopher(Marx)', 6003: 'worker 1', 6004: 'worker 2', 6005: 'waiter', 6006: 'doWaiter'});
    assert.match(await tab.getAttribute('#box5 .lws-col[data-ep="a:6001@' + A + '"] .lws-name', 'title'), /^actor philosopher\(Kant\), running philosopher\('Kant', \{1, 2\}, 20\) \(pid 6001\)/);
    // In a narrow heading the name is shortened, and what tells the actor apart stays.
    assert.equal(await tab.textContent('#box5 .lws-col[data-ep="a:6001@' + A + '"] b'), 'philosopher(Kant)');
    await tab.evaluate(() => { document.getElementById('box5').style.width = '420px'; });
    await settle(); await settle();
    const kant = await tab.$eval('#box5 .lws-col[data-ep="a:6001@' + A + '"] b', b => {
      const i = b.querySelector('i'), r = b.getBoundingClientRect(), c = b.closest('.lws-name').getBoundingClientRect();
      const em = b.querySelector('em');
      return {cut: i.scrollWidth > i.clientWidth, fits: r.right <= c.right + 0.5, apart: em.textContent, whole: em.scrollWidth <= em.clientWidth};
    });
    assert.deepEqual(kant, {cut: true, fits: true, apart: '(Kant)', whole: true});
    await tab.evaluate(() => { seq5.stop(); document.getElementById('box5').remove(); });
    console.log('ok   actors of one name are told apart by their first argument or spawn order');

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
