'use strict';
// The local Prolog Web, slice 1 (docs/LOCAL_WEB_PLAN.md), in real Chrome
// against real native nodes on this machine. It starts the home node
// (Deployment/start_local_web.pl) and one more node that asks to be listed by
// it, then checks that:
//   - the hub page shows a network with the hub alone, in place of the globe;
//   - the page's Add your node form lists the other node, which then joins the
//     network with a spoke to the hub, and a node's details open on a click;
//   - the local hub refuses an address that is not on this machine;
//   - the Studio served by the home node runs on the browser node, and its node
//     menu lists the local hub and the other node;
//   - the same page, asking a hub that is not local, shows the globe.
//
// Run it with the environment the test tiers use (tools/setup_swi.py --shell)
// and Playwright, for example from eclipse-node:
//   NODE_PATH=~/eclipse-node/node_modules node tests/wasm/local_web_browser.cjs
//   LOCAL_WEB_PORT=3096 CHROME_PATH=... SWIPL=... node ...
// The home node uses LOCAL_WEB_PORT (3096) and the other node the next port.
const path = require('node:path');
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {chromium} = require('playwright');

const root = path.join(__dirname, '../..');
const chrome = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const swipl = process.env.SWIPL || 'swipl';
const HOME = Number(process.env.LOCAL_WEB_PORT || 3096);
const OTHER = HOME + 1;
const home = 'http://localhost:' + HOME;
const other = 'http://localhost:' + OTHER;
const rows = [];
const children = [];

function row(text) { rows.push(text); console.log('  ok  ' + text); }

function start(script, env) {
  const child = spawn(swipl, [path.join(root, 'Deployment', script)], {
    cwd: root, env: Object.assign({}, process.env, {WP_DRAIN_GRACE_SECONDS: '0'}, env), stdio: ['ignore', 'pipe', 'pipe']});
  let log = '';
  child.stdout.on('data', d => { log += d; });
  child.stderr.on('data', d => { log += d; });
  child.log = () => log;
  children.push(child);
  return child;
}

