'use strict';
// Two fresh, mutually authenticated native processes. No deployed endpoints or credentials.
// SWI_NODE_ROOT=/path/to/swi-prolog-node node tests/wasm/studio_distributed_actors.cjs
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
  'writeln(Port)', 'flush_output', 'read(config(Peer,In,Out))',
  'node(Port,[tcp_socket(S),profile(actor),sandbox(blacklist),auth(open),actor_trace_peer(Peer),' +
    'bearer_token(Peer,In,[execute,internal_transport]),peer_transport_tokens([Peer-Out])])',
  'writeln(ready)', 'flush_output',
  // Private fixture control on stdin only. Return counts, never keys.
  'repeat', 'read(stats)',
  'findall(1,(node_session_events:member_of(_,_,_);node_session_events:home(_,_,_);' +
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
      child.stdin.write("config('" + peer.url + "','" + inbound + "','" + outbound + "').\n");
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
  await page.click('#network-seq-actors');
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
    }
    console.log('PASS example 26 from the query menu in both directions');
    await context.close();
    await until(async () => (await a.rows()) === 0 && (await b.rows()) === 0, 'trace cleanup');
    assert.deepEqual(errors, []);
    console.log('PASS session replacement and zero trace rows on both nodes after disconnect');
  } finally { for (const stop of cleanup.reverse()) await stop(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
