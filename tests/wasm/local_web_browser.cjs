'use strict';
// The local Prolog Web, slices 1 to 7 (docs/LOCAL_WEB_PLAN.md), in real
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
//   - without the token the panel only says where the admin link is;
// and, for the description (slice 3), that:
//   - a node started from the panel is a fact in the description;
//   - a node added to the description's text is drawn dashed until Apply
//     starts it, and one taken out is stopped by Apply;
//   - a description with errors is not saved, and the errors are shown;
//   - the home node brings the described web back when it starts again;
//   - the home node's Studio, opened from the panel, starts a node with its
//     shared database document, and restarts it with a new version;
// and, for traffic (slice 4), that:
//   - a Studio on the home node puts the browser node in the network;
//   - the browser node's rpc and remote spawn on a node are reported by that
//     node, drawn as a link and moving dots, and its answers come back;
//   - a node's rpc and remote spawn on another node are reported by the
//     sender, and the two nodes get a link of their own;
// for the Studio's Network tab (slice 6), that it draws the local web and the
// browser node, that a node's card inserts its address at the terminal's
// cursor, opens its shared database, shows its log, stops and starts it, and
// that a launched node's Studio has the tab too, whose asking the hub is not
// traffic;
// and, for the first start (slice 5), that a home node in a new folder
// describes two nodes and starts them, and opens no browser when its console
// is not a terminal.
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
const firstFolder = fs.mkdtempSync(path.join(os.tmpdir(), 'local-web-first-'));
// Most checks start from an empty web: a description with no nodes keeps the
// first start's two nodes out (firstStart checks those).
fs.writeFileSync(path.join(folder, 'local_web.pl'), '% The local Prolog Web of this test: no nodes at first.\n');
const rows = [];
const children = [];
let browser = null;
let hubNode = null;

