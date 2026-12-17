'use strict';
// The browser node's own actors in the Studio's sequence diagram
// (docs/LOCAL_WEB_PLAN.md §11.12), in real Chrome against a real home node.
// It starts the home node (Deployment/start_local_web.pl) with an empty web,
// opens its Studio, which runs on the browser node, loads examples/actors/
// 06 ping-pong.pl into the editor and runs `ping_pong.` in the terminal. It
// checks that in the Actors mode the page draws its own actors from the
// events swi-wasm-node reports in the page (SwiWasmNode.listenActorEvents):
// a lifeline each for the toplevel, pong and ping under the browser node,
// the spawns, the seven messages between ping and pong, and the two ends;
// that the browser node's heading folds them; and that the Nodes mode draws
// none of it. The home node never reports the
// browser node's actors, so what is drawn came from the page.
//
// Run it with the environment the test tiers use (tools/setup_swi.py --shell)
// and Playwright, for example from eclipse-node:
//   NODE_PATH=~/eclipse-node/node_modules node tests/wasm/local_web_browser_actors.cjs
//   LOCAL_WEB_PORT=3096 CHROME_PATH=... SWIPL=... node ...
// The home node uses LOCAL_WEB_PORT (3096); the launcher's range, the next
// two ports, is left unused. The launcher's folder is a temporary one.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {chromium} = require('playwright');

const root = path.join(__dirname, '../..');
const chrome = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const swipl = process.env.SWIPL || 'swipl';
const HOME = Number(process.env.LOCAL_WEB_PORT || 3096);
const home = 'http://localhost:' + HOME;
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'local-web-actors-'));
fs.writeFileSync(path.join(folder, 'local_web.pl'), '% The local Prolog Web of this test: no nodes.\n');
const source = fs.readFileSync(path.join(root, 'examples/actors/06 ping-pong.pl'), 'utf8');
let hubNode = null, browser = null;

async function free(port) {
  try { await fetch('http://localhost:' + port + '/healthz'); } catch (e) { return; }
  throw new Error('port ' + port + ' is in use; set LOCAL_WEB_PORT');
}