async function up(url, child) {
  for (let i = 0; i < 240; i++) {
    if (child.exitCode !== null) throw new Error(url + ' exited:\n' + child.log());
    try { if ((await fetch(url + '/healthz')).ok) return; } catch (e) { /* not yet */ }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error(url + ' did not start:\n' + child.log());
}

async function free(port) {
  try { await fetch('http://localhost:' + port + '/healthz'); } catch (e) { return; }
  throw new Error('port ' + port + ' is in use; set LOCAL_WEB_PORT');
}

async function main() {
  await free(HOME);
  await free(OTHER);
  const hubNode = start('start_local_web.pl', {WP_PORT: String(HOME)});
  const otherNode = start('start_node.pl', {WP_PORT: String(OTHER), WP_PUBLIC_URL: other, WP_PROFILE: 'isobase',
    WP_AUTH: 'open', WP_ACK_PUBLIC: 'yes', WP_DISCOVERY_HUBS: home, WP_DESCRIPTION: 'A node that asks the local hub to list it.'});
  await up(home, hubNode);
  await up(other, otherNode);

  const browser = await chromium.launch({headless: true, executablePath: chrome});
  const context = await browser.newContext({viewport: {width: 1400, height: 900}});
  await context.addInitScript(() => localStorage.setItem('wps.welcomeDismissed', '1'));
  const errors = [];
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(String(e)));

  // The hub alone, as a network.
  await page.goto(home + '/discovery-hub');
  await page.waitForFunction(() => document.querySelector('#network .net-node.hub') &&
    /live/.test(document.getElementById('hub-label').textContent));
  const first = await page.evaluate(() => ({
    local: document.body.classList.contains('local-web'),
    globe: getComputedStyle(document.getElementById('globe')).display,
    brand: document.getElementById('brand-name').textContent,
    pane: document.getElementById('right-title').textContent,
    nodes: [...document.querySelectorAll('#network .net-node')].map(g => g.getAttribute('aria-label')),
    spokes: document.querySelectorAll('#network .net-spoke').length,
    empty: [...document.querySelectorAll('#network .net-empty')].map(t => t.textContent).join(' '),
    pill: document.getElementById('hub-label').textContent,
    snippet: document.getElementById('optin-snippet').textContent
  }));
  assert.deepEqual([first.local, first.globe, first.brand, first.pane, first.spokes, first.pill],
    [true, 'none', 'Local Prolog Web', 'Network', 0, 'local hub · live']);
  assert.deepEqual(first.nodes, ['n0 · hub, up, RELATION, localhost:' + HOME]);
  assert.match(first.empty, /^No other nodes yet/);
  assert.equal(first.snippet, '"discovery_hubs": ["' + home + '"]');
  row('the hub page on a local hub: a network with the hub alone, in place of the globe');

  // Add your node: the other node joins the network.
  await page.click('#open-addnode');
  await page.fill('#nominate-url', other);
  await page.click('#nominate-go');
  await page.waitForFunction(() => /Listed as/.test(document.getElementById('nominate-result').textContent));
  const id = 'localhost:' + OTHER;
  await page.waitForFunction(n => document.querySelectorAll('#network .net-node').length === 2 &&
    document.querySelector('#network .net-node[data-key="node:' + n + '"]'), id, {timeout: 30000});
  assert.equal(await page.locator('#network .net-spoke').count(), 1);
  await page.click('#network .net-node:not(.hub)');
  await page.waitForSelector('#info:not([hidden])');
  assert.deepEqual([await page.textContent('#info .place'), await page.locator('#network .net-node.sel').getAttribute('data-key')],
    [other, 'node:' + id]);
  await page.click('#info .x');
  await page.waitForSelector('#info[hidden]', {state: 'attached'});
  row('Add your node lists a node on this machine; it joins the network with a spoke, and a click shows it');

  // Only this machine: an address elsewhere is refused, with the local hub's reason.
  await page.fill('#nominate-url', 'https://93.184.216.34');
  await page.click('#nominate-go');
  await page.waitForFunction(() => /this machine only/.test(document.getElementById('nominate-result').textContent));
  row('the local hub refuses an address that is not on this machine');

  // The Studio on the home node: the browser node, and the local hub's nodes.
  const studio = await context.newPage();
  studio.on('pageerror', e => errors.push(String(e)));
  await studio.goto(home + '/studio');
  await studio.waitForFunction(() => document.querySelector('#node-menu') && /SWI-WASM/.test(document.querySelector('#node-menu').textContent),
    null, {timeout: 60000});
  await studio.click('#node-menu');
  await studio.waitForFunction(n => [...document.querySelectorAll('#node-menu-list a')].some(a => a.textContent.trim() === n), id);
  const menu = await studio.$$eval('#node-menu-list .wps-menu-title, #node-menu-list a', els =>
    els.map(e => e.textContent.trim() + (e.getAttribute('href') ? ' ' + e.getAttribute('href') : '')));
  assert.deepEqual(menu.slice(0, 5), ['Browser node', 'SWI-WASM ?node=swi-wasm', 'Local nodes',
    'Local hub ' + home + '/discovery-hub', id + ' ' + other + '/studio']);
  row('the Studio on the home node runs on the browser node and lists the local hub\'s nodes');

  // Asking a hub that is not local: the globe.
  const elsewhere = await context.newPage();
  elsewhere.on('pageerror', e => errors.push(String(e)));
  await elsewhere.goto(other + '/discovery-hub?hub=http://localhost:' + (OTHER + 1));
  await elsewhere.waitForFunction(() => /snapshot|unreachable/.test(document.getElementById('hub-label').textContent), null, {timeout: 30000});
  assert.deepEqual(await elsewhere.evaluate(() => [document.body.classList.contains('local-web'),
    document.getElementById('network').hasAttribute('hidden'), getComputedStyle(document.getElementById('globe')).display,
    document.getElementById('brand-name').textContent]), [false, true, 'block', 'Discovery Hub']);
  row('a hub that is not local: the globe, as before');

  assert.deepEqual(errors, []);
  await browser.close();
  console.log('Local Prolog Web in Chrome: ' + rows.length + ' checks passed');
}

main().catch(error => {
  console.error(error);
  for (const child of children) if (child.exitCode !== null && child.exitCode !== 0) console.error(child.log());
  process.exitCode = 1;
}).finally(() => {
  for (const child of children) if (child.exitCode === null) child.kill('SIGTERM');
});
