'use strict';
// The local Prolog Web, slices 1 and 2 (docs/LOCAL_WEB_PLAN.md), in real
// Chrome against real native nodes on this machine. It starts the home node
// (Deployment/start_local_web.pl) and one more node that asks to be listed by
// it, then checks that:
//   - the hub page shows a network with the hub alone, in place of the globe;
//   - the page's Add your node form lists the other node, which then joins the
//     network with a spoke to the hub, and a node's details open on a click;
//   - the local hub refuses an address that is not on this machine;
//   - the Studio served by the home node runs on the browser node, and its node
//     menu lists the local hub and the other node;
//   - the same page, asking a hub that is not local, shows the globe;
// and, for the launcher (slice 2), that:
//   - the admin link's token opens the panel, and leaves the address bar;
//   - a node started from the panel registers under its name and appears;
//   - the Studio it serves runs on it and lists the local hub's nodes;
//   - a killed process shows as down at once, and Start brings it back;
//   - its log is shown, and Remove takes it out of the network;
//   - an admin request without the token, from another Origin, for another
//     Host, or that is no POST, is refused;
//   - without the token the panel only says where the admin link is.
//
// Run it with the environment the test tiers use (tools/setup_swi.py --shell)
// and Playwright, for example from eclipse-node:
//   NODE_PATH=~/eclipse-node/node_modules node tests/wasm/local_web_browser.cjs
//   LOCAL_WEB_PORT=3096 CHROME_PATH=... SWIPL=... node ...
// The home node uses LOCAL_WEB_PORT (3096), the other node the next port, and
// the launcher the two after that. The launcher's folder is a temporary one.
const fs = require('node:fs');
const os = require('node:os');
const http = require('node:http');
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
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'local-web-'));
const rows = [];
const children = [];
let browser = null;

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
  for (const port of [HOME, OTHER, OTHER + 1, OTHER + 2]) await free(port);
  const hubNode = start('start_local_web.pl', {WP_PORT: String(HOME), WP_LOCAL_WEB_DIR: folder,
    WP_LOCAL_WEB_PORTS: (OTHER + 1) + '-' + (OTHER + 2)});
  const otherNode = start('start_node.pl', {WP_PORT: String(OTHER), WP_PUBLIC_URL: other, WP_PROFILE: 'isobase',
    WP_AUTH: 'open', WP_ACK_PUBLIC: 'yes', WP_DISCOVERY_HUBS: home, WP_DESCRIPTION: 'A node that asks the local hub to list it.'});
  await up(home, hubNode);
  await up(other, otherNode);

  browser = await chromium.launch({headless: true, executablePath: chrome});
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

  await launcher(context, errors);

  assert.deepEqual(errors, []);
  await browser.close();
  console.log('Local Prolog Web in Chrome: ' + rows.length + ' checks passed');
}

// A raw admin request, with the headers a test needs to get wrong.
function adminRequest(headers, method = 'POST', body = '{}') {
  return new Promise((resolve, reject) => {
    const req = http.request({host: '127.0.0.1', port: HOME, path: '/local-web/admin/status', method, headers}, res => {
      let text = '';
      res.on('data', d => { text += d; });
      res.on('end', () => resolve({status: res.statusCode, body: text ? JSON.parse(text) : null}));
    });
    req.on('error', reject);
    if (method === 'POST') req.end(body); else req.end();
  });
}