async function main() {
  for (const port of [HOME, HOME + 1, HOME + 2]) await free(port);
  hubNode = spawn(swipl, [path.join(root, 'Deployment/start_local_web.pl')], {cwd: root, stdio: ['ignore', 'pipe', 'pipe'],
    env: Object.assign({}, process.env, {WP_DRAIN_GRACE_SECONDS: '0', WP_PORT: String(HOME), WP_LOCAL_WEB_DIR: folder,
      WP_LOCAL_WEB_PORTS: (HOME + 1) + '-' + (HOME + 2)})});
  let log = '';
  hubNode.stdout.on('data', d => { log += d; });
  hubNode.stderr.on('data', d => { log += d; });
  for (let i = 0; ; i++) {
    if (hubNode.exitCode !== null) throw new Error('the home node exited:\n' + log);
    try { if ((await fetch(home + '/healthz')).ok) break; } catch (e) { /* not yet */ }
    if (i > 240) throw new Error('the home node did not start:\n' + log);
    await new Promise(resolve => setTimeout(resolve, 250));
  }

  browser = await chromium.launch({headless: true, executablePath: chrome});
  const context = await browser.newContext({viewport: {width: 1400, height: 900}});
  await context.addInitScript(() => { localStorage.setItem('wps.welcomeDismissed', '1'); localStorage.removeItem('wps.networkSeqMode'); });
  const errors = [];
  const studio = await context.newPage();
  studio.on('pageerror', e => errors.push(String(e)));
  await studio.goto(home + '/studio');
  await studio.waitForFunction(() => {
    const label = document.querySelector('#terminal-state');
    return typeof jQuery !== 'undefined' && document.querySelector('.wps-terminal-host .cmd') && label && /^Ready/.test(label.textContent);
  }, null, {timeout: 60000});
  assert.match(await studio.textContent('#node-menu'), /SWI-WASM/, 'the home node\'s Studio runs on the browser node');

  await studio.click('#tab-network');
  await studio.click('#network-seq-actors');
  await studio.evaluate(text => document.querySelector('.source-pane .CodeMirror').CodeMirror.setValue(text), source);
  await studio.evaluate(() => jQuery('.wps-terminal-host').terminal().exec('ping_pong.'));
  await studio.waitForFunction(() => /Ping finished/.test(jQuery('.wps-terminal-host').terminal().get_output()) &&
    /Pong finished/.test(jQuery('.wps-terminal-host').terminal().get_output()), null, {timeout: 60000});
  const B = 'browser:' + home;
  const heads = () => studio.$$eval('.wps-network-stage .lws-col', cs => cs.map(c => [c.getAttribute('data-ep'), c.innerText.replace(/\s+/g, ' ').trim()]));
  const named = (list, name) => list.filter(([ep, text]) => ep.startsWith('a:') && text.split(' ')[0] === name).map(([ep]) => ep);
  await studio.waitForFunction(() => document.querySelectorAll('.wps-network-stage .lws-end').length >= 2, null, {timeout: 10000})
    .catch(() => {});
  const lifelines = await heads();
  const [ping] = named(lifelines, 'ping'), [pong] = named(lifelines, 'pong'), [top] = named(lifelines, 'toplevel');
  assert.ok(ping && pong && top, JSON.stringify(lifelines));
  for (const a of [ping, pong, top]) assert.ok(a.endsWith('@' + B), a + ' is an actor of the browser node');
  // The group carries the node name. Each actor column shows its PID.
  const grp = '.wps-network-stage .lws-grp[data-node="' + B + '"]';
  assert.equal(await studio.textContent(grp), 'browser node page on :' + HOME);
  assert.equal(await studio.locator('.wps-network-stage .lws-grp').filter({hasText: 'browser node'}).count(), 1);
  assert.equal(lifelines.find(([ep]) => ep === ping)[1], 'ping ' + ping.slice(2, ping.indexOf('@')));
  console.log('ok   ping_pong in the browser node draws toplevel, pong and ping, each with a lifeline under the browser node');

  const arrows = await studio.$$eval('.wps-network-stage .lws-msg', gs => gs.map(g => [g.getAttribute('data-kind'), g.getAttribute('data-from'), g.getAttribute('data-to')]));
  const count = (kind, from, to) => arrows.filter(([k, f, t]) => k === kind && f === from && t === to).length;
  assert.equal(count('spawn', top, pong), 1, JSON.stringify(arrows));
  assert.equal(count('spawn', top, ping), 1);
  assert.equal(count('send', ping, pong), 4, 'three pings and finished');
  assert.equal(count('send', pong, ping), 3, 'three pongs');
  const ends = await studio.$$eval('.wps-network-stage .lws-end', gs => Object.fromEntries(gs.map(g => [g.getAttribute('data-ep'), g.querySelector('text').textContent])));
  assert.equal(ends[ping], 'true'); assert.equal(ends[pong], 'true');
  console.log('ok   the spawns, the seven messages between ping and pong, and both ends, each drawn once');
  await studio.screenshot({path: process.env.SHOT || path.join(os.tmpdir(), 'local-web-browser-actors.png')});

  // The browser node's heading folds its actors into its lifeline, as a node's does, and unfolds them.
  await studio.click(grp);
  await studio.waitForFunction(b => ![...document.querySelectorAll('.wps-network-stage .lws-col')].some(c => c.getAttribute('data-ep').endsWith('@' + b)), B);
  assert.equal(await studio.getAttribute(grp, 'aria-expanded'), 'false');
  await studio.click(grp);
  await studio.waitForFunction(a => [...document.querySelectorAll('.wps-network-stage .lws-col')].some(c => c.getAttribute('data-ep') === a), ping);
  console.log('ok   the browser node\'s heading folds its actors and unfolds them');

  await studio.click('#network-seq-nodes');
  await studio.waitForFunction(() => ![...document.querySelectorAll('.wps-network-stage .lws-col')].some(c => c.getAttribute('data-ep').startsWith('a:')));
  console.log('ok   the Nodes mode draws no actors');
  assert.deepEqual(errors, []);
}

main().then(() => { console.log('Browser node actors in the sequence diagram: passed'); },
  error => { console.error(error); process.exitCode = 1; })
  .finally(async () => {
    if (browser) await browser.close();
    if (hubNode && hubNode.exitCode === null) hubNode.kill('SIGTERM');
    fs.rmSync(folder, {recursive: true, force: true});
  });
