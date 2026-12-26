'use strict';
// Two fresh, mutually authenticated native processes. No deployed endpoints or credentials.
// SWI_WASM_ROOT=/path/to/swi-wasm-node SWI_NODE_ROOT=/path/to/swi-prolog-node node tests/wasm/studio_distributed_actors.cjs
const assert = require('node:assert/strict');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {randomBytes} = require('node:crypto');
const {createInterface} = require('node:readline');
const {setTimeout: delay} = require('node:timers/promises');
const {chromium} = require('playwright');
const {createServer} = require('../../tools/serve-studio.cjs');

const goal = [
  'use_module(prolog/web_prolog/node)', 'use_module(library(socket))',
  'tcp_socket(S)', 'tcp_bind(S,ip(127,0,0,1):Port)', 'tcp_listen(S,128)',
  'writeln(Port)', 'flush_output', 'read(config(Peer,In,Out,Origins))',
  'node(Port,[tcp_socket(S),profile(actor),sandbox(blacklist),auth(open),actor_trace_peer(Peer),ws_allowed_origins(Origins),' +
    'bearer_token(Peer,In,[execute,internal_transport]),peer_transport_tokens([Peer-Out])])',
  'writeln(ready)', 'flush_output',
  // Private fixture control on stdin only. Return counts, never keys.
  'repeat', 'read(stats)',
  'findall(1,(node_session_events:member_of(_,_,_);node_session_events:self_spawn(_,_,_,_);node_session_events:home(_,_,_);' +
    'node_session_events:forwarded(_,_);node_session_events:remote_child(_,_,_)),Rows)',
  'length(Rows,N)', 'writeln(N)', 'flush_output', 'fail'
].join(',');

async function start(cleanup) {
  const child = spawn('swipl', ['-q','-f','none','-g',goal,'-t','halt'], {
    cwd: process.env.SWI_NODE_ROOT, stdio: ['pipe','pipe','inherit'], env: {PATH: process.env.PATH}
  });
  cleanup.push(() => child.kill());
  const lines = createInterface({input: child.stdout})[Symbol.asyncIterator]();
  const read = async () => (await lines.next()).value;
  const port = Number(await read());
  assert(Number.isInteger(port) && port > 0);
  const server = createServer({webRoot: path.join(__dirname, '../../web'), target: 'http://127.0.0.1:' + port});
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  cleanup.push(() => server.close());
  return {
    url: 'http://localhost:' + port, origin: 'http://127.0.0.1:' + server.address().port,
    async configure(peer, inbound, outbound) {
      child.stdin.write("config('" + peer.url + "','" + inbound + "','" + outbound + "',['" + this.origin + "','" + peer.origin + "']).\n");
      assert.equal(await read(), 'ready');
    },
    async rows() { child.stdin.write('stats.\n'); return Number(await read()); }
  };
}

