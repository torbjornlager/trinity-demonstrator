'use strict';
// Run with NODE_PATH pointing to Playwright and SWI_NODE_ROOT set to the native checkout.
// Two tabs share a browser context and origin. Check frames before UI filtering.
const assert = require('node:assert/strict');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {chromium} = require('playwright');
const {createServer} = require('../../tools/serve-studio.cjs');

async function main() {
  const root = process.env.SWI_NODE_ROOT;
  assert(root, 'Set SWI_NODE_ROOT to the native checkout');
  // Bind a fresh socket before pointing the browser at it. Never reuse a running node.
  const goal = "use_module(prolog/web_prolog/node),use_module(library(socket))," +
    "tcp_socket(S),tcp_bind(S,ip(127,0,0,1):Port),tcp_listen(S,128)," +
    "node(Port,[tcp_socket(S),profile(actor),auth(open)]),writeln(Port),flush_output,thread_get_message(stop)";
  const child = spawn('swipl', ['-f', 'none', '-q', '-g', goal, '-t', 'halt'], {
    cwd: root, stdio: ['ignore', 'pipe', 'inherit'], env: {PATH: process.env.PATH}
  });
  try {
    const port = await Promise.race([once(child.stdout,'data').then(([b]) => Number(b.toString().trim())),
      once(child,'exit').then(() => { throw Error('local node failed to start'); })]);
    assert(Number.isInteger(port) && port > 0);
    await exercise(port);
  } finally { child.kill(); }
}

async function exercise(port) {
  const target = 'http://127.0.0.1:' + port;
  const server = createServer({webRoot: path.join(__dirname, '../../web'), target});
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  let browser;
  try {
    browser = await chromium.launch({channel: 'chrome'});
    const context = await browser.newContext();
    await context.addInitScript(() => localStorage.setItem('wps.welcomeDismissed', '1'));
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === origin) return route.continue();
      if (url.pathname === '/call') return route.fulfill({headers: {'Access-Control-Allow-Origin': '*'}, json: {data: []}});
      return route.abort();
    });
    const errors = [];
    async function tab(marker) {
      const page = await context.newPage(), frames = [];
      page.setDefaultTimeout(9000);
      page.on('pageerror', e => errors.push(e.message));
      page.on('websocket', ws => ws.on('framereceived', f => frames.push(JSON.parse(f.payload))));
      await page.goto(origin + '/studio');
      await page.waitForFunction(() => /Ready/.test(document.querySelector('#terminal-state')?.textContent));
      await page.click('#tab-network');
      await page.click('#network-seq-actors');
      return {page, frames, marker};
    }
    const tabs = await Promise.all(['alpha_ping', 'beta_ping'].map(tab));
    const query = (page, goal) => page.evaluate(g => { jQuery('.wps-terminal-host').terminal().exec(g); }, goal);
    await Promise.all(tabs.map(({page, marker}) => query(page,
      'self(Me),spawn(receive({go -> send(Me,' + marker + ')}),Child,[monitor(true)]),send(Child,go),receive({' + marker + ' -> true}).')));
    for (const {page, frames, marker} of tabs) {
      await page.waitForFunction(key => [...document.querySelectorAll('.lws-msg title')].some(t => t.textContent === key), marker);
      await page.waitForSelector('.lws-msg[data-kind="down"]');
      const root = String(frames.find(f => f.type === 'spawned').pid);
      const events = frames.filter(f => f.type === 'actor_event');
      assert(events.every(e => e.session === root));
      const child = events.find(e => e.kind === 'spawn' && e.from === root).to;
      assert(events.some(e => e.from === child && e.to === root && e.text === marker));
      assert(events.some(e => e.from === root && e.to === child && e.text === 'go'));
      assert(events.some(e => e.kind === 'exited' && e.from === child));
      const other = tabs.find(t => t.marker !== marker);
      assert(!JSON.stringify(frames).includes(other.marker));
      assert(!(await page.locator('.wps-network-stage').textContent()).includes(other.marker));
      assert.equal(await page.locator('.lws-col[data-ep^="a:"]').count(), 2);
      await page.click('#network-seq-nodes');
      await page.waitForSelector('.lws-msg[data-kind="success"]');
      assert.equal(await page.locator('.lws-msg[data-kind="send"]').count(), 0);
      await page.click('#network-seq-actors');
      await page.waitForSelector('.lws-msg[data-kind="send"]');
    }
    const [left, right] = tabs;
    if (process.env.STUDIO_SEQUENCE_SCREENSHOT) {
      await left.page.locator('.wps-network-stage').screenshot({path: process.env.STUDIO_SEQUENCE_SCREENSHOT});
    }
    await query(left.page, 'self(Root),spawn((self(Parent),spawn(send(Parent,nested_ping),_),receive({nested_ping -> send(Root,finished)})),_),receive({finished -> true}).');
    await left.page.waitForFunction(() => [...document.querySelectorAll('.lws-msg title')].some(t => t.textContent === 'nested_ping'));
    const nested = left.frames.find(e => e.type === 'actor_event' && e.text === 'nested_ping');
    assert(nested && nested.from !== nested.session && nested.to !== nested.session && nested.from !== nested.to);
    assert(!JSON.stringify(right.frames).includes('nested_ping'));
    await left.page.click('#terminal-restart');
    await left.page.click('#confirm-action');
    await left.page.waitForFunction(() => !document.querySelector('.lws-msg'));
    await query(left.page, 'self(Next),send(Next,replacement).');
    await left.page.waitForFunction(() => [...document.querySelectorAll('.lws-msg title')].some(t => t.textContent === 'replacement'));
    assert(!(await left.page.locator('.wps-network-stage').textContent()).includes('alpha_ping'));
    assert(!JSON.stringify(right.frames).includes('replacement'));
    assert.deepEqual(errors, []);
    console.log('PASS two Studio tabs, isolated actor frames and diagrams, spawn, sends, exit, down, nested actors, session replacement and Nodes/Actors switching');
  } finally { if (browser) await browser.close(); server.close(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