async function launcher(context, errors) {
  const token = fs.readFileSync(path.join(folder, 'admin-token'), 'utf8').trim();
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(home + '/discovery-hub?token=' + token);
  await page.waitForSelector('#launch-form:not([hidden])');
  assert.equal(page.url(), home + '/discovery-hub', 'the token leaves the address bar');
  assert.equal(await page.getAttribute('#ln-port', 'placeholder'), String(OTHER + 1));
  row('the admin link opens the launcher\'s panel, and the token leaves the address bar');

  // Start alpha from the panel.
  await page.fill('#ln-name', 'alpha');
  await page.selectOption('#ln-profile', 'isotope');
  await page.fill('#ln-desc', 'Started from the panel');
  await page.click('#ln-go');
  await page.waitForFunction(() => /Starting alpha/.test(document.getElementById('launch-result').textContent));
  const state = name => page.evaluate(n => ((document.querySelector('.ln-row[data-name="' + n + '"] .ln-state') || {}).textContent || ''), name);
  const netLabel = key => page.evaluate(k => { const g = document.querySelector('#network .net-node[data-key="' + k + '"]'); return g ? g.getAttribute('aria-label') : ''; }, key);
  await page.waitForFunction(() => /^running$/.test((document.querySelector('.ln-row[data-name="alpha"] .ln-state') || {}).textContent || ''),
    null, {timeout: 60000});
  await page.waitForFunction(() => /^alpha, up, ISOTOPE/.test((document.querySelector('#network .net-node[data-key="node:alpha"]') || {getAttribute() { return ''; }}).getAttribute('aria-label')),
    null, {timeout: 30000});
  assert.match(await netLabel('node:alpha'), /^alpha, up, ISOTOPE, localhost:3098$|^alpha, up, ISOTOPE, localhost:\d+$/);
  assert.equal(await page.locator('#network .net-spoke').count(), 2);
  row('a node started from the panel registers under its name and appears in the network');

  // Its own Studio: on alpha, with the local hub's nodes in the menu.
  const alphaUrl = 'http://localhost:' + (OTHER + 1);
  const studio = await context.newPage();
  studio.on('pageerror', e => errors.push(String(e)));
  await studio.goto(alphaUrl + '/studio');
  await studio.waitForFunction(() => /ISOTOPE|localhost/.test((document.querySelector('#node-menu') || {}).textContent || ''), null, {timeout: 60000});
  await studio.click('#node-menu');
  await studio.waitForFunction(() => [...document.querySelectorAll('#node-menu-list a')].some(a => a.textContent.trim() === 'alpha'), null, {timeout: 20000});
  const menu = await studio.$$eval('#node-menu-list .wps-menu-title, #node-menu-list a', els =>
    els.map(e => e.textContent.trim() + (e.getAttribute('href') ? ' ' + e.getAttribute('href') : '')));
  assert.ok(menu.includes('Local hub ' + home + '/discovery-hub'), JSON.stringify(menu));
  assert.ok(menu.includes('alpha ' + alphaUrl + '/studio'), JSON.stringify(menu));
  assert.ok(!(await studio.textContent('#node-menu')).includes('SWI-WASM'), 'on alpha, not on the browser node');
  await studio.close();
  row('the Studio a launched node serves runs on it, and lists the local hub\'s nodes');

  // Kill its process: down at once, not after the hub's next probes.
  const status = await adminRequest({Origin: home, 'Content-Type': 'application/json', 'X-Local-Web-Token': token});
  const pid = status.body.nodes.find(n => n.name === 'alpha').pid;
  const killed = Date.now();
  process.kill(pid, 'SIGKILL');
  const statusQuery = home + '/call?' + new URLSearchParams({goal: 'node_status(alpha,S)', template: 'S', format: 'json'});
  let hubStatus = '';
  while (Date.now() - killed < 10000) {
    hubStatus = ((await (await fetch(statusQuery)).json()).data[0] || {}).S;
    if (hubStatus === 'down') break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  const seconds = (Date.now() - killed) / 1000;
  assert.equal(hubStatus, 'down');
  assert.ok(seconds < 3, 'down after ' + seconds + ' s');
  // The page asks the hub every 10 seconds.
  await page.waitForFunction(() => /^alpha, down/.test((document.querySelector('#network .net-node[data-key="node:alpha"]') || {getAttribute() { return ''; }}).getAttribute('aria-label')),
    null, {timeout: 25000});
  await page.waitForFunction(() => /^exited$/.test((document.querySelector('.ln-row[data-name="alpha"] .ln-state') || {}).textContent || ''), null, {timeout: 15000});
  assert.match(await page.textContent('.ln-row[data-name="alpha"] .ln-detail'), /signal 9/);
  row('a killed process is down in the register at once (' + seconds.toFixed(1) + ' s), and in the page and panel');

  // Start brings it back.
  await page.click('.ln-row[data-name="alpha"] [data-ln-act="start"]');
  await page.waitForFunction(() => /^alpha, up/.test((document.querySelector('#network .net-node[data-key="node:alpha"]') || {getAttribute() { return ''; }}).getAttribute('aria-label')),
    null, {timeout: 60000});
  assert.equal(await state('alpha'), 'running');
  await page.click('.ln-row[data-name="alpha"] [data-ln-act="log"]');
  await page.waitForFunction(() => (document.getElementById('launch-log-text').textContent.match(/Node up on port/g) || []).length >= 2);
  assert.match(await page.textContent('#launch-log-text'), /killed\(9\)/);
  row('Start brings the node back, and its log shows both runs');

  // Refusals.
  const good = {Origin: home, 'Content-Type': 'application/json', 'X-Local-Web-Token': token};
  const refusals = [
    [{Origin: home, 'Content-Type': 'application/json'}, 'POST', 403, 'bad_token'],
    [Object.assign({}, good, {'X-Local-Web-Token': 'x' + token}), 'POST', 403, 'bad_token'],
    [Object.assign({}, good, {Origin: 'http://evil.example'}), 'POST', 403, 'bad_origin'],
    [Object.assign({}, good, {Origin: other}), 'POST', 403, 'bad_origin'],
    [{'Content-Type': 'application/json', 'X-Local-Web-Token': token}, 'POST', 403, 'bad_origin'],
    [Object.assign({}, good, {Host: 'evil.example:' + HOME}), 'POST', 403, 'bad_host'],
    [Object.assign({}, good, {'Content-Type': 'text/plain'}), 'POST', 415, 'not_json'],
    [good, 'GET', 405, 'method_not_allowed']
  ];
  for (const [headers, method, code, reason] of refusals) {
    const reply = await adminRequest(headers, method);
    assert.deepEqual([reply.status, reply.body && reply.body.reason], [code, reason], JSON.stringify(headers) + ' ' + method);
  }
  assert.equal((await adminRequest(good)).status, 200);
  row('admin requests without the token, from another Origin or for another Host, or no POST, are refused');

  // Remove: out of the panel and the network.
  await page.click('.ln-row[data-name="alpha"] [data-ln-act="remove"]');
  await page.waitForFunction(() => !document.querySelector('.ln-row[data-name="alpha"]') &&
    !document.querySelector('#network .net-node[data-key="node:alpha"]'), null, {timeout: 30000});
  await free(OTHER + 1);
  row('Remove stops the node and takes it out of the network');

  // Without the token, the panel only says where the admin link is.
  const plain = await context.newPage();
  await plain.evaluate(() => sessionStorage.clear()).catch(() => {});
  await plain.goto(home + '/discovery-hub');
  await plain.waitForSelector('#launch:not([hidden])');
  assert.equal(await plain.isHidden('#launch-form'), true);
  assert.match(await plain.textContent('#launch-note'), /admin link the home node printed/);
  row('without the token the panel only says where the admin link is');
  await plain.close();
  await page.close();
}

main().catch(error => {
  console.error(error);
  for (const child of children) if (child.exitCode !== null && child.exitCode !== 0) console.error(child.log());
  process.exitCode = 1;
}).finally(async () => {
  if (browser) await browser.close().catch(() => {});
  for (const child of children) if (child.exitCode === null) child.kill('SIGTERM');
  setTimeout(() => fs.rmSync(folder, {recursive: true, force: true}), 3000);
});