async function until(test, label) {
  for (let i = 0; i < 150; i++) {
    if (await test()) return;
    await delay(50);
  }
  throw Error('Timed out waiting for ' + label);
}
async function tab(context, home, peer, marker, errors) {
  const page = await context.newPage(), frames = [];
  page.setDefaultTimeout(9000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('websocket', ws => ws.on('framereceived', f => frames.push(JSON.parse(f.payload))));
  await page.goto(home.origin + '/studio');
  await page.waitForFunction(() => /Ready/.test(document.querySelector('#terminal-state')?.textContent));
  await page.click('#tab-network');
  assert.equal(await page.getAttribute('#network-seq-actors','aria-pressed'),'true');
  async function query(text) {
    const start = frames.length;
    await page.evaluate(g => { jQuery('.wps-terminal-host').terminal().exec(g); }, text + '.');
    await until(() => {
      const reply = frames.slice(start).find(e => ['success','failure','error','timeout'].includes(e.type));
      if (!reply) return false;
      assert.equal(reply.type, 'success', JSON.stringify(reply));
      return true;
    }, marker + ' answer');
  }
  return {page, home, peer, marker, frames, query, events: () => frames.filter(f => f.type === 'actor_event')};
}

async function checkIO(page, browser) {
  const button = page.locator('#network-seq-io');
  const op = browser ? 'io_request' : 'output';
  const writes = page.locator('.lws-msg[data-kind="' + op + '"]');
  await writes.nth(9).waitFor({state:'attached'});
  const rows = await writes.evaluateAll(items=>items.map(m=>[m.dataset.from,m.dataset.to,m.querySelector('title').textContent]));
  const visible = await writes.locator('text').allTextContents();
  assert.deepEqual(visible.slice(0,10), rows.slice(0,10).map(row=>row[2]));
  const terminal = 'studio:' + new URL(page.url()).origin;
  const [pong,ping] = rows.map(r=>r[0]);
  assert.notEqual(pong.split('@')[1],ping.split('@')[1]);
  for (const actor of [pong,ping]) {
    assert.match(actor, /^a:\d+@http:/);
    const prefix = actor === pong ? 'Pong received ping' : 'Ping received pong';
    assert.deepEqual(rows.filter(r=>r[0]===actor), Array.from({length:5}, (_,i)=>
      [actor, terminal, prefix + ' ' + (i+1) + '.']));
  }
  if (browser) {
    const replies = await page.locator('.lws-msg[data-kind="browser_io_reply"]').evaluateAll(ms=>ms.map(m=>[m.dataset.from,m.dataset.to]));
    assert.deepEqual(replies,rows.map(([from,to])=>[to,from]));
  }
  await button.click();
  await writes.first().waitFor({state:'detached'});
  assert.equal(await page.locator('.lws-msg[data-kind="browser_io_reply"]').count(),0);
  assert.equal(await page.locator('.lws-msg[data-kind="down"]').count(),2);
  await button.click();
  await writes.nth(9).waitFor({state:'attached'});
}

async function checkMatchOutput(page) {
  await page.waitForFunction(()=>/Match\s+complete\s+after\s+5\s+rounds/.test(document.querySelector('#terminal').innerText));
  const output = (await page.locator('#terminal').innerText()).replace(/\s+/g, ' ');
  const expected = Array.from({length:5}, (_,i) =>
    [`Pong received ping ${i+1}.`, `Ping received pong ${i+1}.`]).flat();
  assert.deepEqual(output.match(/(?:Pong received ping|Ping received pong) \d+\./g), expected);
}

async function browserMatches(context, a, b, source, errors) {
  const fs = require('node:fs');
  const web = path.resolve(__dirname, '../../web');
  const pair = text => text.replaceAll('https://n3.elfenbenstornet.se', a.url)
    .replaceAll('https://n4.elfenbenstornet.se', b.url);
  await context.route(a.origin + '/vendor/swi-wasm-node.js', route =>
    route.fulfill({path:path.join(process.env.SWI_WASM_ROOT, 'web/vendor/swi-wasm-node.js')}));
  await context.route(a.origin + '/vendor/studio/js/components/terminal.js', route =>
    route.fulfill({contentType:'application/javascript', body:pair(fs.readFileSync(path.join(web,'vendor/studio/js/components/terminal.js'),'utf8'))}));
  await context.route(a.origin + '/wasm/*', route =>
    route.fulfill({path:path.join(web,'../.trinity/browser-runtime/current/web/wasm',path.basename(route.request().url()))}));
  const tabs = [];
  for (let i=0; i<2; i++) {
    const page = await context.newPage(), frames = [], requests = [];
    page.setDefaultTimeout(12000);
    page.on('pageerror', e => errors.push(e.message));

    page.on('websocket', ws => {
      assert([a.url,b.url].includes(new URL(ws.url()).origin.replace('ws:', 'http:')));
      ws.on('framereceived', f => frames.push(JSON.parse(f.payload)));
      ws.on('framesent', f => requests.push(JSON.parse(f.payload)));
    });
    await page.goto(a.origin+'/studio?node=swi-wasm');
    await page.waitForFunction(() => /Ready/.test(document.querySelector('#terminal-state')?.textContent));
    await page.evaluate(text => document.querySelector('.source-pane .CodeMirror').CodeMirror.setValue(text), source);
    await page.click('#tab-network');
    assert.equal(await page.getAttribute('#network-seq-actors','aria-pressed'),'true');
    await page.click('#terminal-queries');
    await page.locator('#query-menu [role=menuitem]').filter({hasText:'distributed_ping_pong.'}).waitFor();
    tabs.push({page,frames,requests});
  }
  await Promise.all(tabs.map(t=>t.page.locator('#query-menu [role=menuitem]').filter({hasText:'distributed_ping_pong.'}).click()));
  for (const t of tabs) {
    try {
      await t.page.waitForFunction(()=>document.querySelectorAll('.lws-msg[data-kind="down"]').length===2);
    } catch (e) {
      console.error(await t.page.locator('#terminal').innerText(), t.requests.map(m=>m.command),t.frames.map(m=>m.type));
      throw e;
    }
    const events = t.frames.filter(f=>f.type==='browser_actor_event');

    const labels = await t.page.locator('.lws-msg title').allTextContents();

    const rounds = Array.from({length:5},(_,i)=>[`ping(${i+1})`,`pong(${i+1})`]).flat();
    assert.deepEqual(labels.filter(x=>/^p(ing|ong)\(/.test(x)),rounds);
    assert.equal(events.filter(e=>e.kind==='spawn').length,2);
    assert.equal(events.filter(e=>e.kind==='exited').length,2);
    assert.equal(events.filter(e=>e.kind==='send').length,10);
    await checkMatchOutput(t.page);
    await checkIO(t.page, true);
    const spawns = t.requests.filter(m=>m.command==='spawn');
    assert.equal(spawns.length, 2);
    t.trace = spawns[0].browser_trace;
    assert(t.trace && t.trace.secret.length === 64 && spawns[1].browser_trace.secret === t.trace.secret);
    assert(events.every(e=>e.session===t.trace.root));
    assert(!JSON.stringify(t.frames).includes(t.trace.secret));
    const ping = events.find(e => e.kind === 'spawn' && e.to_node === b.url);
    const pong = events.find(e => e.kind === 'spawn' && e.to_node === a.url);
    assert(ping && pong && ping.from === String(t.trace.root) && pong.from === ping.from);
    for (const [i, label] of rounds.entries()) {
      const [from, to] = i % 2 ? [pong, ping] : [ping, pong];
      assert(events.some(e => e.text === label && e.from_node === from.to_node &&
        e.from === from.to && e.to_node === to.to_node && e.to === to.to));
    }
    t.players = events.filter(e=>e.kind==='spawn').map(e=>e.to);
    assert.equal(await t.page.locator('.lws-end').count(),2);
    assert(labels.indexOf('pong(5)') < labels.indexOf('down(true)'));
    if (process.env.BROWSER_MATCH_SCREENSHOT && t === tabs[0]) {
      await t.page.setViewportSize({width:1600,height:1200});
      for(let i=0;i<5;i++) await t.page.locator('#right-divider').press('Shift+ArrowLeft');
      await t.page.locator('.wps-network-stage').screenshot({path:process.env.BROWSER_MATCH_SCREENSHOT});
    }
  }
  for (const t of tabs) {
    await t.page.click('#network-seq-nodes');
    await t.page.waitForSelector('.lws-msg[data-kind="spawned"]');
    const operations = await t.page.locator('.lws-msg title').allTextContents();
    if (process.env.BROWSER_NODES_SCREENSHOT && t === tabs[0]) {
      await t.page.locator('.wps-network-stage').screenshot({path:process.env.BROWSER_NODES_SCREENSHOT});
    }
    const headings = await t.page.locator('.lws-col .lws-name').allTextContents();
    assert.equal(headings.length, 4);
    assert(headings[0].includes('Studio') && headings[1].includes('SWI-WASM'));
    assert(operations.includes('toplevel_call') && operations.includes('success'));
    assert(operations.filter(x=>x==='spawn').length===2);
    assert(!operations.some(x=>x.includes('ping(') || x.includes('trace') || x.includes(t.trace.secret)));
    await t.page.click('#network-seq-actors');
    await t.page.waitForFunction(()=>[...document.querySelectorAll('.lws-msg title')].some(l=>l.textContent==='pong(5)'));
    assert.equal(await t.page.locator('.lws-msg[data-kind="send"]').count(), 11);
  }
  assert(tabs[0].trace.secret !== tabs[1].trace.secret);
  for(const [i,t] of tabs.entries()) {
    const diagram = await t.page.locator('.wps-network-stage').textContent();
    for(const pid of tabs[1-i].players) assert(!diagram.includes(pid) && !JSON.stringify(t.frames).includes(pid));
  }
  console.log('PASS two concurrent SWI-WASM tabs playing five rounds');
  // A directly addressed actor still receives a message across the tab
  // boundary. Neither end may disclose it via the event subscription.
  const [sender, receiver] = tabs;
  const query = (t, goal) => t.page.evaluate(g => {
    jQuery('.wps-terminal-host').terminal().exec(g + '.');
  }, goal);
  const recent = t => t.frames.slice(t.start).filter(f => f.type === 'browser_actor_event');
  for (const t of tabs) t.start = t.frames.length;
  await query(receiver, "spawn(receive({between_tabs -> true}),R,[node('" + b.url + "'),monitor(true)]),receive({down(R,_,true) -> writeln(delivered)})");
  await until(() => recent(receiver).some(e=>e.kind==='spawn'), 'recipient spawn');
  const target = recent(receiver).find(e=>e.kind==='spawn').to;
  await query(sender, "spawn(send(" + target + "@'" + b.url + "',between_tabs),S,[node('" + a.url + "'),monitor(true)]),receive({down(S,_,true) -> true})");
  await receiver.page.waitForFunction(()=>document.querySelector('#terminal').innerText.includes('delivered'));
  for (const t of tabs) {
    await until(()=>recent(t).some(e=>e.kind==='exited' && e.text==='true'), 'probe exit');
    assert(!JSON.stringify(recent(t)).includes('between_tabs'));
    assert(!(await t.page.locator('.wps-network-stage').textContent()).includes('between_tabs'));
  }
  console.log('PASS browser cross-tab delivery without trace disclosure');
  // Reload the program on the same page. Its new worker must not reuse
  // a retired shell's subscription even when the sockets stay open.
  const before = sender.requests.length;
  await sender.page.evaluate(text => document.querySelector('.source-pane .CodeMirror').CodeMirror.setValue(text),
    source + '\n% fresh shell\n');
  await query(sender, 'distributed_ping_pong');
  await until(() => sender.requests.slice(before).some(m => m.command === 'spawn'), 'new browser spawn');
  const next = sender.requests.slice(before).find(m => m.command === 'spawn').browser_trace;
  assert(next && next.secret !== sender.trace.secret && next.root !== sender.trace.root);
  await until(() => recent(sender).filter(e => e.session === next.root && e.kind === 'exited').length === 2, 'new match exits');
  assert(!JSON.stringify(receiver.frames).includes(next.secret));
  console.log('PASS browser toplevel replacement with fresh credentials');
  await Promise.all(tabs.map(t=>t.page.close()));
}

async function main() {
  assert(process.env.SWI_NODE_ROOT, 'Set SWI_NODE_ROOT to the native checkout');
  const cleanup = [], errors = [];
  try {
    const [a,b] = await Promise.all([start(cleanup),start(cleanup)]);
    const x = randomBytes(32).toString('hex'), y = randomBytes(32).toString('hex');
    await Promise.all([a.configure(b,x,y),b.configure(a,y,x)]);
    const browser = await chromium.launch({channel:'chrome'});
    cleanup.push(() => browser.close());
    const context = await browser.newContext();
    await context.addInitScript(() => localStorage.setItem('wps.welcomeDismissed','1'));
    await context.route('**/*', route =>
      [a.origin,b.origin].includes(new URL(route.request().url()).origin) ? route.continue() : route.abort());
    const tabs = [];
    for (const [i, marker] of ['alpha_ping','beta_ping','gamma_ping','delta_ping'].entries()) {
      tabs.push(await tab(context, i < 2 ? a : b, i < 2 ? b : a, marker, errors));
    }
    await Promise.all(tabs.map(t => t.query(
      "self(Me),spawn(receive({go -> (send(Me," + t.marker + "),receive({cross_only -> send(Me,ack)}))})," +
      "Child,[node('" + t.peer.url + "'),monitor(true)]),send(Child,go),receive({" + t.marker + " -> true})")));
    for (const t of tabs) {
      const root = String(t.frames.find(f => f.type === 'spawned').pid);
      t.root = root;
      const spawn = t.events().find(e => e.kind === 'spawn' && e.from === root);
      assert(spawn && spawn.from_node === t.home.url && spawn.to_node === t.peer.url);
      t.child = spawn.to;
      assert(t.events().some(e => e.from === root && e.to === t.child && e.text === 'go'));
      assert(t.events().some(e => e.from === t.child && e.to === root && e.text === t.marker));
      await t.page.waitForSelector('.lws-msg[data-kind="send"]');
      const labels = await t.page.locator('.lws-grp').evaluateAll(gs => gs.map(g => g.dataset.node));
      assert.deepEqual(labels.sort(), [a.url,b.url].sort());
      assert((await t.page.locator('.wps-network-stage').textContent()).includes(t.marker));
    }
    console.log('PASS four concurrent Studio sessions, two origins, remote spawn and bidirectional arrows');
    // Both pairs share a transport. Send to the other session's remote actor.
    // The destination acknowledges the delivery to its own toplevel.
    await Promise.all(tabs.map((t,i) => t.query("send(" + tabs[i ^ 1].child + "@'" + t.peer.url + "',cross_only)")));
    await Promise.all(tabs.map(t => t.query('receive({ack -> true})')));
    for (const t of tabs) {
      await until(() => t.events().some(e => e.kind === 'down' && e.from === t.child), 'monitor down');
      assert(t.events().some(e => e.kind === 'exited' && e.from === t.child));
      assert(!JSON.stringify(t.events()).includes('cross_only'));
      assert(!(await t.page.locator('.wps-network-stage').textContent()).includes('cross_only'));
    }
    console.log('PASS cross-session delivery with no trace on either end, exit and monitor down');
    // Exercise different roots whose home nodes are opposite ends of the link.
    await Promise.all(tabs.map((t,i) => t.query("send(" + tabs[i ^ 2].root + "@'" + t.peer.url + "',opposite_probe)")));
    await Promise.all(tabs.map(t => t.query('receive({opposite_probe -> true})')));
    for (const t of tabs) {
      assert(!JSON.stringify(t.events()).includes('opposite_probe'));
      await t.page.waitForSelector('.lws-msg[data-kind="down"]');
      const kinds = await t.page.locator('.lws-msg,.lws-end').evaluateAll(gs => gs.map(g => g.dataset.kind || 'exited'));
      assert.deepEqual(kinds, ['spawn','send','send','send','exited','down']);
    }
    const left = tabs[0];
    if (process.env.STUDIO_SEQUENCE_SCREENSHOT) {
      await left.page.locator('.wps-network-stage').screenshot({path: process.env.STUDIO_SEQUENCE_SCREENSHOT});
    }

    await left.query("self(Home),spawn((self(Parent),spawn(send(Parent,back_reply),Back,[node('" + a.url +
      "')]),receive({back_reply -> send(Home,roundtrip)})),Remote,[node('" + b.url + "')]),receive({roundtrip -> true})");
    await left.page.waitForFunction(() => [...document.querySelectorAll('.lws-msg title')].some(t => t.textContent === 'back_reply'));
    const back = left.events().find(e => e.text === 'back_reply');
    assert(back.from_node === a.url && back.to_node === b.url && back.from !== left.root);
    for (const t of tabs) {
      const diagram = await t.page.locator('.wps-network-stage').textContent();
      const raw = JSON.stringify(t.frames);
      for (const other of tabs.filter(o => t !== o)) {
        assert(!raw.includes(other.marker) && !diagram.includes(other.marker));
      }
      assert(t.events().every(e => e.session === t.root && !e.key && !e.actor_trace));
      assert(!raw.includes('peer_actor_event') && !raw.includes(x) && !raw.includes(y));
      if (t !== left) assert(!raw.includes('back_reply'));
    }
    console.log('PASS return spawn, isolated raw frames and rendered diagrams');
    await left.query("spawn(receive({never -> true}),Waiting,[node('" + b.url + "')])");
    await left.page.click('#terminal-restart');
    await left.page.click('#confirm-action');
    await left.page.waitForFunction(() => !document.querySelector('.lws-msg'));
    await left.query("self(New),spawn(send(New,replaced),P,[node('" + b.url + "')]),receive({replaced -> true})");
    assert(left.events().some(e => e.text === 'replaced' && e.session !== left.root));
    assert(!JSON.stringify(tabs[1].frames).includes('replaced'));
    // Run the actual Studio example in both directions with loopback peers.
    const source = require('node:fs').readFileSync(path.join(__dirname,
      '../../examples/actors/26 distributed-ping-pong.pl'), 'utf8')
      .replaceAll('https://n3.elfenbenstornet.se', a.url)
      .replaceAll('https://n4.elfenbenstornet.se', b.url);
    for (const t of [tabs[0], tabs[2]]) {
      const start = t.frames.length;
      await t.page.evaluate(text => document.querySelector('.source-pane .CodeMirror').CodeMirror.setValue(text), source);
      await t.page.click('#terminal-queries');
      await t.page.locator('#query-menu [role=menuitem]').filter({hasText: 'distributed_ping_pong.'}).click();
      await until(() => t.frames.slice(start).some(f => ['success','failure','error','timeout'].includes(f.type)), 'example answer');
      const frames = t.frames.slice(start);
      assert(frames.some(f => f.type === 'success'), JSON.stringify(frames));
      const events = frames.filter(f => f.type === 'actor_event');
      const players = events.filter(e => e.kind === 'spawn');
      assert.equal(players.length, 2, JSON.stringify(events));
      const ping = players.find(e => e.to_node === t.home.url);
      const pong = players.find(e => e.to_node === t.peer.url);
      assert.equal(ping.from, pong.from);
      const labels = [];
      for (let n = 1; n <= 5; n++) {
        for (const [from, to, label] of [[ping, pong, `ping(${n})`], [pong, ping, `pong(${n})`]]) {
          labels.push(label);
          assert(events.some(e => e.kind === 'send' && e.text === label &&
            e.from === from.to && e.from_node === from.to_node &&
            e.to === to.to && e.to_node === to.to_node), JSON.stringify(events));
        }
      }
      await until(() => t.frames.slice(start).filter(e => e.type === 'actor_event' && e.kind === 'down').length === 2, 'both monitors');
      await t.page.waitForFunction(() => [...document.querySelectorAll('.lws-msg title')].some(title => title.textContent === 'pong(5)'));
      const arrows = await t.page.locator('.lws-msg title').allTextContents();
      assert.deepEqual(arrows.filter(label => /^p(ing|ong)\(/.test(label)), labels);
      await checkMatchOutput(t.page);
      await checkIO(t.page, false);
    }
    console.log('PASS example 26 from the query menu in both directions');
    // Explicit node(Home) still traverses the distribution socket.
    // Ping on the peer sends its own PID to Pong on the home node.
    const players = require('node:fs').readFileSync(path.join(__dirname,
      '../../examples/actors/06 ping-pong.pl'), 'utf8').split('\nping_pong :-')[0];
    for (const t of [tabs[1], tabs[3]]) {
      const explicit = players + `
ping_pong_remote :-
    spawn(pong, P, [node('${t.home.url}'), src_predicates([pong/0]), monitor(true)]),
    spawn(ping(4, P), Q, [node('${t.peer.url}'), src_predicates([ping/2]), monitor(true)]),
    receive({down(P, _, true) -> true}),
    receive({down(Q, _, true) -> true}).
`;
      await t.page.evaluate(text => document.querySelector('.source-pane .CodeMirror').CodeMirror.setValue(text), explicit);
      const start = t.frames.length;
      await t.query('ping_pong_remote');
      const events = t.frames.slice(start).filter(e=>e.type === 'actor_event' && e.kind !== 'registered');
      const root = events.find(e=>e.kind==='spawn').session;
      const match = events.filter(e=>e.session===root);
      assert.equal(match.filter(e=>e.kind==='spawn').length,2);
      assert.equal(match.filter(e=>e.kind==='send').length,9);
      assert.equal(match.filter(e=>e.kind==='exited').length,2);
      assert.equal(match.filter(e=>e.kind==='down').length,2);
      await t.page.waitForFunction(()=>document.querySelectorAll('.lws-msg[data-kind="down"]').length===2);
      const arrows = await t.page.locator('.lws-msg title').allTextContents();
      assert.equal(arrows.filter(x=>x==='ping(pid@:' + new URL(t.peer.url).port + ')').length,4);
      if (process.env.SELF_MATCH_SCREENSHOT && t === tabs[1]) {
        await t.page.setViewportSize({width:1600,height:1200});
        for (let i=0;i<4;i++) await t.page.locator('#right-divider').press('Shift+ArrowLeft');
        await t.page.locator('.wps-network-stage').screenshot({path:process.env.SELF_MATCH_SCREENSHOT});
      }
      assert.equal(arrows.filter(x=>x==='pong').length,4);
      assert(arrows.includes('finished'));
    }
    console.log('PASS explicit self URL, both spawns, four rounds, finished and two down events');
    if (process.env.SWI_WASM_ROOT) await browserMatches(context, a, b, source, errors);
    await context.close();
    await until(async () => (await a.rows()) === 0 && (await b.rows()) === 0, 'trace cleanup');
    assert.deepEqual(errors, []);
    console.log('PASS session replacement and zero trace rows on both nodes after disconnect');
  } finally { for (const stop of cleanup.reverse()) await stop(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