function startHome(dir = folder) {
  return start('start_local_web.pl', {WP_PORT: String(HOME), WP_LOCAL_WEB_DIR: dir,
    WP_LOCAL_WEB_PORTS: (OTHER + 1) + '-' + (OTHER + 2)});
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// The hub's status for a node: up, down, … or '' when it is not listed.
async function hubStatus(id) {
  const query = home + '/call?' + new URLSearchParams({goal: 'node_status(' + id + ',S)', template: 'S', format: 'json'});
  try { return ((await (await fetch(query)).json()).data[0] || {}).S || ''; } catch (e) { return ''; }
}

async function until(what, test, ms) {
  const end = Date.now() + ms;
  for (;;) {
    if (await test()) return;
    if (Date.now() > end) throw new Error('timed out: ' + what);
    await sleep(200);
  }
}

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
  hubNode = startHome();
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
  assert.deepEqual(first.nodes, ['localhost:' + HOME + ' n0 · hub, up, RELATION']);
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
  // A local node's item names it, then says its port and profile (slice 7).
  await studio.waitForFunction(n => [...document.querySelectorAll('#node-menu-list a')]
    .some(a => (a.querySelector('.wps-menu-node') || a).textContent.trim() === n), id);
  const menu = await studio.$$eval('#node-menu-list .wps-menu-title, #node-menu-list a', els =>
    els.map(e => (e.querySelector('.wps-menu-node') || e).textContent.trim() + (e.getAttribute('href') ? ' ' + e.getAttribute('href') : '')));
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
  await firstStart(context, errors);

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
  await page.waitForFunction(() => /^localhost:\d+ alpha, up, ISOTOPE/.test((document.querySelector('#network .net-node[data-key="node:alpha"]') || {getAttribute() { return ''; }}).getAttribute('aria-label')),
    null, {timeout: 30000});
  assert.match(await netLabel('node:alpha'), /^localhost:\d+ alpha, up, ISOTOPE$/);
  assert.equal(await page.locator('#network .net-spoke').count(), 2);
  row('a node started from the panel registers under its name and appears in the network');

  // Its own Studio: on alpha, with the local hub's nodes in the menu.
  const alphaUrl = 'http://localhost:' + (OTHER + 1);
  const studio = await context.newPage();
  studio.on('pageerror', e => errors.push(String(e)));
  await studio.goto(alphaUrl + '/studio');
  await studio.waitForFunction(() => /ISOTOPE|localhost/.test((document.querySelector('#node-menu') || {}).textContent || ''), null, {timeout: 60000});
  await studio.click('#node-menu');
  await studio.waitForFunction(() => [...document.querySelectorAll('#node-menu-list a')]
    .some(a => (a.querySelector('.wps-menu-node') || a).textContent.trim() === 'alpha'), null, {timeout: 20000});
  const menu = await studio.$$eval('#node-menu-list .wps-menu-title, #node-menu-list a', els =>
    els.map(e => (e.querySelector('.wps-menu-node') || e).textContent.trim() + (e.getAttribute('href') ? ' ' + e.getAttribute('href') : '')));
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
  await page.waitForFunction(() => /^localhost:\d+ alpha, down/.test((document.querySelector('#network .net-node[data-key="node:alpha"]') || {getAttribute() { return ''; }}).getAttribute('aria-label')),
    null, {timeout: 25000});
  await page.waitForFunction(() => /^exited$/.test((document.querySelector('.ln-row[data-name="alpha"] .ln-state') || {}).textContent || ''), null, {timeout: 15000});
  assert.match(await page.textContent('.ln-row[data-name="alpha"] .ln-detail'), /signal 9/);
  row('a killed process is down in the register at once (' + seconds.toFixed(1) + ' s), and in the page and panel');

  // Start brings it back.
  await page.click('.ln-row[data-name="alpha"] [data-ln-act="start"]');
  await page.waitForFunction(() => /^localhost:\d+ alpha, up/.test((document.querySelector('#network .net-node[data-key="node:alpha"]') || {getAttribute() { return ''; }}).getAttribute('aria-label')),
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

  await description(page, token);
  await restore(token);
  await page.reload();
  await page.waitForFunction(() => /^running$/.test((document.querySelector('.ln-row[data-name="alpha"] .ln-state') || {}).textContent || ''),
    null, {timeout: 30000});
  await studioLaunch(context, errors, token);
  await traffic(context, errors, page);
  await studioNetwork(context, errors, token);
  await studioTour(context, errors);

  // Remove: out of the panel, the description and the network.
  await page.reload();
  await page.waitForSelector('.ln-row[data-name="gamma"]');
  for (const name of ['alpha', 'gamma']) {
    await page.click('.ln-row[data-name="' + name + '"] [data-ln-act="remove"]');
    await page.waitForFunction(n => !document.querySelector('.ln-row[data-name="' + n + '"]') &&
      !document.querySelector('#network .net-node[data-key="node:' + n + '"]'), name, {timeout: 30000});
  }
  await free(OTHER + 1);
  await free(OTHER + 2);
  assert.doesNotMatch(fs.readFileSync(path.join(folder, 'local_web.pl'), 'utf8'), /^local_node\(/m);
  row('Remove stops the node and takes it out of the description and the network');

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

// Slice 3: the description, Save and Apply, and dashed and fading nodes.
async function description(page, token) {
  const file = path.join(folder, 'local_web.pl');
  const alphaFact = 'local_node(alpha, [port(' + (OTHER + 1) + '), profile(isotope), description("Started from the panel")]).';
  assert.ok(fs.readFileSync(file, 'utf8').includes(alphaFact), fs.readFileSync(file, 'utf8'));
  await page.click('#ln-desc-box > summary');
  await page.waitForFunction(f => document.getElementById('ln-text').value.includes(f), alphaFact);
  row('a node started from the panel is a fact in the description file');

  // Add beta to the text: saved, then dashed in the network until Apply starts it.
  const withBeta = (await page.inputValue('#ln-text')) + '% beta is added by hand\nlocal_node(beta, [port(' + (OTHER + 2) + ')]).\n';
  await page.fill('#ln-text', withBeta);
  await page.click('#ln-save');
  await page.waitForFunction(() => /Saved\. Apply would start beta/.test(document.getElementById('ln-desc-result').textContent));
  await page.waitForFunction(() => /start beta/.test(document.getElementById('launch-pending-text').textContent) &&
    document.querySelector('#network .net-node.planned[data-key="node:beta"]') &&
    document.querySelector('.ln-row.planned[data-name="beta"]'));
  assert.equal(fs.readFileSync(file, 'utf8'), withBeta);
  await page.click('#ln-apply-now');
  await page.waitForFunction(() => /^localhost:\d+ beta, up/.test((document.querySelector('#network .net-node[data-key="node:beta"]') || {getAttribute() { return ''; }}).getAttribute('aria-label')) &&
    !document.querySelector('#network .net-node.planned') && document.getElementById('launch-pending').hidden, null, {timeout: 60000});
  row('a node added to the description is dashed in the network until Apply starts it');

  // Errors: shown, and nothing saved.
  await page.fill('#ln-text', withBeta + 'local_node(delta, [port(1)]).\n');
  await page.click('#ln-save');
  await page.waitForFunction(() => /port out of range/.test(document.getElementById('ln-errors').textContent) &&
    document.getElementById('ln-desc-result').classList.contains('bad'));
  assert.equal(fs.readFileSync(file, 'utf8'), withBeta);
  row('a description with errors is not saved, and its errors are shown by line');

  // Take beta out again: Save and apply stops it, and it leaves the network.
  await page.fill('#ln-text', withBeta.replace(/% beta is added by hand\n.*\n$/, ''));
  await page.click('#ln-apply');
  await page.waitForFunction(() => /Applied: stop beta/.test(document.getElementById('ln-desc-result').textContent));
  await page.waitForFunction(() => !document.querySelector('.ln-row[data-name="beta"]') &&
    !document.querySelector('#network .net-node[data-key="node:beta"]'), null, {timeout: 30000});
  await free(OTHER + 2);
  assert.equal(await hubStatus('beta'), '');
  row('a node taken out of the description is stopped by Apply, and leaves the register');
}

// Slice 3: the web comes back when the home node starts again.
async function restore(token) {
  hubNode.kill('SIGTERM');
  await until('the home node stops', () => hubNode.exitCode !== null, 20000);
  await until('alpha stops with it', async () => {
    try { await fetch('http://localhost:' + (OTHER + 1) + '/healthz'); return false; } catch (e) { return true; }
  }, 20000);
  hubNode = startHome();
  await up(home, hubNode);
  // The HTTP listener can answer before the launcher's startup message arrives.
  await until('launcher announces the described node', () => /Starting the 1 node\(s\)/.test(hubNode.log()), 10000);
  await until('alpha is up again', async () => await hubStatus('alpha') === 'up', 60000);
  row('the home node starts the described nodes again when it starts');
}

// Slice 3: the Studio starts a node with its shared database, then restarts it with a new one.
async function studioLaunch(context, errors, token) {
  const studio = await context.newPage();
  studio.on('pageerror', e => errors.push(String(e)));
  await studio.goto(home + '/studio?token=' + token);
  assert.equal(studio.url(), home + '/studio', 'the token leaves the address bar');
  // The shared database pane is closed on a first visit.
  await studio.click('#toggle-shared');
  await studio.waitForSelector('#shared-launch:not([disabled])', {timeout: 60000});
  const setShared = text => studio.evaluate(t => document.querySelector('.wps-shared-host .CodeMirror').CodeMirror.setValue(t), text);
  const gammaUrl = 'http://localhost:' + (OTHER + 2);
  await setShared('colour(sky, blue).\n');
  await studio.click('#shared-launch');
  await studio.waitForSelector('#launch-node[open]');
  await studio.fill('#launch-node-name', 'gamma');
  await studio.click('#launch-node-go');
  await studio.waitForFunction(() => /gamma runs on port/.test(document.getElementById('launch-node-result').textContent), null, {timeout: 60000});
  assert.equal(await studio.getAttribute('#launch-node-result a', 'href'), gammaUrl + '/studio');
  assert.match(await (await fetch(gammaUrl + '/')).text(), /colour\(sky, blue\)/);
  assert.equal(await hubStatus('gamma'), 'up');
  assert.match(fs.readFileSync(path.join(folder, 'local_web.pl'), 'utf8'), /local_node\(gamma, \[port\(\d+\), profile\(actor\), shared_db\('nodes\/gamma\/shared_db\.pl'\)\]\)\./);
  await studio.click('#launch-node-cancel');
  row('the home node\'s Studio starts a node with its shared database document');

  await setShared('colour(sky, grey).\n');
  await studio.click('#shared-launch');
  await studio.waitForSelector('#launch-node[open]');
  await studio.selectOption('#launch-node-target', 'gamma');
  await studio.click('#launch-node-go');
  await studio.waitForFunction(() => /gamma runs on port/.test(document.getElementById('launch-node-result').textContent), null, {timeout: 60000});
  assert.match(await (await fetch(gammaUrl + '/')).text(), /colour\(sky, grey\)/);
  await studio.click('#launch-node-cancel');
  row('it restarts that node with a new version of the database');

  // Without the token, the Studio does not offer it.
  const plain = await context.newPage();
  await plain.goto(home + '/studio');
  await plain.waitForSelector('#shared-new', {timeout: 60000});
  assert.equal(await plain.locator('#shared-launch').count(), 0);
  await plain.close();
  await studio.close();
}

// The Studio's terminal is idle when its status says Ready (or offers more answers).
function ready(studio) {
  return studio.waitForFunction(() => {
    const label = document.querySelector('#terminal-state');
    return typeof jQuery !== 'undefined' && document.querySelector('.wps-terminal-host .cmd') && label && /^(Ready|More answers)/.test(label.textContent);
  }, null, {timeout: 60000});
}

// Slice 4: the browser node in the network, and traffic between the nodes.
async function traffic(context, errors, page) {
  const alpha = 'http://localhost:' + (OTHER + 1), gamma = 'http://localhost:' + (OTHER + 2);
  const since = async after => (await (await fetch(home + '/local-web/traffic?after=' + after)).json());
  const seen = async (after, test) => { const j = await since(after); return j.events.filter(test); };
  const has = (events, from, to, kinds, dir) => events.some(e => e.from === from && e.to === to && kinds.includes(e.kind) && e.dir === dir);

  // alpha runs ISOTOPE, which has no actors: describe it as ACTOR, and Apply restarts it.
  await page.evaluate(() => { document.getElementById('ln-desc-box').open = true; });
  await Promise.all([page.waitForResponse(r => r.url().endsWith('/local-web/admin/description')), page.click('#ln-reload')]);
  await page.waitForFunction(() => /profile\(isotope\)/.test(document.getElementById('ln-text').value) &&
    /local_node\(gamma/.test(document.getElementById('ln-text').value));
  await page.fill('#ln-text', (await page.inputValue('#ln-text')).replace('profile(isotope)', 'profile(actor)'));
  await page.click('#ln-save');
  await page.waitForFunction(() => /Apply would restart alpha/.test(document.getElementById('ln-desc-result').textContent) &&
    /described differently/.test((document.querySelector('.ln-row[data-name="alpha"] .ln-note') || {}).textContent || ''));
  await page.click('#ln-apply-now');
  await page.waitForFunction(() => /^localhost:\d+ alpha, up, ACTOR/.test((document.querySelector('#network .net-node[data-key="node:alpha"]') || {getAttribute() { return ''; }}).getAttribute('aria-label')) &&
    document.getElementById('launch-pending').hidden, null, {timeout: 60000});
  row('Apply restarts a node whose options changed in the description');

  // A Studio on the home node: the browser node appears at the edge.
  const studio = await context.newPage();
  studio.on('pageerror', e => errors.push(String(e)));
  await studio.goto(home + '/studio');
  await ready(studio);
  const browserKey = 'node:browser:' + home;
  await page.waitForFunction(k => document.querySelector('#network .net-node.browser[data-key="' + k + '"]'), browserKey, {timeout: 15000});
  row('a Studio on the home node puts the browser node in the network');

  // The browser node calls alpha: alpha reports it, and its answer.
  const exec = goal => studio.evaluate(g => { const t = jQuery('.wps-terminal-host').terminal(); t.exec(g); }, goal);
  const output = () => studio.evaluate(() => jQuery('.wps-terminal-host').terminal().get_output());
  let after = (await since(0)).last;
  await exec("rpc('" + alpha + "', X = traffic).");
  await studio.waitForFunction(() => /X = traffic/.test(jQuery('.wps-terminal-host').terminal().get_output()), null, {timeout: 60000});
  await ready(studio);
  await until('alpha reports the browser node\'s rpc', async () => {
    const events = await seen(after, () => true);
    return has(events, 'browser:' + home, alpha, ['call'], 'req') && has(events, alpha, 'browser:' + home, ['answer'], 'rep');
  }, 10000);
  await page.waitForFunction(() => document.querySelector('#network .net-link'), null, {timeout: 10000});
  row('the browser node\'s rpc to alpha is reported by alpha, with its answer, and drawn as a link');

  after = (await since(0)).last;
  const dots = page.waitForFunction(() => document.querySelector('#net-traffic circle.dot.req') && document.querySelector('#net-traffic circle.dot.rep'),
    null, {timeout: 20000, polling: 50});
  await exec("spawn((receive({hi(F) -> F ! ho})), P, [node('" + alpha + "')]), self(S), P ! hi(S), receive({ho -> true}).");
  await studio.waitForTimeout(300);
  await ready(studio);
  assert.match(await studio.evaluate(() => jQuery('.wps-terminal-host').terminal().get_output().split('?-').pop()), /P = \d+@/);
  await dots;
  await until('alpha reports the remote spawn and send', async () => {
    const events = await seen(after, () => true);
    return events.some(e => e.from === 'browser:' + home && e.to === alpha && /spawn/.test(e.kind)) &&
      has(events, 'browser:' + home, alpha, ['send'], 'req') && events.some(e => e.from === alpha && e.to === 'browser:' + home && e.dir === 'rep');
  }, 10000).catch(async e => {
    console.error('events', JSON.stringify((await since(after)).events.map(x => [x.from, x.to, x.kind, x.dir])));
    console.error('terminal', await studio.evaluate(() => jQuery('.wps-terminal-host').terminal().get_output()));
    throw e;
  });
  row('the browser node\'s remote spawn and send on alpha are reported, and dots move both ways');

  // Node to node: alpha calls gamma, and spawns an actor there.
  after = (await since(0)).last;
  const call = goal => fetch(alpha + '/call?' + new URLSearchParams({goal, template: 'ok', format: 'json'})).then(r => r.json());
  assert.equal((await call("rpc('" + gamma + "', true), ok = ok")).type, 'success');
  const alphaStudio = await context.newPage();
  alphaStudio.on('pageerror', e => errors.push(String(e)));
  await alphaStudio.goto(alpha + '/studio');
  await ready(alphaStudio);
  await alphaStudio.evaluate(g => jQuery('.wps-terminal-host').terminal().exec(g),
    "spawn((receive({hi(F) -> F ! ho})), P, [node('" + gamma + "')]), self(S), P ! hi(S), receive({ho -> true}).");
  await until('alpha reports its traffic with gamma', async () => {
    const events = await seen(after, () => true);
    return has(events, alpha, gamma, ['rpc'], 'req') && has(events, gamma, alpha, ['answer'], 'rep') &&
      events.some(e => e.from === alpha && e.to === gamma && /spawn/.test(e.kind)) && has(events, alpha, gamma, ['send'], 'req');
  }, 30000);
  const link = [alpha, gamma].sort().join('|');
  await page.waitForFunction(l => document.querySelector('#network .net-link[data-link="' + l + '"]'), link, {timeout: 10000});
  const own = (await since(after)).events.filter(e => (e.from === 'browser:' + alpha && e.to === alpha) || (e.from === alpha && e.to === 'browser:' + alpha));
  assert.deepEqual(own, [], 'alpha\'s own Studio talking to alpha is not traffic between nodes');
  row('alpha\'s rpc and remote spawn on gamma are reported by alpha, and the two get a link');

  // A node calling itself: reported with the same node at both ends, and drawn as a pulse on it.
  after = (await since(0)).last;
  const pulses = page.waitForFunction(() => document.querySelector('#net-traffic circle.pulse.req') && document.querySelector('#net-traffic circle.pulse.rep'),
    null, {timeout: 20000, polling: 50});
  assert.equal((await call("rpc('" + alpha + "', p(X), [src_list([p(a)])]), ok = ok")).type, 'success');
  await until('alpha reports calling itself', async () => {
    const events = await seen(after, () => true);
    return has(events, alpha, alpha, ['rpc'], 'req') && has(events, alpha, alpha, ['answer'], 'rep');
  }, 10000);
  await pulses;
  row('a node calling itself is reported, and pulses in the network');
  await alphaStudio.close();
  await studio.close();
}

// Slice 6: the Studio's Network tab, with alpha (ACTOR) and gamma running.
// The guided tour on a local Prolog Web has the Network step, and Skip tour ends it.
async function studioTour(context, errors) {
  const studio = await context.newPage();
  studio.on('pageerror', e => errors.push(String(e)));
  await studio.goto(home + '/studio');
  await ready(studio);
  await studio.click('#studio-help');
  await studio.click('#tour-actors');
  await studio.waitForSelector('#tour-demo-shell[open] iframe');
  const frame = await (await studio.$('#tour-demo-shell iframe')).contentFrame();
  await frame.waitForSelector('#studio-tour[open]', {timeout: 90000});
  assert.equal(await frame.textContent('#tour-count'), 'Step 1 of 8');
  for (let i = 1; i < 8; i++) {
    await frame.waitForFunction(() => !document.querySelector('#tour-next').disabled, null, {timeout: 60000});
    await frame.click('#tour-next');
  }
  await frame.waitForFunction(() => !document.querySelector('#tour-next').disabled, null, {timeout: 60000});
  assert.deepEqual([await frame.textContent('#tour-title'), await frame.evaluate(() => document.querySelector('#tour-highlight').hidden),
    await frame.getAttribute('#tab-network', 'aria-selected')], ['See the network', false, 'true']);
  await frame.click('#tour-skip');
  await studio.waitForFunction(() => !document.querySelector('#tour-demo-shell').open);
  row('the guided tour on the home node\'s Studio shows the Network tab, and Skip tour ends it');
  await studio.close();
}

async function studioNetwork(context, errors, token) {
  const alpha = 'http://localhost:' + (OTHER + 1);
  const studio = await context.newPage();
  studio.on('pageerror', e => errors.push(String(e)));
  await studio.goto(home + '/studio?token=' + token);
  await ready(studio);
  const node = n => '#network-nodes .wps-network-node[data-key="node:' + n + '"]';
  await studio.click('#tab-network');
  await studio.waitForFunction(n => n.every(s => document.querySelector(s)), [node('n0'), node('alpha'), node('gamma')], {timeout: 30000});
  // The hub decides status by probing every 30 s: a node restarted earlier may not be up yet.
  await studio.waitForFunction(() => /^2 nodes on this machine, 2 up$/.test(document.getElementById('network-summary').textContent), null, {timeout: 35000})
    .catch(async () => assert.match(await studio.textContent('#network-summary'), /^2 nodes on this machine, 2 up$/));
  const listed = await studio.$$eval('#network-nodes .wps-network-node', bs => bs.map(b => b.innerText.replace(/\s+/g, ' ').trim()));
  assert.match(listed[0], /^:\d+ n0 · hub (\S+ )?up$/, listed.join(' | '));
  assert.ok(listed.includes(':' + (OTHER + 1) + ' alpha ACTOR up'), listed.join(' | '));
  row('the Studio\'s Network tab lists the local nodes, with their ports, profiles and status');

  await studio.click(node('alpha'));
  await studio.waitForSelector('#network-card');
  const card = await studio.innerText('#network-card');
  assert.match(card, new RegExp(alpha.replace(/[.]/g, '\\.')));
  assert.match(card, /ACTOR/);
  assert.match(card, /Provides .*human\/1/);
  await studio.evaluate(() => { const t = jQuery('.wps-terminal-host').terminal(); t.set_command('rpc(, X = 1).'); t.cmd().position(4); });
  await studio.click('#network-insert');
  assert.equal(await studio.evaluate(() => jQuery('.wps-terminal-host').terminal().get_command()), "rpc('" + alpha + "', X = 1).");
  await studio.evaluate(() => { const t = jQuery('.wps-terminal-host').terminal(); t.exec(t.get_command()); t.set_command(''); });
  await studio.waitForFunction(() => /X = 1\./.test(jQuery('.wps-terminal-host').terminal().get_output()), null, {timeout: 30000});
  row('a node\'s card says what the hub knows of it, and inserts its address at the terminal\'s cursor');

  // The pane still holds the document an earlier check edited: discarding it is asked first.
  await studio.click('#network-shared');
  await studio.click('#confirm-action');
  await studio.waitForFunction(() => /shared_db_alpha\.pl/.test(document.querySelector('#shared-tab').textContent), null, {timeout: 20000});
  assert.match(await studio.evaluate(() => document.querySelector('.wps-shared-host .CodeMirror').CodeMirror.getValue()), /human\(/);
  row('the card opens the node\'s shared database in the shared database pane');

  await studio.click('#network-log');
  await studio.waitForFunction(() => /Node up on port/.test((document.querySelector('#network-log-text') || {}).textContent || ''));
  await studio.click(node('gamma'));
  await studio.click('#network-stop');
  await studio.waitForFunction(s => /stopped/.test((document.querySelector(s) || {getAttribute() { return ''; }}).getAttribute('aria-label')) &&
    document.querySelector('#network-start'), node('gamma'), {timeout: 30000});
  await studio.click('#network-start');
  await studio.waitForFunction(s => /^gamma, up/.test((document.querySelector(s) || {getAttribute() { return ''; }}).getAttribute('aria-label')),
    node('gamma'), {timeout: 60000});
  await studio.click('#network-new-node');
  await studio.waitForFunction(() => /No port in the launcher's range is free/.test(document.querySelector('.wps-network-result').textContent));
  row('with the token, the card shows a node\'s log, stops and starts it, and New node asks the launcher');

  // Slice 7: Find nodes builds a hub query, lights the matches and runs the query in the terminal.
  await studio.selectOption('#network-profile', 'actor');
  await studio.fill('#network-provides', 'human/1');
  await studio.waitForFunction(() => /match/.test(document.getElementById('network-matches').textContent), null, {timeout: 15000});
  assert.equal(await studio.textContent('#network-goal'), "?- rpc('" + home + "', (node_profile_at_least(Id, actor), node_provides(Id, 'human/1'), node_url(Id, Url))).");
  assert.match(await studio.textContent('#network-matches'), /alpha/);
  assert.ok(await studio.$(node('alpha') + '.match'), 'alpha is lit');
  assert.ok(await studio.$(node('n0') + '.dim'), 'the hub is not an ACTOR node and fades');
  await studio.click('#network-run');
  await studio.waitForFunction(() => /Id = alpha,/.test(jQuery('.wps-terminal-host').terminal().get_output()), null, {timeout: 30000});
  if (/^More answers/.test(await studio.textContent('#terminal-state'))) await studio.keyboard.press('Enter');
  await ready(studio);
  await studio.click('#network-provides');
  await studio.fill('#network-provides', 'no_such_predicate/9');
  assert.match(await studio.textContent('#network-goal'), /no_such_predicate\/9/);
  await studio.waitForFunction(() => /No node matches/.test(document.getElementById('network-matches').textContent), null, {timeout: 15000})
    .catch(async () => assert.match(await studio.textContent('#network-matches'), /No node matches/));
  await studio.click('#network-clear');
  assert.equal(await studio.evaluate(() => document.querySelectorAll('#network-nodes .dim').length), 0);
  row('Find nodes builds a query of the hub, marks the nodes it matches, and runs it in the terminal');

  // alpha asks gamma, for the sequence diagram below.
  const gamma = 'http://localhost:' + (OTHER + 2);
  const askAfter = (await (await fetch(home + '/local-web/traffic?after=0')).json()).last;
  await studio.evaluate(g => jQuery('.wps-terminal-host').terminal().exec(g), "rpc('" + alpha + "', rpc('" + gamma + "', X = hello)).");
  await studio.waitForFunction(() => /X = hello\./.test(jQuery('.wps-terminal-host').terminal().get_output()), null, {timeout: 30000});
  await ready(studio);
  await until('alpha reports asking gamma', async () => {
    const events = (await (await fetch(home + '/local-web/traffic?after=' + askAfter)).json()).events;
    return events.some(e => e.from === alpha && e.to === gamma && e.kind === 'rpc');
  }, 10000);

  // Slice 9: the same traffic as a sequence diagram, a lifeline per endpoint and an arrow per message.
  const arrow = (from, to, kind) => '.lws-msg[data-from="' + from + '"][data-to="' + to + '"][data-kind="' + kind + '"]';
  // alpha asking gamma: its tooltip says what the message carries, as the node
  // reported it. (An earlier check had alpha ask gamma too, with rpc(true).)
  const tips = (from, to, kind) => studio.$$eval(arrow(from, to, kind) + ' title', ts => ts.map(t => t.textContent));
  await studio.waitForFunction(sel => [...document.querySelectorAll(sel + ' title')].some(t => t.textContent === 'rpc(A=hello)'),
    arrow(alpha, gamma, 'rpc'), {timeout: 10000});
  assert.ok((await tips(alpha, gamma, 'rpc')).includes('rpc(A=hello)'));
  await studio.waitForFunction(sel => [...document.querySelectorAll(sel + ' title')].some(t => t.textContent === 'success([v(hello)], false)'),
    arrow(gamma, alpha, 'answer'), {timeout: 10000});
  const heads = await studio.$$eval('.lws-col', cols => cols.map(c => c.innerText.replace(/\s+/g, ' ')));
  assert.equal(heads[0], 'browser node page on :' + new URL(home).port, 'the browser node is the first lifeline');
  for (const [url, name] of [[alpha, 'alpha'], [gamma, 'gamma']]) assert.ok(heads.includes(':' + new URL(url).port + ' ' + name), heads.join(' | '));
  const order = await studio.$$eval('.lws-msg', gs => gs.map(g => g.getAttribute('data-kind') + ':' + g.getAttribute('data-from')));
  assert.ok(order.indexOf('rpc:' + alpha) < order.indexOf('answer:' + gamma), 'the answer comes after the call');

  // The handshake and terminal I/O can be hidden, and the choice is kept. This page's browser node has
  // not yet talked to gamma over its WebSocket, so a spawn there makes the handshake, and its output I/O.
  const kinds = () => studio.$$eval('.lws-msg', gs => gs.map(g => g.getAttribute('data-kind')));
  const shows = id => studio.getAttribute(id, 'aria-pressed');
  assert.deepEqual([await shows('#network-seq-handshake'), await shows('#network-seq-io')], ['true', 'true']);
  await studio.evaluate(g => jQuery('.wps-terminal-host').terminal().exec(g),
    "spawn(format(\"seq~n\"), P, [node('" + gamma + "'), monitor(true)]), receive({down(P, _, _) -> true}).");
  await studio.waitForFunction(() => ['transport_hello', 'transport_welcome', 'spawn', 'spawned', 'browser_io_request', 'browser_io_reply', 'down']
    .every(k => document.querySelector('.lws-msg[data-kind="' + k + '"]')), null, {timeout: 15000});
  await ready(studio);
  // An arrow's style says what the message is, whichever side sends it.
  const style = await studio.evaluate(() => Object.fromEntries(['spawn', 'spawned', 'browser_io_request', 'browser_io_reply', 'down', 'rpc', 'answer']
    .map(k => [k, ['req', 'rep', 'note'].filter(c => document.querySelector('.lws-msg[data-kind="' + k + '"]').classList.contains(c)).join()])));
  assert.deepEqual(style, {spawn: 'req', spawned: 'rep', browser_io_request: 'req', browser_io_reply: 'rep', down: 'note', rpc: 'req', answer: 'rep'});
  assert.equal(await studio.$$eval('.lws-key > span', ss => ss.map(s => s.textContent).join(' ')), 'request reply notice');
  row('arrows are requests, replies or notices by kind, with a key');

  // The lifelines, as in Erlang's et viewer: a heading's click chooses its lifeline, its × hides it, and it can be moved.
  const col = ep => '.lws-col[data-ep="' + ep + '"]';
  const lifelines = () => studio.$$eval('.lws-col', cs => cs.map(c => c.getAttribute('data-ep')));
  const ends = () => studio.$$eval('.lws-msg', gs => gs.map(g => [g.getAttribute('data-from'), g.getAttribute('data-to')]));
  const lines = () => studio.textContent('.lws-lines');
  const usual = await lifelines();
  assert.ok(usual[0].startsWith('browser:') && usual.includes(alpha) && usual.includes(gamma), usual.join(' '));
  await studio.click(col(alpha) + ' .lws-name');
  await studio.waitForFunction(s => document.querySelector(s).getAttribute('aria-pressed') === 'true', col(alpha) + ' .lws-name');
  const picked = await ends();
  assert.ok(picked.length > 0 && picked.every(([f, t]) => f === alpha || t === alpha), JSON.stringify(picked));
  assert.match(await lines(), new RegExp('Only messages to or from :' + (OTHER + 1) + ' alpha'));
  await studio.click(col(alpha) + ' .lws-name');
  await studio.waitForFunction(s => document.querySelector(s).getAttribute('aria-pressed') === 'false', col(alpha) + ' .lws-name');
  assert.ok((await ends()).some(([f, t]) => f !== alpha && t !== alpha), 'unchosen, the other messages are back');

  await studio.click(col(gamma) + ' .lws-x');
  await studio.waitForFunction(s => !document.querySelector(s), col(gamma));
  assert.ok((await ends()).every(([f, t]) => f !== gamma && t !== gamma), 'gamma\'s messages are hidden with it');
  assert.match(await lines(), new RegExp('Hidden:\\s*:' + (OTHER + 2) + ' gamma'));
  await studio.click('.lws-lines button[data-show="' + gamma + '"]');
  await studio.waitForSelector(col(gamma));

  // Dragging gamma's heading to the left edge puts its lifeline first, and is no click.
  const from = await studio.$eval(col(gamma) + ' .lws-name', b => { const r = b.getBoundingClientRect(); return {x: r.x + r.width / 2, y: r.y + r.height / 2}; });
  const leftEdge = await studio.$eval('.lws-head', h => h.getBoundingClientRect().left + 3);
  await studio.mouse.move(from.x, from.y);
  await studio.mouse.down();
  for (let i = 1; i <= 8; i++) await studio.mouse.move(from.x + (leftEdge - from.x) * i / 8, from.y);
  await studio.mouse.up();
  await studio.waitForFunction(g => document.querySelector('.lws-col').getAttribute('data-ep') === g, gamma, {timeout: 5000});
  assert.equal(await studio.getAttribute(col(gamma) + ' .lws-name', 'aria-pressed'), 'false', 'a drag does not choose');
  const moved = await lifelines();
  assert.deepEqual(moved.filter(ep => usual.includes(ep)), [gamma].concat(usual.filter(ep => ep !== gamma)), moved.join(' '));
  // Alt+Right moves the focused heading one place right; Show all lifelines puts them back.
  await studio.focus(col(gamma) + ' .lws-name');
  await studio.keyboard.press('Alt+ArrowRight');
  await studio.waitForFunction(g => document.querySelectorAll('.lws-col')[1].getAttribute('data-ep') === g, gamma, {timeout: 5000});
  await studio.click('.lws-lines .lws-reset');
  await studio.waitForFunction(() => !document.querySelector('.lws-lines').textContent);
  const back = await lifelines();
  assert.deepEqual(back.filter(ep => usual.includes(ep)), usual.filter(ep => back.includes(ep)), 'the usual order again');
  row('a lifeline\'s heading chooses it, its × hides it, and it moves by dragging or Alt+arrow');

  await studio.click('#network-seq-handshake');
  await studio.waitForFunction(() => !document.querySelector('.lws-msg[data-kind^="transport_"]'), null, {timeout: 5000});
  assert.equal(await shows('#network-seq-handshake'), 'false');
  await studio.click('#network-seq-io');
  await studio.waitForFunction(() => !document.querySelector('.lws-msg[data-kind^="browser_io_"]'), null, {timeout: 5000});
  let left = await kinds();
  assert.ok(left.includes('spawn') && left.includes('spawned') && left.includes('down') && left.includes('rpc'), left.join(' '));
  assert.deepEqual(JSON.parse(await studio.evaluate(() => localStorage.getItem('wps.networkSeqHidden'))), ['handshake', 'io']);
  await studio.reload();
  await ready(studio);
  await studio.click('#tab-network');
  assert.deepEqual([await shows('#network-seq-handshake'), await shows('#network-seq-io')], ['false', 'false'], 'the choice outlives a reload');
  await studio.click('#network-seq-handshake');
  await studio.click('#network-seq-io');
  assert.deepEqual(JSON.parse(await studio.evaluate(() => localStorage.getItem('wps.networkSeqHidden'))), []);
  row('the handshake and terminal I/O can be hidden, and the choice is kept');

  // The lifelines are nodes, or actors, which these nodes report (local_web_sequence_actors.cjs
  // checks how actors are drawn). The actor spawned on gamma above printed: gamma names it as
  // the writer, so its output starts at its own lifeline, and it gets the page's acknowledgement.
  assert.deepEqual([await shows('#network-seq-nodes'), await shows('#network-seq-actors'), await shows('#network-seq-io')], ['true', 'false', 'true']);
  await studio.click('#network-seq-actors');
  assert.equal(await studio.isVisible('#network-profile'), false);
  await studio.click('#network-find-title');
  assert.equal(await studio.isVisible('#network-profile'), true);
  await studio.click('#network-find-title');
  assert.equal(await studio.evaluate(() => localStorage.getItem('wps.networkSeqMode')), 'actors');
  const onGamma = new RegExp('^a:\\d+@' + gamma.replace(/[.:/]/g, '\\$&') + '$');
  await studio.waitForFunction(re => [...document.querySelectorAll('.lws-msg[data-kind="browser_io_request"]')]
    .some(g => new RegExp(re).test(g.getAttribute('data-from')) && g.getAttribute('data-to').startsWith('browser:')), onGamma.source, {timeout: 10000});
  assert.ok(await studio.evaluate(re => [...document.querySelectorAll('.lws-msg[data-kind="browser_io_reply"]')]
    .some(g => new RegExp(re).test(g.getAttribute('data-to'))), onGamma.source), 'the acknowledgement goes to the actor that wrote: ' +
    JSON.stringify(await studio.$$eval('.lws-msg[data-kind^="browser_io"]', gs => gs.map(g => [g.getAttribute('data-kind'), g.getAttribute('data-from'), g.getAttribute('data-to')]))) +
    JSON.stringify((await (await fetch(home + '/local-web/traffic?after=0')).json()).events.filter(e => /browser_io/.test(e.kind))));
  await studio.click('#network-seq-nodes');
  await studio.waitForFunction(() => ![...document.querySelectorAll('.lws-col')].some(c => c.getAttribute('data-ep').startsWith('a:')), null, {timeout: 5000});
  assert.equal(await shows('#network-seq-actors'), 'false');
  row('the lifelines are nodes or actors, and an actor\'s terminal output starts at its own lifeline');

  await studio.click('#network-seq-clear');
  await studio.waitForFunction(() => !document.querySelector('.lws-msg') && !document.querySelector('.lws-empty').hidden, null, {timeout: 5000});
  row('the traffic as a sequence diagram: a lifeline per node, an arrow per message, in order');

  // Slice 7: the node menu says each node's port and profile; the network is the Network tab's alone.
  await studio.click('#tab-logger');
  await studio.click('#node-menu');
  const menu = await studio.innerText('#node-menu-list');
  assert.match(menu, new RegExp('alpha\\s+:' + (OTHER + 1) + ' · ACTOR'));
  assert.ok(await studio.$('#node-menu-new-node') && await studio.$('#node-menu-launch-db'), 'the launcher\'s items, with the token');
  assert.equal(await studio.$('#node-menu-network'), null, 'no second way to the Network tab');
  await studio.keyboard.press('Escape');
  await studio.click('#tab-network');
  await studio.waitForSelector('#side-network-panel', {state: 'visible', timeout: 10000});
  row('the node menu shows each local node\'s port and profile; the Network tab shows the network');

  // alpha's own Studio has the tab too; its asking the hub is discovery, not traffic.
  const after = (await (await fetch(home + '/local-web/traffic?after=0')).json()).last;
  const other = await context.newPage();
  other.on('pageerror', e => errors.push(String(e)));
  await other.goto(alpha + '/studio');
  await other.waitForSelector('#tab-network', {timeout: 60000});
  await other.click('#tab-network');
  await other.waitForFunction(n => n.every(s => document.querySelector(s)), [node('n0'), node('alpha'), node('gamma')], {timeout: 30000});
  await other.waitForTimeout(3500);
  const events = (await (await fetch(home + '/local-web/traffic?after=' + after)).json()).events;
  assert.deepEqual(events.filter(e => e.from === 'browser:' + alpha || e.to === 'browser:' + alpha), [], 'asking the hub is not traffic');
  row('a launched node\'s Studio has the Network tab too, and its asking the hub is not traffic');
  await other.close();

  // The browser node in alpha's own Studio calls alpha: alpha reports it, and the network draws that browser node.
  const own = await context.newPage();
  own.on('pageerror', e => errors.push(String(e)));
  await own.goto(alpha + '/studio?node=swi-wasm');
  await ready(own);
  await own.click('#tab-network');
  await own.waitForSelector(node('alpha'), {timeout: 15000});
  const before = (await (await fetch(home + '/local-web/traffic?after=0')).json()).last;
  await own.evaluate(g => jQuery('.wps-terminal-host').terminal().exec(g), "rpc('" + alpha + "', X = own).");
  await own.waitForFunction(() => /X = own/.test(jQuery('.wps-terminal-host').terminal().get_output()), null, {timeout: 30000});
  await until('alpha reports its own Studio\'s browser node', async () => {
    const events = (await (await fetch(home + '/local-web/traffic?after=' + before)).json()).events;
    return events.some(e => e.from === 'browser:' + alpha && e.to === alpha && e.kind === 'call') &&
      events.some(e => e.from === alpha && e.to === 'browser:' + alpha && e.kind === 'answer');
  }, 10000);
  await studio.click('#tab-network');
  await studio.waitForFunction(p => [...document.querySelectorAll('.lws-col')].some(c => c.innerText.replace(/\s+/g, ' ') === 'browser node page on :' + p),
    new URL(alpha).port, {timeout: 15000});
  row('the browser node in a launched node\'s own Studio gets a lifeline, and its rpc to that node is reported');

  // From alpha's own Studio the browser node may also spawn on another node:
  // every node lets the WebSocket in from every page of the local web.
  const gammaUrl = 'http://localhost:' + (OTHER + 2);
  await own.evaluate(g => jQuery('.wps-terminal-host').terminal().exec(g),
    "spawn((receive({ping(F) -> F ! pong})), Pid, [node('" + gammaUrl + "')]), self(Me), Pid ! ping(Me), receive({pong -> R = got_pong}).");
  await own.waitForFunction(() => /R = got_pong|Error|error/.test(jQuery('.wps-terminal-host').terminal().get_output().split('spawn((receive').pop()), null, {timeout: 30000});
  assert.match(await own.evaluate(() => jQuery('.wps-terminal-host').terminal().get_output().split('spawn((receive').pop()), /R = got_pong/);
  row('the browser node in a launched node\'s own Studio spawns an actor on another node');
  await own.close();
  await studio.close();
}

// Slice 5: the first start, in a folder with no description yet.
async function firstStart(context, errors) {
  hubNode.kill('SIGTERM');
  await until('the home node stops', () => hubNode.exitCode !== null, 20000);
  hubNode = startHome(firstFolder);
  await up(home, hubNode);
  const log = hubNode.log();
  assert.match(log, /First start: .*local_web\.pl describes 2 nodes to begin with/);
  assert.match(log, /Starting the 2 node\(s\)/);
  assert.doesNotMatch(log, /Opening the admin link/, 'no browser without a terminal');
  const text = fs.readFileSync(path.join(firstFolder, 'local_web.pl'), 'utf8');
  assert.match(text, new RegExp('^local_node\\(alpha, \\[port\\(' + (OTHER + 1) + '\\), profile\\(actor\\)', 'm'));
  assert.match(text, new RegExp('^local_node\\(beta, \\[port\\(' + (OTHER + 2) + '\\), profile\\(actor\\)', 'm'));
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(home + '/discovery-hub');
  await page.waitForFunction(() => ['alpha', 'beta'].every(n => {
    const g = document.querySelector('#network .net-node[data-key="node:' + n + '"]');
    return g && /^localhost:\d+ \w+, up, ACTOR/.test(g.getAttribute('aria-label')) && !g.classList.contains('planned');
  }), null, {timeout: 60000});
  row('a first start describes two ACTOR nodes, alpha and beta, starts them, and opens no browser without a terminal');
  await page.close();
}

main().catch(error => {
  console.error(error);
  for (const child of children) if (child.exitCode !== null && child.exitCode !== 0) console.error(child.log());
  process.exitCode = 1;
}).finally(async () => {
  if (browser) await browser.close().catch(() => {});
  for (const child of children) if (child.exitCode === null) child.kill('SIGTERM');
  setTimeout(() => {
    fs.rmSync(folder, {recursive: true, force: true});
    fs.rmSync(firstFolder, {recursive: true, force: true});
  }, 3000);
});
