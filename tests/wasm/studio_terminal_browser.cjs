'use strict';
// Web Prolog Studio in real Chrome against the local native nodes, as
// tests/wasm/terminal_output_browser.cjs checks the demonstrator: program
// output as a character stream, time/1's green elapsed line, a 5,000-line
// burst that neither blocks the page nor bloats the logger, and Abort sent at
// once during endless output. Also what only Studio's page shows: the editor's program
// loaded before a query, paging, the status bar and the node menu, and, on
// the browser node, the demonstrator's portable-binding checks
// (tests/wasm/swi_wasm_portable_bindings_browser.cjs) and the editor pane's
// independent editors and Terminal. Phase 5 of
// docs/EDITOR_UI_PLAN.md.
//
// tools/serve-studio.cjs serves this checkout's Studio on each node's origin;
// all node traffic is real. Local nodes only: the flood check is not for
// production nodes. Needs Playwright (for example from eclipse-node):
//   NODE_PATH=~/eclipse-node/node_modules node tests/wasm/studio_terminal_browser.cjs
//   STUDIO_NODES=3,2,1,browser CHROME_PATH=... STUDIO_REPORT=/tmp/studio.json node ...
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {createServer} = require('../../tools/serve-studio.cjs');

const PORTS = {1: 3051, 2: 3052, 3: Number(process.env.STUDIO_ACTOR_PORT || 3053), 4: 3055};
const nodes = (process.env.STUDIO_NODES || '3,2,1,browser').split(',');
const chrome = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const webRoot = path.join(__dirname, '../../web');
const rows = [];

// Program output is a character stream; answers start on a fresh line.
const streamCases = [
  ['write(a),write(b).', 'ab'],
  ['write(a),sleep(0.2),write(b).', 'ab'],
  ['writeln(a),writeln(b).', 'a\nb'],
  ['self(Me),Me ! a,Me ! b,flush.', 'Shell got a\nShell got b', 'actor'],
  ['write(a),nl,nl,writeln(b),write(c).', 'a\n\nb\nc'],
  ["format('a~nb~n~n'),write(c).", 'a\nb\n\nc'],
  ['write(after_previous_query).', 'after_previous_query'],
];

function listen(server) {
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
}

// The terminal is idle when the status bar says Ready or offers more answers.
// The states the diagram lights for the followed chart, joined by commas ('' for none).
const ACTIVE = () => [...document.querySelectorAll('#chart svg.chart g.state.active')].map(g => g.getAttribute('data-state')).join(',');
const activeIs = (page, states) => page.waitForFunction(`(${ACTIVE})() === ${JSON.stringify(states)}`);
const following = page => page.isVisible('#chart-run-status:not(.done)');

async function idle(page, timeout = 30000) {
  try {
    await page.waitForFunction(() => {
      const label = document.querySelector('#terminal-state');
      return label && /^(Ready|More answers)/.test(label.textContent);
    }, null, {timeout});
  } catch (error) {
    const state = await page.evaluate(() => (document.querySelector('#terminal-state') || {}).textContent);
    const tail = (await shown(page)).slice(-200);
    throw new Error('terminal not idle after ' + timeout + ' ms: ' + JSON.stringify(state) + ', output ends ' + JSON.stringify(tail));
  }
}

// The terminal's text as shown: get_output() keeps brackets and backslashes as
// entities (innerText would drop empty lines).
function shown(page) {
  return page.evaluate(() => {
    const decode = document.createElement('textarea');
    decode.innerHTML = jQuery('.wps-terminal-host').terminal().get_output();
    return decode.value;
  });
}

async function run(page, goal, timeout) {
  await page.evaluate(goal => { const term = jQuery('.wps-terminal-host').terminal(); term.clear(); term.exec(goal); }, goal);
  await page.waitForTimeout(300);
  await idle(page, timeout);
  return shown(page);
}

// Largest gap between page.evaluate round trips while the terminal is busy.
async function maxRoundTrip(page, ms) {
  let worst = 0;
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const t = Date.now();
    await page.evaluate(() => 1);
    worst = Math.max(worst, Date.now() - t);
    await page.waitForTimeout(100);
  }
  return worst;
}

async function open(browser, url) {
  const context = await browser.newContext({viewport: {width: 1600, height: 1100}});
  await context.addInitScript(() => localStorage.setItem('wps.welcomeDismissed', '1'));
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const sent = [];
  page.on('websocket', socket => socket.on('framesent', frame => {
    try { sent.push({at: Date.now(), message: JSON.parse(frame.payload)}); } catch (_) {}
  }));
  page.on('request', request => sent.push({at: Date.now(), url: request.url(), method: request.method()}));
  await page.goto(url);
  await page.waitForFunction(() => typeof jQuery !== 'undefined' && document.querySelector('.wps-terminal-host .cmd'));
  await idle(page, 60000);
  return {context, page, sent, errors};
}

async function setProgram(page, text) {
  await page.evaluate(text => document.querySelector('.source-pane .CodeMirror').CodeMirror.setValue(text), text);
}

// The shared database pane: its text, whether it is read-only, its badge and
// where it is.
function sharedDb(page) {
  return page.evaluate(() => {
    const pane = document.querySelector('#shared-db');
    const cm = pane.querySelector('.CodeMirror').CodeMirror;
    const rect = pane.getBoundingClientRect();
    const badge = document.querySelector('#shared-tab .wps-shared-badge');
    return {text: cm.getValue(), readOnly: cm.getOption('readOnly'), badge: badge ? badge.textContent : '',
      box: {x: rect.x, w: rect.width}};
  });
}

async function sharedDbLoaded(page) {
  await page.waitForFunction(() => {
    const badge = document.querySelector('#shared-tab .wps-shared-badge');
    return badge && !/loading/.test(badge.textContent);
  });
  return sharedDb(page);
}

// Keep the suite offline and exercise the public register separately from
// the local launcher tests. No discovery requests until the tab opens.
async function publicNetwork(page, sent, browserNode) {
  const hub = 'https://n0.elfenbenstornet.se';
  const calls = [];
  let offline = false;
  const directory = [
    {Id: 'n0', Status: 'up', Profile: 'relation', Url: hub},
    {Id: 'n3', Status: 'up', Profile: 'actor', Url: 'https://n3.elfenbenstornet.se', Implementation: "'SWI-Prolog'", Version: '"11.0.3"'},
    {Id: 'n5', Status: 'down', Profile: 'actor', Url: 'https://n5.elfenbenstornet.se'},
    {Id: 'other', Status: 'up', Profile: 'isotope', Url: 'javascript:alert(1)'}
  ];
  await page.route(hub + '/call?*', route => {
    const goal = new URL(route.request().url()).searchParams.get('goal');
    calls.push(goal);
    if (offline) return route.abort();
    const data = goal.includes('node_directory_row') ? directory :
      goal.includes('node_provides') ? [{Id: 'n3', Predicate: "'human/1'"}, {Id: 'n5', Predicate: "'human/1'"}] :
      [{Id: 'n3', Service: 'linda'}];
    return route.fulfill({headers: {'Access-Control-Allow-Origin': '*'}, json: {type: 'success', data}});
  });
  assert.equal(await page.innerText('#tab-network'), 'Network');
  assert(!sent.some(r => r.url && r.url.startsWith(hub + '/call')));
  await page.click('#tab-network');
  const node = id => page.locator('#network-nodes [data-key="node:' + id + '"]');
  await node('n3').click();
  assert.match(await page.innerText('#network-card'), /SWI-Prolog 11.0.3[\s\S]*linda/);
  assert.equal(await page.getAttribute('.wps-network-link', 'href'), 'https://n3.elfenbenstornet.se/studio');
  assert.equal(await page.isVisible('.wps-network-stage'), true);
  assert.match(await page.innerText('.wps-network-messages'), browserNode ? /Browser messages/ : /Terminal messages|This session/);
  assert.equal(await page.locator('#network-new-node,#network-shared,#network-seq-handshake,#network-run').count(), 0);
  await node('n5').click();
  assert.equal(await page.locator('.wps-network-link').count(), 0);
  await node('other').click();
  assert.equal(await page.locator('#network-insert,.wps-network-link').count(), 0);
  await node('other').click();
  if (!await page.isVisible('#network-profile')) await page.click('#network-find-title');
  await page.fill('#network-provides', 'human/1');
  assert.equal(await page.locator('.wps-network-node.match').count(), 2);
  await page.selectOption('#network-status', 'up');
  await page.selectOption('#network-profile', 'actor');
  await page.fill('#network-provides', 'linda');
  assert.deepEqual(await page.locator('.wps-network-node.match .name').allTextContents(), ['n3']);
  assert.equal(calls.length, 3);
  await page.click('#network-clear');
  await page.click('#tab-logger');
  offline = true;
  await page.click('#tab-network');
  await page.waitForSelector('#network-summary:has-text("last results")');
  assert.equal(await node('n3').count(), 1);
  assert(!sent.some(r => r.url && /\/(local-web|admin)\//.test(r.url)));
  await page.click('#tab-logger');
  offline = false;
}

async function remoteNode(browser, number) {
  const target = 'http://localhost:' + PORTS[number];
  const server = createServer({webRoot, target});
  const port = await listen(server);
  const {context, page, sent, errors} = await open(browser, 'http://localhost:' + port + '/studio');
  const label = 'N' + number;
  const row = (check, extra) => rows.push(Object.assign({node: label, check, passed: true}, extra || {}));
  try {
    const status = await page.textContent('#status');
    const transport = /Transport: (\w+)/.exec(status)[1];
    assert.match(status, new RegExp('Node: ' + label + ' \\('), status);
    row('status bar: ' + status.replace(/\s+/g, ' ').trim());

    await publicNetwork(page, sent, false);
    row('public Network tab and offline fallback');
    await run(page, 'X = diagram_probe.');
    await page.click('#tab-network');
    const stage = page.locator('.wps-network-stage');
    if (await page.locator('#network-seq-nodes').count()) {
      assert.equal(await page.getAttribute('#network-seq-actors', 'aria-pressed'), 'true');
      await page.click('#network-seq-nodes');
    }
    await stage.locator('.lws-msg.rep[data-kind="success"]').first().waitFor();
    assert.ok(await stage.locator('.lws-msg.req').count());
    assert.match(await stage.textContent(), /success/);
    assert.doesNotMatch(await stage.textContent(), /diagram_probe/);
    await page.click('#network-seq-clear');
    await page.waitForFunction(() => !document.querySelector('.wps-network-stage .lws-msg'));
    await page.click('#tab-logger');
    row('native sequence shows requests and replies without payloads');

    // The node's shared database, read-only, left of the editor.
    if (await page.getAttribute('#toggle-shared', 'aria-pressed') === 'false') await page.click('#toggle-shared');
    const shared = await sharedDbLoaded(page);
    const editorBox = await box(page, '.source-pane .code-wrap');
    assert.match(shared.text, /ancestor_descendant/);
    assert.deepEqual([shared.readOnly, shared.badge], [true, 'read-only']);
    assert.ok(shared.box.x + shared.box.w <= editorBox.x, 'left of the editor');
    assert.equal((await page.textContent('#shared-tab .wps-shared-heading')).trim(), 'Shared DB · ' + label);
    assert.deepEqual(await page.evaluate(() => ['#shared-reload', '#shared-search', '#shared-new', '#shared-apply']
      .map(id => !!document.querySelector(id))), [true, true, false, false], 'Reload and Find only');
    row('shared database: read-only, left of the editor, with Reload and Find');

    // The node menu: what the node announces, and N1 to N4 as /studio pages.
    await page.click('#node-menu');
    const menu = await page.evaluate(() => ({
      notes: [...document.querySelectorAll('.wps-menu-note')].map(n => n.textContent),
      nodes: [...document.querySelectorAll('#node-menu-list a')].filter(a => /^N\d$/.test(a.textContent.trim()))
        .map(a => [a.textContent.trim(), a.getAttribute('href'), a.getAttribute('aria-current')])
    }));
    assert.deepEqual(menu.nodes.map(n => n[0]), ['N1', 'N2', 'N3', 'N4']);
    assert.ok(menu.nodes.every(n => /\/studio$/.test(n[1])), JSON.stringify(menu.nodes));
    assert.deepEqual(menu.nodes.filter(n => n[2] === 'page').map(n => n[0]), [label]);
    assert.match(menu.notes.join(' | '), /^Node: \w+ \| Principal: .+ \| Auth: \w+$/);
    await page.keyboard.press('Escape');
    assert.equal(await page.$('#node-menu-list'), null, 'Escape closes the menu');
    row('node menu: ' + menu.notes.join(', '));

    // The editor's program is loaded with the first query, then answers page.
    await setProgram(page, 'colour(red).\ncolour(green).\ncolour(blue).\n');
    let output = await run(page, 'colour(X).');
    assert.equal(output, '?- colour(X).');
    assert.equal(await page.textContent('#terminal-state'), 'More answers');
    assert.equal(await page.evaluate(() => jQuery('.wps-terminal-host').terminal().get_prompt()), 'X = red ');
    await page.evaluate(() => jQuery('.wps-terminal-host').terminal().exec(';'));
    await page.waitForTimeout(200);
    await idle(page);
    await page.evaluate(() => jQuery('.wps-terminal-host').terminal().exec(''));
    await page.waitForTimeout(200);
    await idle(page);
    output = await shown(page);
    assert.ok(output.endsWith('X = red ;\nX = green.'), output);
    output = await run(page, 'Y = $X.');
    assert.ok(output.endsWith('Y = green.'), output);
    // A changed program: a new session on ACTOR and ISOTOPE; on ISOBASE it goes with the request.
    await setProgram(page, 'colour(black).\n');
    output = await run(page, 'colour(X).');
    assert.ok(output.endsWith('X = black.'), output);
    assert.equal(/% Spawned new session and loaded/.test(output), transport !== 'ISOBASE', output);
    row('editor program, paging, $X and a changed program');

    if (transport === 'ACTOR') {
      await chartRun(page, row);
      await setProgram(page, 'colour(black).\n');
    }

    if (transport === 'ISOBASE') {
      assert.equal(await page.isDisabled('button:has-text("Abort")'), true, 'Abort is disabled at an idle prompt');
      output = await run(page, 'write(a).');
      assert.match(output, /Unknown procedure: write\/1/, output);
      row('ISOBASE: no output predicates');
      await page.click('#mode-sxml');
      await page.waitForSelector('#toolbar-run');
      assert.deepEqual([await page.isDisabled('#toolbar-run'), await page.getAttribute('#toolbar-run', 'aria-label'), await page.isDisabled('#terminal-stop')],
        [true, 'Run', true]);
      await page.click('#mode-prolog');
      row('ISOBASE: empty prompt disables Run in Statechart mode');
      return;
    }

    await setProgram(page, '');
    for (const [goal, expected, only] of streamCases) {
      if (only && only.toUpperCase() !== transport) continue;
      const answer = goal.startsWith('self(Me)') ? 'Me =' : 'true.';
      output = await run(page, goal);
      assert.ok(output.includes('\n' + expected + '\n' + answer), JSON.stringify({node: label, goal, expected, output}));
      row(goal);
    }

    // A time/1 report is one green "% N seconds elapsed" line.
    output = await run(page, 'time(true).');
    const timing = await page.evaluate(() => {
      const lines = document.querySelectorAll('.wps-terminal-host .wps-terminal-timing');
      const last = lines[lines.length - 1];
      return last ? {text: last.textContent.replace(/ /g, ' '), color: getComputedStyle(last.querySelector('span') || last).color} : null;
    });
    assert.ok(timing && /^% \d+\.\d{3} seconds elapsed$/.test(timing.text), JSON.stringify({timing, output}));
    assert.ok(/\ntrue\.$/.test(output) && !/seconds wall|inferences/.test(output), output);
    assert.match(timing.color, /^rgb\((122, 226, 161|21, 128, 61)\)$/, 'green: ' + timing.color);
    row('time/1 green elapsed line');

    // A burst of output must neither freeze the page nor bloat the logger.
    const lines = 5000;
    await page.evaluate(n => {
      const term = jQuery('.wps-terminal-host').terminal();
      term.clear();
      term.exec(`between(1,${n},I), writeln(I), fail ; true.`);
    }, lines);
    const burstRoundTrip = await maxRoundTrip(page, 1500);
    await idle(page, 60000);
    const burst = {output: await shown(page), logEntries: await page.evaluate(() => document.querySelectorAll('.wps-logger-item').length)};
    assert.ok(burst.output.endsWith(`\n${lines - 1}\n${lines}\ntrue.`), burst.output.slice(-80));
    assert.ok(burstRoundTrip < 1000, `page blocked ${burstRoundTrip} ms during burst`);
    assert.ok(burst.logEntries <= 1000, `logger holds ${burst.logEntries} entries`);
    row(`${lines}-line burst`, {roundTripMs: burstRoundTrip, logEntries: burst.logEntries});

    // During endless output the Abort button must still respond at once.
    await page.evaluate(() => {
      const term = jQuery('.wps-terminal-host').terminal();
      term.clear();
      term.exec('between(1,inf,I), writeln(I), fail.');
    });
    await page.waitForTimeout(1500);
    const floodRoundTrip = await maxRoundTrip(page, 1500);
    const clickedAt = Date.now();
    await page.getByRole('button', {name: 'Abort', exact: true}).click({timeout: 2000});
    await page.waitForTimeout(500);
    const abort = sent.find(entry => entry.at >= clickedAt &&
      (/abort/.test((entry.message && entry.message.command) || '') || /\/toplevel_abort$/.test(entry.url || '')));
    assert.ok(abort, 'no abort sent within 500 ms of the click');
    assert.ok(floodRoundTrip < 1000, `page blocked ${floodRoundTrip} ms during flood`);
    row('abort under flood', {roundTripMs: floodRoundTrip, abortSentMs: abort.at - clickedAt});
    // As in terminal_output_browser.cjs, how quickly the node stops sending
    // the output already under way is a node property, not checked here: the
    // local N3 sent 30,000 to 50,000 more lines after Abort, for 23 to 50
    // seconds. The terminal's recovery after Abort is tested in
    // studio_toplevel_runtime.cjs.
  } finally {
    assert.deepEqual(errors, [], 'no page errors on ' + label);
    await context.close();
    server.close();
    server.closeAllConnections();
  }
}

// The page box of what the selector finds, or null when it is not shown.
function box(page, selector) {
  return page.evaluate(selector => {
    const element = document.querySelector(selector);
    const rect = element && element.getBoundingClientRect();
    return rect && rect.width && rect.height ? {x: rect.x, y: rect.y, w: rect.width, h: rect.height} : null;
  }, selector);
}

// Vertical workspace with a dedicated, resizable Terminal.
async function layout(page, row) {
  const view = () => page.evaluate(() => [document.body.dataset.view, document.body.dataset.layout]);
  assert.deepEqual(await view(), ['source', 'vertical']);
  assert.deepEqual(await page.$$eval('#side-panel [role=tab]', tabs => tabs.map(tab => tab.id)), ['tab-logger', 'tab-network', 'tab-settings']);
  let editor = await box(page, '.source-pane .code-wrap');
  let terminal = await box(page, '.wps-terminal-host');
  const pane = await box(page, '.editor-pane');
  const side = await box(page, '#side-panel');
  assert.ok(editor && terminal, 'editor and terminal are shown');
  assert.ok(terminal.x >= editor.x + editor.w - 1, 'the terminal is beside the editor');
  assert.ok(terminal.x + terminal.w <= pane.x + pane.w + 1 && pane.x + pane.w <= side.x + 1, 'the terminal is in the editor pane');
  // The terminal's toolbar is the editor's kind: grouped icon buttons, as tall.
  const tools = await box(page, '.wps-terminal-toolbar');
  const source = await box(page, '.source-pane .source-toolbar');
  assert.ok(Math.abs(tools.y - source.y) < 1 && Math.abs(tools.h - source.h) < 1, 'the toolbars line up');
  assert.deepEqual(await page.$$eval('.wps-terminal-toolbar .toolbar-group button.icon-only', buttons => buttons.map(b => b.id)),
    ['terminal-queries', 'terminal-history', 'toolbar-run', 'terminal-next', 'terminal-stop', 'terminal-abort', 'terminal-flush', 'terminal-clear', 'terminal-restart']);
  assert.ok((await box(page, '#toolbar-run')).w < 40, 'icon buttons');
  const first = await box(page, '#toolbar-run');
  const last = await box(page, '#terminal-restart');
  assert.ok(first.x >= tools.x && last.x + last.w <= tools.x + tools.w, 'all terminal controls fit');
  assert.equal(await page.textContent('#terminal-heading #terminal-state'), 'Ready for query');
  assert.equal(await page.locator('.statusbar #terminal-state').count(), 0);
  // The first lines of text begin level, and both panes share one scrollbar style.
  const tops = await page.evaluate(() => [document.querySelector('.source-pane .CodeMirror-lines'), document.querySelector('.wps-terminal-host .terminal-scroller')]
    .map(e => e.getBoundingClientRect().y + parseFloat(getComputedStyle(e).paddingTop)));
  assert.ok(Math.abs(tops[0] - tops[1]) < 1, 'the text begins level: ' + tops);
  assert.ok(Math.abs(tops[1] - (tools.y + tools.h) - 8) < 1, '8px below the toolbar, as in SXML Studio: ' + tops[1]);
  const heights = await page.evaluate(() => ['.source-pane .CodeMirror', '.wps-terminal-host .terminal-output > div > div']
    .map(selector => getComputedStyle(document.querySelector(selector)).lineHeight));
  assert.equal(heights[0], heights[1], 'the lines are as far apart');
  const bars = await page.$$eval('.source-pane .CodeMirror-vscrollbar, .wps-terminal-host .terminal-scroller',
    elements => elements.map(e => getComputedStyle(e).scrollbarColor + ' / ' + getComputedStyle(e).scrollbarWidth));
  assert.equal(bars[0], bars[1]);
  row('layout: terminal beside the editor, Logger and Settings in the side panel, icon toolbars, state in the status bar, text level and as far apart, one scrollbar style');

  assert.equal(await page.locator('#tab-terminal, #examples-panel').count(), 0);
  await page.focus('#terminal-divider');
  await page.keyboard.press('ArrowLeft');
  const wider = await box(page, '#terminal');
  assert.ok(wider.w > terminal.w + 15);
  await page.reload();
  await page.waitForSelector('.wps-terminal-host .cmd');
  await idle(page, 60000);
  assert.ok(Math.abs((await box(page, '#terminal')).w - wider.w) < 2);
  if (await page.getAttribute('#toggle-shared', 'aria-pressed') === 'true') await page.click('#toggle-shared');
  row('layout: Terminal width is kept after reload');
}

// SXML editors share one document and leave the Terminal in place.
async function sxmlMode(page, row) {
  const cm = () => page.evaluate(() => document.querySelector('.source-pane .CodeMirror').CodeMirror.getValue());
  const setChart = text => page.evaluate(text => document.querySelector('.source-pane .CodeMirror').CodeMirror.setValue(text), text);
  const states = () => page.evaluate(() => document.querySelectorAll('#chart svg.chart g.state').length);
  const sideTabs = () => page.$$eval('#side-panel [role=tab]', tabs => tabs.map(tab => tab.id + (tab.getAttribute('aria-selected') === 'true' ? '*' : '')));
  const where = () => page.evaluate(() => document.querySelector('.wps-terminal-host').closest('#side-terminal') ? 'side' : 'pane');
  const program = await cm();
  assert.match(await run(page, 'X = 7.'), /\nX = 7\.$/);
  assert.deepEqual(await page.$$eval('.wps-mode-tabs [role=tab]', tabs => tabs.map(t => t.id + ':' + t.getAttribute('aria-selected'))),
    ['mode-prolog:true', 'mode-sxml:false', 'mode-hub:false']);
  // Exercise the cross-origin workspace without relying on the public service.
  const hubUrl = '**/discovery-hub?embed=studio';
  assert.equal(await page.locator('#discovery-hub').count(), 0);
  await page.route(hubUrl, route => route.fulfill({ contentType: 'text/html', body: '<input id="cap">' }));
  try {
    await page.locator('#mode-prolog').press('End');
    const filter = page.frameLocator('#discovery-hub').locator('#cap');
    await filter.fill('human/1');
    assert.equal(await page.isVisible('main.studio'), false);
    await page.locator('#mode-hub').press('ArrowRight');
    assert.equal(await cm(), program);
    assert.match(await shown(page), /X = 7\./);
    await page.click('#mode-hub');
    assert.equal(await filter.inputValue(), 'human/1');
    await page.locator('#mode-hub').press('ArrowLeft');
    row('Discovery Hub keeps filters and preserves the program and Terminal');
  } finally {
    await page.unroute(hubUrl);
  }
  await page.waitForFunction(() => document.querySelector('#chart svg.chart g.state'));
  assert.match(await cm(), /<statechart version="0.2"/, 'a new chart');
  assert.deepEqual([await page.textContent('#filename'), await where(), await sideTabs()],
    ['untitled.xml', 'pane', ['tab-logger*', 'tab-network', 'tab-settings']]);
  assert.ok(await box(page, '#terminal .wps-terminal-host'));
  assert.ok(await box(page, '#diagram .chart-host'));
  assert.equal(await page.getAttribute('#source-divider','aria-orientation'), 'vertical');
  for (const view of ['diagram','source','split']) {
    await page.click('.view-switch [data-view=' + view + ']');
    assert.ok(await box(page, '#terminal .wps-terminal-host'));
    assert.ok(await box(page, '#open'));
    assert.equal(await page.locator('#document-tools').count(), 1);
    const tools = view === 'diagram' ? '.chart-toolbar' : '.source-pane .source-toolbar';
    assert.deepEqual(await page.$$eval(tools + ' button', bs => bs.slice(0, 3).map(b => b.id)), ['undo', 'redo', 'new']);
    assert.ok(await page.isVisible(view === 'diagram' ? '.chart-toolbar #open' : '.source-pane #open'));
    assert.equal(!!await box(page, '#diagram'), view !== 'source');
    assert.equal(!!await box(page, '.source-pane'), view !== 'diagram');
  }
  await page.click('.view-switch [data-view=split]');
  await page.click('#split-menu [data-split=below]');
  assert.equal(await page.getAttribute('#source-divider','aria-orientation'), 'horizontal');
  assert.equal(await page.getAttribute('#terminal-divider','aria-orientation'), 'vertical');
  await page.click('.view-switch [data-view=split]');
  await page.click('#split-menu [data-split=beside]');
  assert.ok(await box(page, '#source-format'), 'Format XML');
  let output = await run(page, 'Y is $X + 1.');
  assert.match(output, /\nY = 8\.$/, output);
  output = await run(page, 'once(p(X)).');
  assert.match(output, /\nX = 1\.$/, 'the program is still loaded: ' + output);
  row('SXML mode: chart, diagram, and the same terminal session beside both editors');

  await setChart('<statechart version="0.2" initial="idle">\n    <state id="idle">\n        <go on="start" to="busy"/>\n    </state>\n' +
    '    <state id="busy">\n        <go on="done" to="idle"/>\n    </state>\n</statechart>\n');
  await page.waitForFunction(() => document.querySelectorAll('#chart svg.chart g.state').length === 2);
  assert.equal(await page.evaluate(() => document.querySelector('#problems').hidden), true);
  await setChart('<statechart version="0.2" initial="idle">\n    <state id="idle">\n</statechart>\n');
  await page.waitForFunction(() => !document.querySelector('#problems').hidden);
  assert.match(await page.textContent('#problems'), /Not well-formed XML/);
  assert.equal(await states(), 2, 'the last drawing stays');
  assert.ok(await page.evaluate(() => document.querySelector('#chart').classList.contains('stale') && !!document.querySelector('.source-pane .err-line')));
  await setChart('<statechart initial="idle"><state id="idle"/></statechart>');
  await page.waitForFunction(() => /needs version/.test(document.querySelector('#problems').textContent));
  await page.click('#problems button');
  assert.equal(await page.evaluate(() => document.querySelector('.source-pane .CodeMirror').CodeMirror.getCursor().line), 0, 'the problem\'s line');
  row('SXML mode: the diagram follows the source, and problems are listed under it');

  await setChart('<statechart version="0.2" initial="a"><state id="a"><go on="t" to="b"/></state><state id="b"/></statechart>');
  for (const [width,numbers] of [[2, false], [4, true]]) {
    await page.evaluate(([width,numbers])=>{
      webPrologStudio.setEditorPref('lineNumbers',numbers);
      webPrologStudio.setEditorPref('tabWidth',width);
    },[width,numbers]);
    await page.click('#source-format');
    const lines=(await cm()).split('\n');
    assert.equal(lines[1].indexOf('<state '),width);
    assert.equal(lines[2].indexOf('<go '),2*width);
    const inset=await page.evaluate(()=>{
      const editor=document.querySelector('.source-pane .CodeMirror').CodeMirror;
      return Math.round(editor.charCoords({line:0,ch:0},'window').left-editor.getWrapperElement().getBoundingClientRect().left);
    });
    assert.ok(numbers ? inset > 12 : inset === 12, 'editor inset ' + inset);
  }
  await page.waitForFunction(() => document.querySelectorAll('#chart svg.chart g.state').length === 2);
  const zoom = await page.textContent('#zoom');
  await page.click('#zoom-in');
  assert.notEqual(await page.textContent('#zoom'), zoom);
  await page.click('#fit');
  await page.click('#export');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#export-svg')]);
  assert.equal(download.suggestedFilename(), 'untitled.svg');
  const svg = fs.readFileSync(await download.path(), 'utf8');
  assert.match(svg, /^<\?xml[\s\S]*<svg[\s\S]*class="state/, 'a standalone drawing');
  await page.click('#export');
  const [png] = await Promise.all([page.waitForEvent('download'), page.click('#export-png')]);
  assert.equal(png.suggestedFilename(), 'untitled.png');
  assert.equal(fs.readFileSync(await png.path()).subarray(1, 4).toString(), 'PNG');
  row('SXML mode: Format XML, zoom, and Save diagram as SVG and PNG');

  output = await run(page, 'statechart_spawn(Pid, [src_text(<editor>)]).');
  // The Terminal can wrap lines in a narrow pane.
  assert.match(output.replace(/\n/g, ''), /% <editor> expanded from "untitled\.xml"\.Pid = \S+\.$/, output);
  row('SXML mode: src_text(<editor>) sends the chart from the dedicated Terminal');

  // The chart is kept across a reload, in SXML mode.
  const chart = await cm();
  await page.reload();
  await page.waitForFunction(() => typeof jQuery !== 'undefined' && document.querySelector('#terminal .wps-terminal-host .cmd'));
  await idle(page, 60000);
  await page.waitForFunction(() => document.querySelectorAll('#chart svg.chart g.state').length === 2);
  assert.deepEqual([await cm(), await page.getAttribute('#mode-sxml', 'aria-selected'), await sideTabs()],
    [chart, 'true', ['tab-logger*', 'tab-network', 'tab-settings']]);
  row('SXML mode: kept across a reload');

  // Back to Web Prolog: the program, and the terminal in the pane.
  await page.click('#mode-prolog');
  assert.deepEqual([await cm(), await where(), await sideTabs()], [program, 'pane', ['tab-logger*', 'tab-network', 'tab-settings']]);
  assert.ok(await box(page, '#terminal .wps-terminal-host'));
  assert.equal(await page.locator('.view-switch [data-view]').count(), 0);
  assert.match(await run(page, 'once(p(X)).'), /\nX = 1\.$/);
  row('SXML mode: back to Web Prolog');
}

// A running chart, in SXML mode: the diagram follows the chart spawned from
// the editor, lights its state and the transition taken, and a click on a
// transition sends its event through the terminal.
async function chartRun(page, row, browserNode = false) {
  const setChart = text => page.evaluate(text => document.querySelector('.source-pane .CodeMirror').CodeMirror.setValue(text), text);
  const clickTransition = event => page.evaluate(event => {
    const label = [...document.querySelectorAll('#chart svg.chart g.tlabel')].find(g => g.textContent.trim().split(' / ')[0] === event);
    const rect = label.getBoundingClientRect();
    return {x: rect.x + rect.width / 2, y: rect.y + rect.height / 2};
  }, event).then(point => page.mouse.click(point.x, point.y));
  const lit = () => page.evaluate(() => ({
    active: [...document.querySelectorAll('#chart svg.chart g.state.active')].map(g => g.getAttribute('data-state')),
    fired: [...document.querySelectorAll('#chart svg.chart g.tlabel.fired')].map(g => g.textContent.trim())}));
  await page.click('#mode-sxml');
  await setChart('<statechart version="0.2" initial="idle">\n    <state id="idle">\n        <go on="start" to="busy"/>\n    </state>\n' +
    '    <state id="busy">\n        <go on="done" to="idle"/>\n    </state>\n</statechart>\n');
  await page.waitForFunction(() => document.querySelectorAll('#chart svg.chart g.state').length === 2);
  // The mobile terminal uses contenteditable="" instead of a textarea.
  assert.deepEqual(await page.evaluate(() => {
    const field = document.createElement('div');
    field.setAttribute('contenteditable', '');
    document.body.append(field);
    function space(target) {
      const options = {key: ' ', code: 'Space', bubbles: true, cancelable: true};
      const allowed = target.dispatchEvent(new KeyboardEvent('keydown', options));
      target.dispatchEvent(new KeyboardEvent('keyup', options));
      return allowed;
    }
    try { return [space(field), space(document.querySelector('#chart svg.chart'))]; }
    finally { field.remove(); }
  }), [true, false], 'Space types in the mobile terminal and pans on the chart');
  assert.equal(await following(page), false, 'no chart followed yet');
  let output = await run(page, 'statechart_spawn(Pid, [src_text(<editor>)]).');
  assert.match(output.replace(/\n/g, ''), /Pid = \S+\.$/, output);
  await activeIs(page, 'idle');
  assert.equal(await following(page), true);
  assert.deepEqual(await lit(), {active: ['idle'], fired: []});
  const oldPid = /Pid = (\d+)/.exec(output)[1];
  assert.equal(await page.textContent('#chart-run-controls code'), 'PID ' + oldPid);
  row('running chart: the diagram follows the chart spawned from the editor');

  await page.evaluate(() => jQuery('.wps-terminal-host').terminal().clear());
  await clickTransition('start');
  await activeIs(page, 'busy');
  await idle(page);
  output = (await shown(page)).replace(/\n/g, '');
  assert.match(output, /\?- \S+ ! start\.true\.$/, output);
  assert.deepEqual(await lit(), {active: ['busy'], fired: ['start']});
  await clickTransition('done');
  await activeIs(page, 'idle');
  assert.deepEqual(await lit(), {active: ['idle'], fired: ['done']});
  row('running chart: a click on a transition sends its event, and the diagram follows');

  // Changing the chart's states stops the following; Stop following too.
  await page.evaluate(() => {
    const cm = document.querySelector('.source-pane .CodeMirror').CodeMirror;
    cm.setValue(cm.getValue().replace(/busy/g, 'working'));
  });
  await page.waitForSelector('#chart-run-status', {state: 'detached'});
  assert.deepEqual((await lit()).active, []);
  await page.waitForSelector('.wps-detached');
  assert.equal(await page.getAttribute('.wps-detached > div', 'data-pid'), oldPid);
  assert.ok(await page.isDisabled('#terminal-abort'));
  row('running chart: a changed source detaches the old PID without claiming termination');

  await page.evaluate(() => jQuery('.wps-terminal-host').terminal().clear());
  await chooseQuery(page);
  await activeIs(page, 'idle');
  await idle(page);
  await page.click('#terminal-abort');
  await page.waitForSelector('#chart-run-status', {state: 'detached'});
  await idle(page);
  output = await shown(page);
  assert.match(output.replace(/\n/g, ''), /\?- statechart_spawn\(Pid, \[src_text\(<editor>\)\]\)\..*Pid = (\S+)\.\?- statechart_halt\(\1, _, 1\)\.true\.$/, output);
  assert.deepEqual((await lit()).active, [], 'Stop ends the following');
  row('running chart: Queries spawns the chart from the editor and Stop halts it');

  // A datamodel and initial onentry content are traced before the chart's
  // first configuration (examples 04, 09 and 10); the chart is still followed.
  // On the browser node its datamodel note shows the chart's facts, as SXML
  // Studio's does (examples 08 and 09); only that runtime traces them.
  const note = () => page.evaluate(() => [...document.querySelectorAll('#chart svg.chart g.note')].map(g => g.textContent).join(' '));
  await setChart('<statechart version="0.2" initial="start">\n    <datamodel>\n        :- dynamic seed/1.\n    </datamodel>\n' +
    '    <state id="start">\n        <onentry>assertz(seed(1))</onentry>\n        <go on="next" to="start">assertz(seed(2))</go>\n    </state>\n</statechart>\n');
  await page.waitForFunction(() => document.querySelectorAll('#chart svg.chart g.state').length === 1);
  await page.waitForSelector('#chart-run-status', {state: 'detached'});
  await chooseQuery(page);
  await activeIs(page, 'start');
  await idle(page);
  assert.equal(await following(page), true);
  assert.equal(await page.isDisabled('#terminal-stop'), true, 'Stop is reserved for more answers');
  if (browserNode) {
    await page.waitForFunction(() => /seed\(1\)\./.test([...document.querySelectorAll('#chart svg.chart g.note')].map(g => g.textContent).join(' ')));
    assert.doesNotMatch(await note(), /dynamic/);
    await clickTransition('next');
    await page.waitForFunction(() => /seed\(2\)\./.test([...document.querySelectorAll('#chart svg.chart g.note')].map(g => g.textContent).join(' ')));
    await idle(page);
  }
  await page.click('#terminal-abort');
  await page.waitForSelector('#chart-run-status', {state: 'detached'});
  await idle(page);
  if (browserNode) {
    await page.waitForFunction(() => /dynamic seed\/1/.test([...document.querySelectorAll('#chart svg.chart g.note')].map(g => g.textContent).join(' ')));
    assert.doesNotMatch(await note(), /seed\(1\)/, 'Stop shows the datamodel\'s source again');
  }
  await page.click('.wps-detached button:first-of-type');
  await page.waitForSelector('.wps-detached', {state: 'detached'});
  await idle(page);
  assert.ok((await shown(page)).includes('statechart_halt(' + oldPid + ', _, 1).'));
  row('a detached chart can be halted by its original PID after another run');
  row('running chart: a chart whose datamodel and onentry are traced before its first configuration is followed' +
    (browserNode ? ', and its datamodel note shows its facts' : ''));
  await page.click('#mode-prolog');
}

// Editing a chart in SXML mode, as in SXML Studio: the Inspector, on-canvas
// editing, the state toolbar, Delete, Undo and Redo, direction, spacing,
// the cursor and the selection, a nested chart, and no editing while a
// chart is followed.
async function chartEditing(page, row) {
  const cm = () => page.evaluate(() => document.querySelector('.source-pane .CodeMirror').CodeMirror.getValue());
  const setChart = text => page.evaluate(text => document.querySelector('.source-pane .CodeMirror').CodeMirror.setValue(text), text);
  const sideTabs = () => page.$$eval('#side-panel [role=tab]', tabs => tabs.map(tab => tab.id + (tab.getAttribute('aria-selected') === 'true' ? '*' : '')));
  const states = () => page.$$eval('#chart svg.chart g.state', groups => groups.map(g => g.getAttribute('data-state')));
  const clickState = async (id, double) => {
    const point = await page.evaluate(([id, double]) => {
      const g = document.querySelector('#chart svg.chart g.state[data-state="' + id + '"]');
      const name = g.querySelector('.name');
      const r = (double && name ? name : g).getBoundingClientRect();
      return {x: r.x + r.width / 2, y: double && name ? r.y + r.height / 2 : r.y + 10};
    }, [id, !!double]);
    if (double) await page.mouse.dblclick(point.x, point.y);
    else await page.mouse.click(point.x, point.y);
  };
  const settle = () => page.waitForTimeout(400);
  await page.click('#mode-sxml');
  await setChart('<statechart version="0.2" initial="idle">\n    <state id="idle">\n        <go on="start" to="busy"/>\n    </state>\n' +
    '    <state id="busy">\n        <go on="done" to="idle"/>\n    </state>\n    <final id="end"/>\n</statechart>\n');
  await page.waitForFunction(() => document.querySelectorAll('#chart svg.chart g.state').length === 3);
  assert.deepEqual(await sideTabs(), ['tab-logger*', 'tab-network', 'tab-settings']);

  // A click selects: the Inspector shows the state, and its lines are marked.
  const beforeInspector = await page.locator('#chart').boundingBox();
  await clickState('busy');
  await settle();
  assert.deepEqual(await sideTabs(), ['tab-logger*', 'tab-network', 'tab-settings']);
  assert.equal(await page.inputValue('#inspector #state-id'), 'busy');
  assert.ok(await page.evaluate(() => document.querySelectorAll('.source-selection-gutter').length > 0), 'the selection is marked in the source');
  assert.deepEqual(await page.$$eval('#chart .state-bar button', b => b.map(x => x.dataset.action)), ['child', 'transition', 'connect', 'delete']);
  // The Inspector renames, with references; Undo and Redo take it back and again.
  assert.ok(await page.isVisible('#chart-inspector'));
  assert.deepEqual(await page.locator('#chart').boundingBox(), beforeInspector);
  const canvas = await page.locator('.wps-chart-area').boundingBox();
  const panel = await page.locator('#chart-inspector').boundingBox();
  assert.ok(Math.abs(canvas.width - panel.width) < 1 && Math.abs(canvas.y + canvas.height - panel.y - panel.height) < 1);
  const handle = await page.locator('.inspect-handle').boundingBox();
  await page.mouse.move(handle.x + 30, handle.y + 14);
  await page.mouse.down();
  await page.mouse.move(handle.x + 30, handle.y + 54);
  await page.mouse.up();
  assert.ok((await page.locator('.inspect-handle').boundingBox()).y > handle.y);
  const resized = await page.locator('#chart-inspector').boundingBox();
  await page.mouse.click(canvas.x + 5, canvas.y + 5);
  await page.waitForSelector('#chart-inspector', {state: 'hidden'});
  // Move the state below the future panel edge. Only vertical pan should change.
  const busy = page.locator('#chart g.state[data-state="busy"]');
  const placement = () => busy.evaluate(el => {
    const matrix = el.getScreenCTM();
    return {zoom: matrix.a, x: matrix.e};
  });
  const original = await placement();
  const start = await busy.boundingBox();
  await page.mouse.move(canvas.x + 5, canvas.y + 5);
  await page.mouse.down();
  await page.mouse.move(canvas.x + 5, canvas.y + 5 + resized.y + 20 - start.y);
  await page.mouse.up();
  await page.waitForSelector('#chart-inspector', {state: 'hidden'});
  await clickState('busy');
  await settle();
  const shown = await busy.boundingBox();
  assert.ok(shown.y + shown.height <= resized.y);
  assert.deepEqual(await placement(), original);
  assert.equal((await page.locator('#chart-inspector').boundingBox()).height, resized.height);
  await page.keyboard.press('Escape');
  await page.waitForSelector('#chart-inspector', {state: 'hidden'});
  await page.locator('.wps-chart-nav').press('Enter');
  await settle();
  assert.equal(await page.inputValue('#state-id'), 'busy');
  await page.fill('#inspector #state-id', 'working');
  await page.press('#inspector #state-id', 'Enter');
  await page.getByRole('button', {name: 'Close Inspector'}).click();
  await page.waitForFunction(() => /<state id="working">/.test(document.querySelector('.source-pane .CodeMirror').CodeMirror.getValue()));
  assert.match(await cm(), /<go on="start" to="working"\/>/);
  assert.deepEqual(await states(), ['idle', 'working', 'end']);
  await page.click('#undo');
  await page.waitForFunction(() => document.querySelector('#chart svg.chart g.state[data-state="busy"]'));
  assert.doesNotMatch(await cm(), /working/);
  await page.click('#redo');
  await page.waitForFunction(() => document.querySelector('#chart svg.chart g.state[data-state="working"]'));
  row('editing: the Inspector shows the state clicked and renames it; Undo and Redo');

  // On the canvas: a double-click renames; the state toolbar adds a
  // transition to a new state, named in place, undone as one edit.
  await clickState('working', true);
  await page.waitForSelector('#chart .inplace input');
  assert.equal(await page.inputValue('#chart .inplace input'), 'working');
  await page.fill('#chart .inplace input', 'busy');
  await page.press('#chart .inplace input', 'Enter');
  await page.waitForFunction(() => document.querySelector('#chart svg.chart g.state[data-state="busy"]'));
  await clickState('idle');
  await settle();
  await page.click('#chart .state-bar button[data-action="transition"]');
  await page.waitForSelector('#chart .inplace input');
  await page.keyboard.type('go');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => /on="go"/.test(document.querySelector('.source-pane .CodeMirror').CodeMirror.getValue()));
  assert.match(await cm(), /<go to="s0" on="go"\/>[\s\S]*<state id="s0"\/>/);
  await page.click('#undo');
  await page.waitForFunction(() => !/s0/.test(document.querySelector('.source-pane .CodeMirror').CodeMirror.getValue()));
  // Delete removes the selected state; Ctrl or Command + Z in the diagram brings it back.
  await clickState('end');
  await settle();
  await page.keyboard.press('Delete');
  await page.waitForFunction(() => !/id="end"/.test(document.querySelector('.source-pane .CodeMirror').CodeMirror.getValue()));
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
  await page.waitForFunction(() => /id="end"/.test(document.querySelector('.source-pane .CodeMirror').CodeMirror.getValue()));
  row('editing: rename on the canvas, a new transition and state named in place, Delete, and undo');

  // Direction is kept in the document; spacing in the browser.
  await page.click('#direction');
  await page.waitForFunction(() => /"@direction": "DOWN"/.test(document.querySelector('.source-pane .CodeMirror').CodeMirror.getValue()));
  assert.equal(await page.getAttribute('#direction', 'aria-label'), 'Arrange the diagram horizontally');
  await page.click('#spacing-h-toggle');
  await page.$eval('#spacing-horizontal', input => { input.value = '80'; input.dispatchEvent(new Event('input', {bubbles: true})); });
  await page.waitForFunction(() => document.querySelector('#spacing-horizontal-value').textContent === '80%');
  assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('wps.diagram.v1'))).horizontalSpacing, 80);
  await page.click('#spacing-reset-horizontal');
  await page.keyboard.press('Escape');
  await page.click('#layout-toggle');
  assert.equal(await page.inputValue('#layout-effort'), '7');
  const title = await page.locator('#layout-title').boundingBox();
  const layout = await page.locator('#layout-popover').boundingBox();
  await page.mouse.move(title.x + 20, title.y + 20);
  await page.mouse.down();
  await page.mouse.move(title.x + 90, title.y + 20);
  await page.mouse.up();
  const moved = await page.locator('#layout-popover').boundingBox();
  assert.ok(Math.abs(moved.x - layout.x - 70) < 1, JSON.stringify({layout, moved}));
  await page.press('#layout-title', 'ArrowLeft');
  assert.equal((await page.locator('#layout-popover').boundingBox()).x, moved.x - 12);
  await page.keyboard.press('Escape');
  await page.click('#layout-toggle');
  await page.click('#layout-toggle');
  await page.click('#direction');
  await page.waitForFunction(() => !/@direction/.test(document.querySelector('.source-pane .CodeMirror').CodeMirror.getValue()));
  // The cursor in the source selects what it is in.
  await page.evaluate(() => {
    const c = document.querySelector('.source-pane .CodeMirror').CodeMirror;
    c.focus();
    c.setCursor(c.posFromIndex(c.getValue().indexOf('on="done"')));
  });
  await page.waitForFunction(() => document.querySelector('#inspector .transition-heading'));
  assert.equal(await page.inputValue('#inspector #transition-target'), 'idle');
  row('editing: direction in the document, spacing in the browser, and the cursor selecting');

  // A nested chart opens as a document of its own; its edits go into the parent.
  await setChart('<statechart version="0.2" initial="outer">\n    <state id="outer">\n        <spawn type="statechart"><![CDATA[\n' +
    '            <statechart version="0.2" initial="a">\n                <state id="a">\n                    <go on="next" to="b"/>\n' +
    '                </state>\n                <state id="b"/>\n            </statechart>\n        ]]></spawn>\n    </state>\n</statechart>\n');
  await page.waitForFunction(() => document.querySelector('#chart svg.chart g.state[data-state="outer"]'));
  await clickState('outer');
  await settle();
  await page.waitForSelector('#inspector .wps-open-nested');
  await page.evaluate(() => { document.querySelector('#inspector details[data-section=spawn]').open = true; });
  await page.click('#inspector .wps-open-nested');
  await page.waitForSelector('#chart-inspector', {state: 'hidden'});
  await page.waitForFunction(() => document.querySelector('#chart svg.chart g.state[data-state="b"]'));
  assert.deepEqual([await page.textContent('#filename'), await page.getAttribute('#nested-back', 'title')],
    ['↳ nested chart.xml', 'Back to untitled.xml']);
  assert.match(await cm(), /^<statechart version="0.2" initial="a">/);
  await clickState('b', true);
  await page.waitForSelector('#chart .inplace input');
  await page.fill('#chart .inplace input', 'done');
  await page.press('#chart .inplace input', 'Enter');
  await page.waitForFunction(() => /id="done"/.test(document.querySelector('.source-pane .CodeMirror').CodeMirror.getValue()));
  await page.click('#nested-back');
  await page.waitForFunction(() => document.querySelector('#chart svg.chart g.state[data-state="outer"]') && !document.querySelector('#nested-back'));
  assert.match(await cm(), /<go on="next" to="done"\/>\n {16}<\/state>\n {16}<state id="done"\/>/);
  assert.equal(await page.textContent('#filename'), 'untitled.xml');
  row('editing: a nested chart as a document of its own, written back into its parent');

  // While a chart is followed, the diagram and the Inspector do not edit.
  await run(page, 'statechart_spawn(Pid, [src_text(<editor>)]).');
  await page.waitForSelector('#chart-run-status');
  await clickState('outer');
  await settle();
  assert.deepEqual([await page.isDisabled('#inspector #state-id'), await page.isDisabled('#direction'),
    await page.$$eval('#chart .state-bar:not([hidden]) button', b => b.length)], [true, true, 0]);
  await page.focus('#chart svg.chart');
  await page.keyboard.press('Delete');
  await settle();
  assert.match(await cm(), /id="outer"/);
  assert.equal(await page.textContent('.editor-foot [role=status]'), 'Halt the chart to edit the diagram');
  await page.click('#terminal-abort');
  await idle(page);
  assert.equal(await page.isDisabled('#inspector #state-id'), false);
  row('editing: none while a chart is followed, until Stop');
  await page.click('#mode-prolog');
}

async function chooseQuery(page, index = 0) {
  await page.click('#terminal-queries');
  await page.locator('#query-menu [role=menuitem]').nth(index).click();
  assert.equal(await page.getAttribute('#terminal-queries', 'aria-expanded'), 'false');
}

async function queryMenu(page, row) {
  const queries = () => page.$$eval('#query-menu code', codes => codes.map(code => code.textContent));
  const terminalText = async () => (await shown(page)).replace(/\n/g, '');
  await page.waitForFunction(() => document.querySelector('#filename').textContent === '06 ping-pong.pl');
  assert.equal(await page.locator('#tab-runner, #side-runner-panel').count(), 0);
  assert.equal(await page.getAttribute('#tab-logger', 'aria-selected'), 'true');
  assert.equal(await page.getAttribute('#toggle-shared', 'aria-pressed'), 'false');
  assert.equal(await page.getAttribute('#terminal-queries', 'aria-label'), 'Queries');
  assert.deepEqual(await page.$$eval('.wps-terminal-actions.toolbar-group button', buttons => buttons.map(b => b.id)),
    ['terminal-queries', 'terminal-history']);
  assert.equal(await page.$eval('#terminal-queries', button => getComputedStyle(button, '::after').content), 'none');
  assert.equal(await page.locator('#terminal-clear svg path').first().getAttribute('d'),
    await page.evaluate(() => WPStudio.iconPaths.eraser));
  assert.equal(await page.textContent('#terminal .wps-terminal-toolbar #terminal-queries'), '?-');
  await page.evaluate(() => jQuery('.wps-terminal-host').terminal().clear());
  assert.ok(await page.isDisabled('#toolbar-run'));
  await page.evaluate(() => jQuery('.wps-terminal-host').terminal().set_command('   '));
  assert.ok(await page.isDisabled('#toolbar-run'));
  await page.evaluate(() => jQuery('.wps-terminal-host').terminal().set_command('true.'));
  await page.click('#toolbar-run');
  await page.waitForFunction(() => /true\./.test(jQuery('.wps-terminal-host').terminal().get_output()));
  await idle(page);
  assert.ok(await page.isDisabled('#toolbar-run'));
  await page.focus('#terminal-queries');
  await page.keyboard.press('ArrowDown');
  await page.waitForSelector('#query-menu button:focus');
  assert.deepEqual(await queries(), ['ping_pong.']);
  await page.keyboard.press('Enter');
  await page.waitForSelector('#query-menu', {state: 'detached'});
  await page.waitForTimeout(300);
  await idle(page);
  // The two actors print after the answer.
  await page.waitForFunction(() => /Ping received pong/.test(jQuery('.wps-terminal-host').terminal().get_output()));
  assert.match(await terminalText(), /\?- ping_pong\..*true\..*Pong received ping/, await shown(page));
  row('Queries opens from the keyboard and runs ping-pong in the Terminal');

  await page.waitForSelector('.wps-logger-item:has-text("Ping finished.")');
  assert.equal(await page.locator('.wps-logger-item.transport').count(), 0);
  const api = page.getByRole('button', {name: 'API traffic'});
  await api.click();
  await page.waitForSelector('.wps-logger-item.transport');
  await api.click();
  await page.click('#tab-network');
  await page.waitForSelector('.lws-msg');
  assert.equal(await page.locator('#network-profile').count(), 1);
  await page.locator('.lws-msg[data-kind="send"] text').first().click();
  await page.waitForSelector('.lws-detail:visible');
  assert.match(await page.innerText('.lws-detail'), /Send[\s\S]*From[\s\S]*\d{10}[\s\S]*To/);
  const pidButton = page.locator('.lws-detail [data-pid]').first();
  const pid = await pidButton.getAttribute('data-pid');
  await pidButton.click();
  assert.ok((await page.innerText('.wps-pid-filter')).includes(pid));
  await page.getByRole('button', {name: 'Clear search'}).click();
  await page.click('#tab-network');
  assert.ok(await page.isVisible('.lws-detail'));
  await page.click('.lws-close');
  await page.locator('.lws-name').filter({hasText: 'pong'}).first().click();
  await page.click('.lws-reset');
  await page.click('#network-seq-clear');
  await page.waitForSelector('.lws-msg', {state: 'detached'});
  await page.click('#tab-logger');
  row('Logger summaries, optional API traffic and browser actor lifelines');

  await setProgram(page, 'r(1).\nr(2).\n\n/** <examples>\n\n% All of them.\n\n?- r(X).\n\n?- r(2).\n\n?- sleep(1), writeln(slept).\n*/\n');
  await page.waitForFunction(() => document.body.innerText.includes('2 clauses'));
  await page.click('#terminal-queries');
  await page.waitForSelector('#query-menu button:nth-of-type(3)');
  assert.deepEqual(await queries(), ['r(X).', 'r(2).', 'sleep(1), writeln(slept).']);
  await page.keyboard.press('End');
  assert.equal(await page.textContent('#query-menu button:focus'), 'sleep(1), writeln(slept).');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#terminal-queries:focus');
  const button = n => chooseQuery(page, n - 1);
  await page.evaluate(() => jQuery('.wps-terminal-host').terminal().clear());
  await button(1);
  await page.waitForTimeout(300);
  await idle(page);
  assert.match(await page.textContent('#terminal-state'), /^More answers/);
  assert.match(await page.textContent('#terminal-hint'), /Next.*Stop/);
  assert.deepEqual(await page.$$eval('#toolbar-run,#terminal-next,#terminal-stop,#terminal-abort', bs => bs.map(b => b.disabled)),
    [true, false, false, true]);
  await page.click('#terminal-queries');
  assert.match(await page.textContent('#query-replay'), /new search.*Next/);
  await page.locator('#query-menu [role=menuitem]').first().click();
  await page.waitForFunction(() => document.querySelectorAll('.wps-terminal-host .terminal-command').length >= 2 &&
    document.querySelector('#terminal-state').textContent.startsWith('More answers'));
  assert.match((await page.innerText('#terminal')).replace(/\s+/g, ' '), /X = 1\..*r\(X\)\..*X = 1/);
  await page.click('#terminal-next');
  await page.waitForFunction(() => document.querySelector('#terminal-state').textContent === 'Ready for query');
  assert.match(await terminalText(), /X = 2\./);
  assert.equal(await page.locator('#terminal-hint').count(), 0);
  row('Queries starts again at the first answer while Next continues the current search');
  await page.evaluate(() => jQuery('.wps-terminal-host').terminal().clear());
  await button(1);
  await page.waitForSelector('#terminal-next:enabled');
  await button(2);
  await page.waitForTimeout(300);
  await idle(page);
  assert.match(await terminalText(), /\?- r\(X\)\..*X = 1\..*\?- r\(2\)\..*true\.$/, await shown(page));
  row('Queries: a query after an answer with more to come keeps the answer, then runs');
  await page.evaluate(() => jQuery('.wps-terminal-host').terminal().clear());
  await button(3);
  await page.waitForFunction(() => /^Running/.test(document.querySelector('#terminal-state').textContent));
  await button(2);
  assert.match(await page.textContent('.wps-query-pending'), /^Runs when the running query ends\./);
  await page.waitForFunction(() => !document.querySelector('.wps-query-pending'));
  await idle(page);
  assert.match(await terminalText(), /sleep\(1\), writeln\(slept\)\..*slept.*true\..*\?- r\(2\)\..*true\.$/, await shown(page));
  row('Queries: a query while one runs waits for it');
  assert.ok(await box(page, '#terminal'));
}

// The browser node, with the demonstrator's portable-binding checks in Studio's terminal.
async function browserNode(browser) {
  const server = createServer({webRoot, target: 'http://localhost:' + PORTS[3]});
  const port = await listen(server);
  const {context, page, sent, errors} = await open(browser, 'http://localhost:' + port + '/studio?node=swi-wasm');
  const row = (check, extra) => rows.push(Object.assign({node: 'SWI-WASM', check, passed: true}, extra || {}));
  try {
    assert.match(await page.textContent('#status'), /Node: SWI-WASM \(browser node\)/);
    await publicNetwork(page, sent, true);
    row('public Network tab and offline fallback');
    await queryMenu(page, row);
    let output = await run(page, 'write(a),write(b).');
    assert.ok(output.includes('\nab\ntrue.'), output);
    row('output');
    await setProgram(page, 'p(1).\np(2).\n');
    output = await run(page, 'p(X).');
    assert.match(output, /% Spawned new session and loaded/, output);
    row('editor program');
    await page.evaluate(() => jQuery('.wps-terminal-host').terminal().exec(''));
    await idle(page);
    const positive = async () => {
      const text = await run(page, 'A=[a],B=[],C=pair(X,X,Y),X\\==Y.');
      assert.match(text, /\nA\s*=\s*\[a\]/); assert.match(text, /B\s*=\s*\[\]/);
      const pair = /C\s*=\s*pair\(([^,\s]+),\s*\1,\s*([^()\s]+)\)/.exec(text);
      assert.ok(pair, text); assert.notEqual(pair[1], pair[2]);
    };
    for (const goal of ["A='.'(a,[]).", "A='[]'.", 'A=f().', "A=nested([ok,'.'(a,[])]).", "throw(error(test('.'(a,[])),_))."]) {
      const text = await run(page, goal);
      assert.match(text, /(?:portable_term|Representation error: portable term)/, text);
      await positive();
      row(goal);
    }
    assert.match(await run(page, "_='.'(a,[]),T=ok."), /\nT\s*=\s*ok/);
    row('anonymous local value remains local');

    // The shared database is a document here. Editing it does not change
    // what the browser node runs; Apply restarts the node with it.
    const flat = text => text.replace(/\n/g, '');
    const accept = () => page.click('#confirm-action');
    const text = selector => page.evaluate(selector => (document.querySelector(selector) || {}).textContent || '', selector);
    const disabled = selector => page.evaluate(selector => document.querySelector(selector).disabled, selector);
    async function apply() {
      await page.click('#shared-apply');
      await accept();
      await page.waitForTimeout(300);
      await idle(page, 60000);
      return shown(page);
    }
    // Closed on a first visit.
    await page.click('#toggle-shared');
    let shared = await sharedDbLoaded(page);
    assert.match(shared.text, /ancestor_descendant/);
    const own = shared.text;
    assert.deepEqual([shared.readOnly, shared.badge, await text('#shared-filename'), await text('#shared-dirty')],
      [false, 'running', 'shared_db.pl', '']);
    assert.equal(await disabled('#shared-apply'), true, 'nothing to apply');
    // Its toolbar is the program's, so their text is level; its name, badge
    // and Apply sit in the tab strip above it.
    const level = await page.evaluate(() => {
      const r = s => document.querySelector(s).getBoundingClientRect();
      return {bars: [r('#shared-db .source-toolbar').height, r('.source-pane .source-toolbar').height],
        lines: [r('#shared-db .CodeMirror-line').top, r('.source-pane .CodeMirror-line').top],
        tab: r('#shared-tab'), pane: r('#shared-db'), filename: r('#filename').left, apply: r('#shared-apply')};
    });
    assert.equal(level.bars[0], level.bars[1], 'one toolbar row, as the program\'s');
    assert.equal(level.lines[0], level.lines[1], 'text level with the program\'s');
    assert.ok(Math.abs(level.tab.right - level.pane.right) <= 1 && level.filename > level.pane.right, JSON.stringify(level));
    assert.ok(level.apply.right <= level.tab.right, 'Apply above the pane');
    await checkToolbarGeometry(page);
    await page.setViewportSize({width: 1024, height: 1000});
    await checkToolbarGeometry(page);
    await page.setViewportSize({width: 1600, height: 1100});
    row('shared database: toolbar as the program\'s, name, badge and Apply above it');
    await page.evaluate(() => {
      const cm = document.querySelector('#shared-db .CodeMirror').CodeMirror;
      cm.setValue(cm.getValue() + '\nstudio_shared(42).\n');
    });
    shared = await sharedDb(page);
    assert.deepEqual([shared.badge, await text('#shared-dirty'), await disabled('#shared-apply')], ['not running', '*', false]);
    const programBeforeUndo = await page.$eval('.source-pane .CodeMirror', el => el.CodeMirror.getValue());
    await page.click('#shared-undo');
    assert.equal((await sharedDb(page)).text, own);
    assert.ok(await disabled('#shared-apply'));
    await page.click('#shared-redo');
    assert.equal((await sharedDb(page)).text, shared.text);
    assert.equal(await page.$eval('.source-pane .CodeMirror', el => el.CodeMirror.getValue()), programBeforeUndo);
    row('Shared DB undo and redo only affect the database editor');
    output = await run(page, 'catch(studio_shared(X), error(existence_error(_, _), _), X = none).');
    assert.doesNotMatch(output, /Restarted/, output);
    assert.match(output, /\nX = none\.$/, output);
    row('shared database: an edit is not run until applied');
    await page.evaluate(() => jQuery('.wps-terminal-host').terminal().clear());
    output = await apply();
    assert.match(output.replace(/\s+/g, " "), /% Restarted the browser node with the shared database shared_db\.pl and loaded/, output);
    assert.equal((await sharedDb(page)).badge, 'running');
    output = await run(page, 'studio_shared(X), once(ancestor_descendant(mike, sally)).');
    assert.match(output, /\nX = 42\.$/, output);
    row('shared database: Apply restarts the browser node with it');

    // After a reload the document is recovered, and the browser node runs
    // what was applied.
    await page.reload();
    await page.waitForFunction(() => typeof jQuery !== 'undefined' && document.querySelector('.wps-terminal-host .cmd'));
    await idle(page, 60000);
    shared = await sharedDbLoaded(page);
    assert.deepEqual([shared.badge, /studio_shared/.test(shared.text), await text('#shared-dirty')], ['running', true, '*']);
    output = await run(page, 'studio_shared(X).');
    assert.doesNotMatch(output, /Restarted/, output);
    assert.match(output, /\nX = 42\.$/, output);
    row('shared database: document and the applied one kept across a reload');

    // Open from node: the page's own node (serve-studio proxies N3) comes first.
    await page.click('#shared-open');
    const first = await page.evaluate(() => document.querySelector('#shared-open-menu .wps-shared-source').textContent.trim());
    assert.match(first, /^localhost:\d+$/, first);
    await page.click('#shared-open-menu .wps-shared-source');
    await accept();
    await page.waitForFunction(() => /shared_db_localhost/.test(document.querySelector('#shared-filename').textContent));
    shared = await sharedDb(page);
    const n3Shared = await page.evaluate(() => fetch('/').then(r => r.text()));
    assert.equal(shared.text, n3Shared.replace(/\r\n?/g, '\n'));
    assert.deepEqual([shared.badge, await text('#shared-dirty')], ['not running', '']);
    row('shared database: opened from the page\'s node');

    // The browser node's own again, applied: its own shared database runs.
    await page.click('#shared-open');
    await page.click('#shared-open-own');
    shared = await sharedDb(page);
    assert.deepEqual([shared.text, await text('#shared-filename'), shared.badge], [own, 'shared_db.pl', 'not running']);
    await page.evaluate(() => jQuery('.wps-terminal-host').terminal().clear());
    output = await apply();
    assert.match(flat(output), /% Restarted the browser node with its own shared database/, output);
    output = await run(page, 'catch(studio_shared(X), error(existence_error(_, _), _), X = none).');
    assert.match(output, /\nX = none\.$/, output);
    assert.equal((await sharedDb(page)).badge, 'running');
    row('shared database: the browser node\'s own, applied');

    // Find in the shared database, apart from the program's.
    await page.click('#shared-search');
    assert.equal(await page.evaluate(() => document.querySelector('#shared-search-panel').hidden), false);
    assert.equal(await page.evaluate(() => document.querySelector('#editor-search').hidden), true, 'not the program\'s');
    await page.fill('#shared-find', 'ancestor_descendant');
    assert.match(await text('#shared-search-panel [data-search=status]'), /^1 of \d+$/);
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.querySelector('#shared-search-panel').hidden), true);
    row('shared database: its own find');

    // The Shared DB button hides the pane, and the editor takes its place.
    const before = await box(page, '.source-pane .code-wrap');
    await page.click('#toggle-shared');
    assert.equal(await box(page, '#shared-db'), null);
    assert.ok((await box(page, '.source-pane .code-wrap')).x < before.x - 100, 'the editor moves left');
    await page.click('#toggle-shared');
    assert.ok(await box(page, '#shared-db'));
    row('shared database: shown and hidden');
    await layout(page, row);
    await sxmlMode(page, row);
    await chartRun(page, row, true);
    await chartEditing(page, row);
  } finally {
    assert.deepEqual(errors, [], 'no page errors on the browser node');
    await context.close();
    server.close();
    server.closeAllConnections();
  }
}

// On the browser node: Help and its three tours in
// its own copy of the page (which leaves the visitor's documents and storage
// alone), Open's Open example menu, and addresses that open an example.
async function tourAndLinks(browser) {
  const server = createServer({webRoot, target: 'http://localhost:' + PORTS[3]});
  const port = await listen(server);
  const base = 'http://localhost:' + port + '/studio?node=swi-wasm';
  const context = await browser.newContext({viewport: {width: 1440, height: 860}});
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const row = check => rows.push({node: 'SWI-WASM', check, passed: true});
  const file = () => page.textContent('#filename');
  const program = () => page.evaluate(() => document.querySelector('.source-pane .CodeMirror').CodeMirror.getValue());
  try {
    await page.goto(base);
    await page.waitForSelector('#studio-welcome[open]');
    const welcome = await page.locator('#studio-welcome').boundingBox();
    const title = await page.locator('#welcome-title').boundingBox();
    assert.ok(Math.abs(title.x + title.width / 2 - welcome.x - welcome.width / 2) < 1);
    await page.waitForFunction(() => document.querySelector('#filename').textContent === '06 ping-pong.pl');
    await idle(page, 60000);
    await setProgram(page, 'mine(1).\n');
    await page.waitForTimeout(600);
    const stored = () => page.evaluate(() => JSON.stringify(Object.assign({}, localStorage)));
    const before = await stored();
    await page.click('#welcome-tour');
    await page.waitForSelector('#help-dialog[open]');
    await page.click('#help-guide');
    await page.waitForSelector('#help-dialog article #help-running-a-chart');
    await page.selectOption('#help-dialog select', 'help-running-a-chart');
    assert.ok(await page.isVisible('#help-running-a-chart:focus'));
    await page.locator('#help-dialog article a[href="examples.html"]').first().click();
    await page.waitForSelector('#help-dialog article #help-restarting-a-counter');
    assert.equal(await page.locator('#help-dialog article tbody tr').count(), 34);
    await page.click('[aria-label="Back to Help"]');
    await page.click('#help-keys');
    assert.equal(await page.textContent('#help-title'), 'Keyboard shortcuts');
    await page.keyboard.press('Escape');
    await page.focus('#studio-help');
    await page.keyboard.press('?');
    await page.waitForSelector('#help-dialog[open]');
    assert.equal(await page.textContent('#help-title'), 'Keyboard shortcuts');
    await page.keyboard.press('Escape');
    async function lesson(name, count) {
      await page.click('#studio-help');
      await page.click('#tour-' + name);
      await page.waitForSelector('#tour-demo-shell[open] iframe');
      const frame = await (await page.$('#tour-demo-shell iframe')).contentFrame();
      await frame.waitForSelector('#studio-tour[open]', {timeout: 90000});
      await page.waitForFunction(() => document.querySelector('#tour-demo-loading').hidden);
      assert.equal(await frame.textContent('#tour-count'), 'Step 1 of ' + count);
      const seen = [];
      for (let i = 0; i < count; i++) {
        await frame.waitForSelector('#tour-next:enabled', {timeout: 60000});
        assert.ok(await frame.isVisible('#tour-highlight'), name + ' step ' + i);
        assert.doesNotMatch(await frame.textContent('#tour-description'), /could not run/);
        seen.push(await frame.evaluate(() => ({
          file: document.querySelector('#filename').textContent,
          output: jQuery('.wps-terminal-host').terminal().get_output(),
          display: document.querySelector('#terminal').innerText,
          active: [...document.querySelectorAll('#chart svg.chart g.state.active')].map(g => g.getAttribute('data-state')),
          logger: (document.querySelector('#logger') || {}).textContent || ''})));
        if (name === 'charts' && i === 5) {
          await frame.click('#tour-back');
          await frame.waitForSelector('#tour-next:enabled');
          assert.equal(await frame.evaluate(ACTIVE), 'game,interrupted');
          await frame.click('#tour-next');
          await frame.waitForSelector('#tour-next:enabled');
          assert.equal(await frame.evaluate(ACTIVE), 'game,play,s2');
          await frame.click('#tour-back');
          await frame.click('#tour-skip-events:enabled');
          continue;
        }
        await frame.click('#tour-next');
      }
      await page.waitForFunction(() => !document.querySelector('#tour-demo-shell').open);
      assert.equal(await page.locator('#tour-demo-shell iframe').count(), 0);
      return seen;
    }
    const queens = await lesson('prolog', 5);
    assert.equal(queens[0].file, '01 queens.pl');
    assert.match(queens[2].display, /Queens\s*=\s*\[1,5,8/);
    assert.match(queens[3].display, /Queens\s*=\s*\[1,6,8/);
    const actors = await lesson('actors', 7);
    assert.match(actors[1].output, /ping_pong\.[\s\S]*Pong received ping/);
    assert.equal(actors[2].file, '04 count_server.pl');
    assert.match(actors[6].output, /N = 1[\s\S]*N = 2[\s\S]*\$Pid ! stop\./);
    const charts = await lesson('charts', 7);
    assert.equal(charts[0].file, '01 pause-and-resume.xml');
    assert.deepEqual(charts.slice(2,6).map(s => s.active.at(-1)), ['s1', 's2', 'interrupted', 's2']);
    assert.match(charts[5].output, /statechart_spawn[\s\S]*! play\.[\s\S]*! pause\.[\s\S]*! resume\./);
    assert.match(charts[5].logger, /In: \[game,.*s2\][\s\S]*On: resume/);
    assert.deepEqual(charts[6].active, []);
    assert.match(charts[6].output.replace(/\s/g, ''), /statechart_halt\([^,]+,_,1\)\.true\./);
    // The welcome is marked seen; nothing else the visitor has is touched.
    const after = JSON.parse(await stored());
    assert.equal(after['wps.welcomeDismissed'], '1', 'the welcome is shown once');
    delete after['wps.welcomeDismissed'];
    assert.deepEqual([after, await program()], [JSON.parse(before), 'mine(1).\n'], 'the visitor\'s storage and program are untouched');
    row('Help: three independent guided tours run in temporary copies and preserve the original program');

    assert.equal(await page.getAttribute('#open', 'aria-haspopup'), 'menu');
    await page.click('#open');
    await page.waitForSelector('#open-document:focus');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowRight');
    await page.waitForSelector('#example-menu button:focus');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#open-example:focus');
    await page.click('#open-example');
    await page.click('#example-menu button:has-text("03 expert-system")');
    await page.waitForSelector('#confirm-cancel:focus');
    await page.keyboard.press('Escape');
    assert.equal(await program(), 'mine(1).\n');
    await page.click('#open');
    await page.click('#open-example');
    await page.click('#example-menu button:has-text("03 expert-system")');
    await page.click('#confirm-action');
    await page.waitForFunction(() => document.querySelector('#filename').textContent === '03 expert-system.pl');
    row('Open: the keyboard opens the example submenu and Studio opens an example after asking about unsaved changes');

    // #12 opens example 12 and leaves the address; #sxml-02 an SXML example; unsaved changes are kept.
    await page.goto(base + '#12');
    await page.waitForFunction(() => document.querySelector('#filename').textContent === '12 dining_philosophers.pl');
    assert.equal(await page.evaluate(() => location.hash), '');
    await page.evaluate(() => { location.hash = '#sxml-02'; });
    await page.waitForFunction(() => /^02 .*\.xml$/.test(document.querySelector('#filename').textContent));
    assert.equal(await page.getAttribute('#mode-sxml', 'aria-selected'), 'true');
    await page.click('#mode-prolog');
    await setProgram(page, 'edited.\n');
    await page.waitForTimeout(700);
    await page.goto(base + '#01');
    await page.waitForFunction(() => /Kept your unsaved changes/.test(document.body.textContent));
    assert.deepEqual([await file(), await program()], ['12 dining_philosophers.pl', 'edited.\n']);
    row('links: #12 and #sxml-02 open those examples, and an address does not replace unsaved changes');
  } finally {
    assert.deepEqual(errors, [], 'no page errors in the tour and links checks');
    await context.close();
    server.close();
    server.closeAllConnections();
  }
}
// Each mode lists its own examples. All Prolog input uses the Terminal.
async function listsAndInput(browser) {
  const server = createServer({webRoot, target: 'http://localhost:' + PORTS[3]});
  const port = await listen(server);
  const context = await browser.newContext({viewport: {width: 1440, height: 860}});
  await context.addInitScript(() => localStorage.setItem('wps.welcomeDismissed', '1'));
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const row = check => rows.push({node: 'SWI-WASM', check, passed: true});
  const listed = async () => {
    await page.click('#open');
    await page.click('#open-example');
    const names = await page.$$eval('#example-menu button', els => els.map(e => e.textContent.trim()));
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    return names;
  };
  const prompt = async question => {
    await page.waitForFunction(q => document.querySelector('#terminal-state').textContent === 'Waiting for input' &&
      document.querySelector('#terminal').innerText.replace(/\s+/g, ' ').includes(q) &&
      document.activeElement?.closest('#terminal'), question);
    assert.equal(await page.locator('#input-dialog, #input-dialog-setting').count(), 0);
    assert.equal(await page.locator('#terminal-hint').count(), 0);
    assert.equal(await page.getAttribute('.cmd-clipboard:focus', 'aria-describedby'), null);
    assert.equal(await page.getAttribute('.cmd-clipboard:focus', 'aria-label'), 'Prolog response');
  };
  await context.addInitScript(() => localStorage.setItem('wps.terminal.v1', '{"inputDialog":true}'));
  try {
    await page.goto('http://localhost:' + port + '/studio?node=swi-wasm#03');
    await page.waitForFunction(() => document.querySelector('#filename').textContent === '03 expert-system.pl');
    await idle(page, 60000);
    let names = await listed();
    assert.deepEqual(names.slice(0, 3), ['01 queens', '02 grammar', '03 expert-system']);
    assert.ok(!names.includes('SXML code') && names.every(n => !/\.(pl|xml)$/.test(n)), names.join(' | '));
    assert.ok(!names.includes('Tutorials'), 'the tutorials are left out for now');
    await page.click('#mode-sxml');
    names = await listed();
    assert.deepEqual(names.slice(0, 2), ['01 pause-and-resume', '02 spaghetti']);
    assert.ok(!names.includes('Web Prolog code'));
    await page.click('#mode-prolog');
    row('examples: each mode lists its own, without extensions, in the Open submenu');

    await page.evaluate(() => jQuery('.wps-terminal-host').terminal().clear());
    await chooseQuery(page);
    for (const question of ['Does it have feathers?', 'Does it tweet?', 'Is it small?']) {
      await prompt(question);
      await page.keyboard.type('yes.');
      await page.keyboard.press('Enter');
    }
    await idle(page);
    const output = await shown(page);
    assert.match(output, /Does it have feathers\?\n\|: yes\.\nDoes it tweet\?\n\|: yes\.\nIs it small\?\n\|: yes\./, output);
    assert.equal(await page.evaluate(() => jQuery('.wps-terminal-host').terminal().get_command()), '');
    row('three consecutive read/1 responses are typed directly into the Terminal despite an old dialog setting');

    await page.evaluate(() => jQuery('.wps-terminal-host').terminal().clear());
    await chooseQuery(page);
    await prompt('Does it have feathers?');
    await page.keyboard.type('no.');
    await page.keyboard.press('Enter');
    await prompt('Is it cuddly?');
    await page.keyboard.type('partial_response');
    await page.click('#terminal-abort');
    await idle(page);
    assert.match(await shown(page), /\|: no\.\nIs it cuddly\?\n[\s\S]*Computation aborted\./);
    assert.equal(await page.evaluate(() => jQuery('.wps-terminal-host').terminal().get_command()), '');
    row('Abort stops a query waiting at the Terminal prompt and discards partial input');

    await page.click('#mode-sxml');
    await page.evaluate(() => jQuery('.wps-terminal-host').terminal().exec('read(Value).'));
    await prompt('read(Value).');
    await page.keyboard.type('green.');
    await page.keyboard.press('Enter');
    await idle(page);
    assert.match(await shown(page), /Value = green\./);
    await page.click('#terminal-history');
    const history = await page.locator('#history-menu code').allTextContents();
    assert.equal(history[0], 'read(Value).');
    assert.ok(!history.includes('green.'));
    await page.click('#history-menu button:first-child');
    assert.equal(await page.evaluate(() => jQuery('.wps-terminal-host').terminal().get_command()), 'read(Value).');
    await page.evaluate(() => jQuery('.wps-terminal-host').terminal().set_command('member(N,[1,2,3]).'));
    const color = id => page.$eval(id, b => getComputedStyle(b).color);
    const active = await color('#toolbar-run');
    assert.equal(await page.$eval('#toolbar-run', b => getComputedStyle(b).backgroundColor), 'rgba(0, 0, 0, 0)');
    await page.click('#toolbar-run');
    await page.waitForSelector('#terminal-next:enabled');
    assert.equal(await color('#terminal-next'), active);
    assert.equal(await color('#terminal-stop'), active);
    await page.click('#terminal-next');
    await page.waitForFunction(() => /N\s*=\s*2/.test(document.querySelector('#terminal').innerText));
    await page.click('#terminal-stop');
    await idle(page);
    await page.click('#terminal-flush');
    await page.waitForFunction(() => /flush\./.test(document.querySelector('#terminal').innerText));
    await idle(page);
    row('History recalls queries without read replies, and Run, Next, Stop and Flush work in Statechart mode');
    row('a direct read/1 also takes input in the Terminal in SXML mode');
  } finally {
    assert.deepEqual(errors, [], 'no page errors in the lists and input checks');
    await context.close();
    server.close();
    server.closeAllConnections();
  }
}
// On the browser node: the editor's status line says what the document
// holds (a program's predicates and clauses, a chart's states and
// transitions), and the Terminal stays visible when changing settings.
async function statusAndWorkspace(browser) {
  const server = createServer({webRoot, target: 'http://localhost:' + PORTS[3]});
  const port = await listen(server);
  const context = await browser.newContext({viewport: {width: 1440, height: 860}});
  await context.addInitScript(() => localStorage.setItem('wps.welcomeDismissed', '1'));
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const row = check => rows.push({node: 'SWI-WASM', check, passed: true});
  const foot = () => page.textContent('.editor-foot span[role=status]');
  const footIs = pattern => page.waitForFunction(source => new RegExp(source).test(document.querySelector('.editor-foot span[role=status]').textContent), pattern.source);
  try {
    await page.goto('http://localhost:' + port + '/studio?node=swi-wasm#03');
    await page.waitForFunction(() => document.querySelector('#filename').textContent === '03 expert-system.pl');
    await page.evaluate(() => { const cm = document.querySelector('.source-pane .CodeMirror').CodeMirror; cm.focus(); cm.setCursor({line: 2, ch: 3}); });
    await footIs(/^Web Prolog · 4 predicates · 12 clauses · Line 3, column 4$/);
    await page.evaluate(() => { const cm = document.querySelector('.source-pane .CodeMirror').CodeMirror; cm.replaceRange('\nextra(1).\nextra(2).\n', {line: cm.lastLine()}); });
    await footIs(/^Web Prolog · 5 predicates · 14 clauses · Line \d+, column \d+$/);
    await page.evaluate(() => { const cm = document.querySelector('.source-pane .CodeMirror').CodeMirror; cm.setValue(''); });
    await footIs(/^Web Prolog · no clauses · Line 1, column 1$/);
    row('status line: a program\'s predicates and clauses, kept up to date as it is edited');

    await page.click('#mode-sxml');
    await page.click('#open');
    await page.click('#open-example');
    await page.click('#example-menu button:has-text("02 spaghetti")');
    await page.click('[data-view=split]');
    await page.waitForFunction(() => /02 spaghetti/.test(document.querySelector('#filename').textContent));
    const expected = await page.evaluate(() => {
      const model = SXML.build(SXML.parse(document.querySelector('.source-pane .CodeMirror').CodeMirror.getValue()).doc);
      return [model.nodes.filter(n => n.kind !== 'statechart').length, model.transitions.length];
    });
    await page.evaluate(() => { const cm = document.querySelector('.source-pane .CodeMirror').CodeMirror; cm.focus(); cm.setCursor({line: 1, ch: 0}); });
    await footIs(new RegExp('^SXML · ' + expected[0] + ' states · ' + expected[1] + ' transitions · Line 2, column 1$'));
    await page.evaluate(() => { const cm = document.querySelector('.source-pane .CodeMirror').CodeMirror; cm.replaceRange('<', {line: cm.lastLine()}); });
    await footIs(/^SXML · Line \d+, column \d+$/);
    await page.click('#mode-prolog');
    await footIs(/^Web Prolog · no clauses · /);
    row('status line: a chart\'s states and transitions, as SXML Studio counts them, and none while it cannot be read');

    await page.click('#tab-settings');
    assert.equal(await page.locator('#show-examples, #toggle-examples, #examples-panel').count(), 0);
    assert.ok(await box(page, '#terminal'));
    assert.match(await page.textContent('#settings'), /Applies to interface text, source code, the terminal/);
    row('settings: the terminal remains visible and the old Examples toggle is gone');
  } finally {
    assert.deepEqual(errors, [], 'no page errors in the status line and workspace checks');
    await context.close();
    server.close();
    server.closeAllConnections();
  }
}
async function checkToolbarGeometry(page) {
  const issues = await page.evaluate(() => {
    const errors = [];
    const rect = element => element.getBoundingClientRect();
    const visible = element => rect(element).width > 0;
    const touch = matchMedia('(pointer:coarse)').matches;
    const height = touch ? 30 : 27;
    for (const bar of document.querySelectorAll('[role=toolbar]')) {
      if (!visible(bar)) continue;
      const name = bar.getAttribute('aria-label');
      const groups = [...bar.querySelectorAll('.toolbar-group')].filter(visible);
      groups.forEach((group, i) => {
        const bounds = rect(group);
        const style = getComputedStyle(group);
        if (style.padding !== '2px' || style.columnGap !== '0px' || bounds.height !== height + 6)
          errors.push(name + ' compartment ' + i);
        const gap = bar.classList.contains("wps-terminal-toolbar") ? 4 : 5;
        if (i && Math.abs(bounds.left - rect(groups[i-1]).right - gap) > 0.1)
          errors.push(name + ' gap ' + i);
        for (const button of group.querySelectorAll('button.icon-only')) {
          if (!visible(button)) continue;
          const box = rect(button);
          if (box.height !== height || box.top !== bounds.top + 3 || box.left < rect(bar).left || box.right > rect(bar).right)
            errors.push(name + ' button ' + button.id);
          const icon = button.querySelector('svg');
          if (icon && (rect(icon).width !== 18 || rect(icon).height !== 18)) errors.push(name + ' icon ' + button.id);
        }
      });
    }
    return errors;
  });
  assert.deepEqual(issues, [], 'consistent toolbar measurements at ' + page.viewportSize().width);
}

async function auditRegressions(browser) {
  const server = createServer({webRoot, target: 'http://localhost:' + PORTS[3]});
  const port = await listen(server);
  const {context, page, errors} = await open(browser, 'http://localhost:' + port + '/studio?node=swi-wasm#sxml-01');
  const row = check => rows.push({node: 'SWI-WASM', check, passed: true});
  try {
    await page.waitForSelector('#chart g.state[data-state="final"]');
    for (const width of [1024, 1366, 1500, 1600]) {
      await page.setViewportSize({width, height: 1000});
      await page.waitForFunction(width => {
        const row = document.querySelector('.wps-editor-row');
        const chart = document.querySelector('#chart').getBoundingClientRect();
        const final = document.querySelector('#chart g.state[data-state="final"]')?.getBoundingClientRect();
        const terminal = document.querySelector('#terminal').getBoundingClientRect();
        const xml = document.querySelector('.source-pane').getBoundingClientRect();
        const controls = [...document.querySelectorAll('.wps-terminal-toolbar button')].map(b => b.getBoundingClientRect()).filter(r => r.width);
        const fits = controls.every(r => Math.abs(r.y + r.height/2 - controls[0].y - controls[0].height/2) < 3 && r.left >= terminal.left && r.right <= terminal.right);
        return fits && window.innerWidth === width && row.scrollWidth <= row.clientWidth &&
          chart.width > 0 && terminal.width >= 225 && terminal.left >= chart.right &&
          (width < 1500 ? xml.width === 0 : xml.width > 0 && final && final.right <= chart.right);
      }, width);
      await checkToolbarGeometry(page);
      if (width >= 1500) {
        const edges = await page.$eval('.source-pane .CodeMirror', editor => {
          const cm = editor.CodeMirror;
          // The example now fits in 65 columns. Exercise real overflow.
          cm.replaceRange('<!-- ' + 'x'.repeat(100) + ' -->\n', {line:0,ch:0});
          cm.refresh();
          const scroll = cm.getScrollInfo();
          const bar = editor.querySelector('.CodeMirror-vscrollbar').getBoundingClientRect();
          const edge = bar.width ? bar.left : editor.getBoundingClientRect().right;
          cm.scrollTo(scroll.width, 0);
          const range = document.createRange();
          const covered = [...editor.querySelectorAll('pre.CodeMirror-line > span')].some(line => {
            range.selectNodeContents(line);
            return [...range.getClientRects()].some(rect => rect.right > edge + 1);
          });
          cm.scrollTo(0, 0);
          const scrollbar = editor.querySelector('.CodeMirror-hscrollbar').offsetHeight > 0;
          cm.undo();
          return {wrap: cm.getOption('lineWrapping'), covered, scrollbar};
        });
        assert.deepEqual(edges, {wrap: false, covered: false, scrollbar: true},
          'long XML lines scroll to their last character');
      }
    }
    row('tablet and desktop layouts keep the Terminal visible, and the first example fits beside XML on wide screens');
    await page.focus('#open');
    await page.keyboard.press('Tab');
    await page.waitForSelector('#save:focus', {timeout: 2000});
    const xmlInput = page.getByRole('textbox', {name: 'Statechart XML source'});
    await page.locator('.wps-terminal-host').click({position: {x: 50, y: 99}});
    await page.locator('.source-pane .CodeMirror').click({position: {x: 85, y: 95}});
    await page.keyboard.press('ArrowRight');
    // Repeated editor refreshes must not keep restarting the blink timer.
    const phases = await page.locator('.source-pane .CodeMirror').evaluate(async el => {
      const cursor = el.querySelector('.CodeMirror-cursors');
      const observed = new Set();
      for (let i = 0; i < 16; i++) {
        el.CodeMirror.refresh();
        await new Promise(resolve => setTimeout(resolve, 100));
        const style = getComputedStyle(cursor);
        if (style.visibility === 'visible' && el.CodeMirror.hasFocus()) observed.add(style.opacity);
      }
      return [...observed].sort();
    });
    assert.deepEqual(phases, ['0', '1'], 'caret keeps blinking while the editor refreshes');
    assert.ok(await xmlInput.evaluate(input => input === document.activeElement));
    await page.keyboard.press('Escape');
    await page.keyboard.press('Tab');
    await page.waitForSelector('#source-divider:focus', {timeout: 2000});
    await page.keyboard.press('Shift+Tab');
    assert.ok(await xmlInput.evaluate(input => input === document.activeElement));
    await page.keyboard.press('Escape');
    await page.keyboard.press('Shift+Tab');
    assert.ok(await page.isVisible('#source-format:focus'));
    await page.focus('#right-divider');
    await page.keyboard.press('Shift+Tab');
    await page.waitForSelector('.cmd-clipboard:focus', {timeout: 2000});
    const changes = await page.locator('.wps-terminal-host .cmd-cursor').first().evaluate(async block => {
      let last = getComputedStyle(block).backgroundColor, count = 0;
      for (let i = 0; i < 24; i++) {
        await new Promise(resolve => setTimeout(resolve, 100));
        const color = getComputedStyle(block).backgroundColor;
        if (color !== last) count++;
        last = color;
      }
      return count;
    });
    assert.ok(changes >= 4, 'the Terminal block blinks repeatedly after focus');
    await page.keyboard.type('X = ');
    assert.ok(await page.isHidden('#terminal-clear'));
    await page.setViewportSize({width:1800,height:1000});
    await page.click('#terminal-clear');
    await page.waitForSelector('.cmd-clipboard:focus', {timeout: 2000});
    await page.keyboard.type('12.');
    assert.equal(await page.evaluate(() => jQuery('.wps-terminal-host').terminal().get_command()), 'X = 12.');
    row('Clear preserves the draft and typing continues in the Terminal');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => /X = 12\.\s*X = 12\./.test(jQuery('.wps-terminal-host').terminal().get_output()));
    await idle(page);
    await page.keyboard.press('Tab');
    await page.waitForSelector('#right-divider:focus', {timeout: 2000});
    row('keyboard users can leave the editor either way and type after tabbing into the Terminal');
    const chartNav = page.getByRole('listbox', {name: 'Statechart diagram'});
    const selected = () => chartNav.getByRole('option', {selected: true}).textContent();
    const press = key => page.keyboard.press(key);
    await page.focus('#fit');
    await press('Tab');
    assert.ok(await chartNav.evaluate(el => document.activeElement === el));
    await press('Home');
    assert.match(await selected(), /^state game/);
    await press('End');
    assert.match(await selected(), /^final final/);
    await press('Home');
    for (let i = 0; i < 3; i++) await press('ArrowRight');
    assert.match(await selected(), /^state s1/);
    assert.ok(await page.isVisible('#chart g.state.selected[data-state=s1]'));
    await press('Enter');
    await page.waitForSelector('#state-id:focus');
    await page.waitForSelector('#chart-inspector:visible:not(.inspect-enter-active)');
    const grip = page.getByRole('separator', {name: 'Resize Inspector'});
    const height = async () => (await page.locator('#chart-inspector').boundingBox()).height;
    const originalHeight = await height();
    await grip.press('ArrowUp');
    assert.ok(await height() > originalHeight);
    await grip.press('ArrowDown');
    assert.ok(Math.abs((await height()) - originalHeight) < 1);
    await press('Escape');
    await page.waitForSelector('.wps-chart-nav:focus');
    await press('ArrowDown');
    assert.equal(await selected(), 'Transition play from s1 to s2');
    assert.equal(await chartNav.getAttribute('aria-activedescendant'), await chartNav.getByRole('option', {selected: true}).getAttribute('id'));
    await press('Enter');
    await page.waitForSelector('#inspector input[data-f="on"]:focus');
    await press('Escape');
    await press('ArrowUp');
    assert.match(await selected(), /^state s1/);
    await press('ArrowLeft');
    assert.match(await selected(), /^history h/);
    row('diagram: Fit tabs to named states, arrows select states and transitions, Inspector returns focus');
    await chooseQuery(page);
    const feedback = text => page.waitForFunction(text => document.querySelector('#chart-run-controls')?.textContent.includes(text), text);
    await page.waitForSelector('#chart-run-controls');
    await idle(page);
    await page.click('#terminal-queries');
    await page.getByText('$Pid ! resume.', {exact: true}).click();
    await feedback('Unmatched event: resume');
    await idle(page);
    await chartNav.focus();
    await press('Home');
    for (let i = 0; i < 3; i++) await press('ArrowRight');
    assert.match(await selected(), /^state s1, in play, active$/);
    await press('ArrowDown');
    assert.equal(await selected(), 'Transition play from s1 to s2');
    assert.equal(await page.evaluate(ACTIVE), 'game,play,s1');
    assert.equal(await chartNav.getByRole('option', {name: 'state s1, in play, active', exact: true}).count(), 1);
    await press('Enter');
    await feedback('play → s2');
    assert.doesNotMatch(await page.textContent('#chart-run-controls'), /Unmatched/);
    await idle(page);
    assert.ok(await chartNav.evaluate(el => document.activeElement === el), 'sending keeps keyboard focus');
    await page.click('#tab-logger');
    await page.locator('#chart svg.chart g.tlabel').filter({hasText: /^pause/}).first().click();
    await feedback('pause →');
    assert.equal(await page.getAttribute('#tab-logger', 'aria-selected'), 'true');
    await chartNav.focus();
    await press('/');
    const search = page.getByRole('searchbox', {name: 'Search chart items'});
    await search.fill('transition play');
    await search.press('Enter');
    assert.equal(await selected(), 'Transition play from s1 to s2');
    await page.locator('.wps-review').filter({hasText: /^To: s1/}).first().click();
    assert.equal(await selected(), 'Transition play from s1 to s2');
    await page.locator('.wps-review').filter({hasText: /^In: .*s2/}).last().click({timeout: 3000});
    await page.waitForSelector('.wps-review-strip');
    assert.equal(await page.evaluate(ACTIVE), 'game,play,s2');
    await page.locator('#chart svg.chart g.tlabel').filter({hasText: /^pause/}).first().click();
    await page.locator('.wps-review').filter({hasText: /^In: .*s1/}).last().click();
    assert.equal(await page.evaluate(ACTIVE), 'game,play,s1');
    await page.click('#terminal-queries');
    assert.match(await page.innerText('#query-live'), /live actor .*interrupted/);
    await page.getByText('$Pid ! resume.', {exact: true}).click();
    await page.waitForFunction(() => document.querySelector('#chart-run-status').textContent.includes('s2'));
    assert.match(await page.innerText('.wps-review-strip'), /step 0 .*s1[\s\S]*Live .*s2/);
    const traceList = page.locator('.wps-logger-list');
    await page.waitForFunction(() => document.querySelector('.wps-step')?.textContent.includes('Step 4 · resume'));
    assert.equal(await traceList.evaluate(el => el.scrollTop), 0);
    await traceList.evaluate(el => { el.scrollTop = el.scrollHeight; });
    await page.waitForSelector('.wps-pid-filter button:visible');
    await idle(page);
    assert.equal(await page.evaluate(ACTIVE), 'game,play,s1', 'new traces leave the reviewed configuration in place');
    await page.getByRole('button', {name: 'Return to live'}).click();
    assert.equal(await traceList.evaluate(el => el.scrollTop), 0);
    row('review distinguishes the live target and returns the trace to its newest step');
    assert.equal(await page.evaluate(ACTIVE), 'game,play,s2');
    row('search selects without sending and reviewing a configuration leaves the live actor intact');
    row('a successful event replaces unmatched feedback and sending from the chart keeps Logger open');
    await idle(page);
    await page.click('#terminal-queries');
    await page.getByText('$Pid ! stop.', {exact: true}).click();
    await activeIs(page, 'final');
    await idle(page);
    assert.equal(await page.$('#chart-run-controls'), null);
    assert.ok(await page.isEnabled('#direction'));
    assert.equal(await following(page), false);
    assert.ok(await page.isDisabled('#terminal-abort'));
    const outputAtFinal = await shown(page);
    await page.click('#terminal-queries');
    assert.ok(await page.getByText('statechart_halt($Pid, Reply, 1).', {exact: true}).isDisabled());
    await press('Escape');
    await page.click("#fit");
    await page.click('#chart g.state[data-state="final"] .final-dot');
    assert.equal(await page.evaluate(ACTIVE), '');
    assert.equal(await shown(page), outputAtFinal);
    row('a finished chart stays inspectable and returns to editing without a halt query');
    // A replacement waits for the Inspector to finish leaving the old chart.
    if (!await page.isVisible('#chart-inspector')) await chartNav.press('i');
    await page.waitForSelector('#chart-inspector:visible:not(.inspect-enter-active)');
    await page.click('#open');
    await page.click('#open-example');
    await page.click('#example-menu button:has-text("02 spaghetti")');
    await page.waitForFunction(() => document.querySelector('#filename').textContent.includes('spaghetti'));
    assert.equal(await page.isVisible('#chart-inspector'), false);
    assert.equal(await page.locator('#chart-inspect').count(), 0);
    row('Opening another chart closes its predecessor’s Inspector before replacing the document');
    // Exercise the file input path in browsers without the File System Access API.
    await page.evaluate(() => { window.showOpenFilePicker = undefined; });
    await page.click('#open');
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#open-document')]);
    await chooser.setFiles({name: 'from-disk.pl', mimeType: 'text/plain', buffer: Buffer.from('local_file(ok).')});
    await page.waitForFunction(() => document.querySelector('#filename').textContent === 'from-disk.pl');
    assert.equal(await page.$eval('.source-pane .CodeMirror', cm => cm.CodeMirror.getValue()), 'local_file(ok).');
    row('Open local file loads a Prolog file from SXML and switches editors');
    await page.click('#mode-sxml');
    assert.ok(await page.isVisible('.query-program'));
    assert.match(await page.textContent('.query-program'), /from-disk\.pl$/);
    for (const theme of ['dark', 'light']) {
      await page.click('[data-theme=' + theme + ']');
      await checkToolbarGeometry(page);
      await page.focus('#fit');
      await page.keyboard.press('Shift+Tab');
      assert.ok(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle !== 'none'));
    }
    await page.click('#mode-prolog');
    await page.click('#terminal-restart');
    await page.waitForSelector('#confirm-cancel:focus');
    assert.equal(await page.textContent('#confirm-action'), 'Restart node');
    await page.click('#confirm-cancel');
    await page.evaluate(() => { window.showSaveFilePicker = undefined; });
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#save')]);
    assert.equal(download.suggestedFilename(), 'from-disk.pl');
    assert.match(await page.textContent('.editor-foot .notice'), /Download started · from-disk\.pl/);
    row('Statechart query program, toolbar focus in both themes, restart cancellation and download feedback');

    const draft = () => page.evaluate(() => jQuery('.wps-terminal-host').terminal().get_command());
    for (const q of ['write(ok)', 'X = .']) {
      const diagnostic = await run(page, q);
      assert.match(diagnostic, /full stop|Query syntax error/);
      assert.equal(await draft(), q);
      await page.evaluate(() => jQuery('.wps-terminal-host').terminal().set_command(''));
    }
    assert.match(await run(page, 'throw(test_error).'), /test_error/i);
    assert.match(await run(page, 'true.'), /true\.$/);
    row('incomplete and malformed goals stay editable and an exception leaves the prompt usable');

    const invalid = 'colour(red).\ncolour(blue.\n\n/** <examples>\n?- colour(X).\n*/';
    const command = () => page.evaluate(() => jQuery('.wps-terminal-host').terminal().get_command());
    await setProgram(page, invalid);
    const output = await run(page, 'colour(X).');
    assert.match(output, /Program load failed at line 2/);
    assert.doesNotMatch(output, /X = red/);
    assert.equal(await command(), 'colour(X).');
    await page.click('#problems button');
    assert.equal(await page.$eval('.source-pane .CodeMirror', cm => cm.CodeMirror.getCursor().line), 1);
    row('a bad second clause blocks execution, retains the query and links to the failing line');
    await page.waitForTimeout(650);
    await page.reload();
    await page.waitForSelector('#problems button');
    await idle(page);
    assert.match(await page.textContent('.editor-foot'), /Recovered unsaved changes to from-disk\.pl/);
    await chooseQuery(page);
    await page.waitForFunction(() => document.querySelector('#problems')?.textContent.includes('Query not run'));
    await idle(page);
    await setProgram(page, invalid.replace('blue.', 'blue).'));
    await page.waitForSelector('#problems button', {state: 'detached'});
    await chooseQuery(page);
    await page.waitForFunction(() => document.querySelector('#terminal-state').textContent.startsWith('More answers'));
    assert.match((await page.innerText('#terminal')).replace(/\s+/g, ' '), /X = red/);
    assert.equal(await command(), '');
    await setProgram(page, invalid.replace('blue.', 'green).'));
    await page.waitForFunction(() => document.querySelector('#terminal-state').textContent.includes('previous program'));
    assert.match(await page.textContent('#terminal-heading'), /More answers · previous program/);
    await page.click('#terminal-next');
    await page.waitForFunction(() => /X\s*=\s*blue/.test(document.querySelector('#terminal').innerText));
    row('a recovered program must be fixed before a retry, and Next keeps using that version after an edit');
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
    server.close();
    server.closeAllConnections();
  }
}

async function chartToolbar(browser) {
  const server = createServer({webRoot, target: 'http://localhost:' + PORTS[3]});
  const port = await listen(server);
  const context = await browser.newContext({viewport: {width: 1440, height: 860}});
  await context.addInitScript(() => localStorage.setItem('wps.welcomeDismissed', '1'));
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const row = check => rows.push({node: 'SWI-WASM', check, passed: true});
  try {
    await page.goto('http://localhost:' + port + '/studio?node=swi-wasm#sxml-02');
    await page.waitForFunction(() => /02 spaghetti/.test(document.querySelector('#filename').textContent));
    await idle(page, 60000);
    assert.equal(await page.textContent('#terminal #terminal-queries'), '?-');
    await page.click('#terminal-queries');
    const queries = await page.$$eval('#query-menu code', codes => codes.map(c => c.textContent));
    assert.equal(queries.length, 10, 'include spawn and halt');
    assert.equal(queries[0], 'statechart_spawn(Pid, [');
    assert.ok(await page.isDisabled('#query-menu button:nth-child(2)'));
    assert.equal(queries.at(-1), 'statechart_halt($Pid, Reply, 1).');
    await page.keyboard.press('Escape');
    assert.deepEqual([await page.isEnabled('#toolbar-run'), await page.getAttribute('#toolbar-run', 'aria-label'), await page.isDisabled('#terminal-stop')],
      [false, 'Run', true], 'Run and Stop');
    assert.equal(await page.$eval('#toolbar-run', button => button.closest('#terminal .wps-terminal-toolbar .wps-answers') !== null), true,
      'in the Terminal toolbar, seen from every view');
    assert.equal(await page.$('#chart-run-status'), null, 'no status before a run');
    const filters = () => page.$$eval('#logger button[aria-pressed=true]', buttons => buttons.map(b => b.textContent));
    assert.deepEqual(await filters(), ['Info', 'SXML trace']);
    await page.setViewportSize({width: 1024, height: 768});
    await page.click('#fit');
    const fitted = await page.textContent('#zoom');
    await page.click('#tab-settings');
    await page.locator('#ui-font-size').press('End');
    await page.click('#tab-logger');
    assert.equal(await page.textContent('#zoom'), fitted);
    await page.click('#zoom-in');
    const manual = await page.textContent('#zoom');
    assert.notEqual(manual, fitted);
    await page.setViewportSize({width: 1440, height: 860});
    await page.click('#tab-settings');
    await page.locator('#ui-font-size').press('Home');
    await page.locator('#ui-font-size').press('ArrowRight');
    await page.locator('#ui-font-size').press('ArrowRight');
    await page.click('#tab-logger');
    assert.equal(await page.textContent('#zoom'), manual);
    await page.click('#fit');
    row('Fit persists across larger text and manual zoom survives resizing');
    const chartSource = await page.$eval('.source-pane .CodeMirror', el => el.CodeMirror.getValue());
    const spawn = 'statechart_spawn(Pid,[src_text(<editor>)]).';
    for (const xml of ['<statechart><state></statechart>', '<statechart version="0.2" initial="a"><state id="a"><go to="missing"/></state></statechart>']) {
      await page.evaluate(({xml, spawn}) => {
        document.querySelector('.source-pane .CodeMirror').CodeMirror.setValue(xml);
        const t = jQuery('.wps-terminal-host').terminal();
        t.clear(); t.set_command(''); t.exec(spawn);
      }, {xml, spawn});
      await page.waitForFunction(() => /Query not run/.test(jQuery('.wps-terminal-host').terminal().get_output()), null, {timeout: 3000});
      assert.equal(await page.evaluate(() => jQuery('.wps-terminal-host').terminal().get_command()), spawn);
      assert.equal(await following(page), false);
    }
    await page.evaluate(text => {
      jQuery('.wps-terminal-host').terminal().set_command('');
      document.querySelector('.source-pane .CodeMirror').CodeMirror.setValue(text);
    }, chartSource);
    await page.waitForFunction(() => document.querySelector('#problems').hidden);
    row('a typed spawn checks the latest XML and transition targets before contacting the node');
    row('Queries lists chart events in the Terminal and disables them until spawn');

    await page.evaluate(() => jQuery('.wps-terminal-host').terminal().clear());
    await page.click('#terminal-queries');
    await page.click('#query-menu button:first-child');
    await page.waitForFunction(`(${ACTIVE})() !== ''`);
    await idle(page);
    assert.match((await shown(page)).replace(/\n/g, ''), /\?- statechart_spawn\(Pid, \[\s*src_text\(<editor>\)\s*\]\)\.% <editor> expanded from "02 spaghetti\.xml"\.Pid = \S+\./);
    assert.deepEqual(await filters(), ['SXML trace']);
    assert.equal(await page.locator('#logger .wps-logger-item:not(.trace)').count(), 0);
    await page.locator('#logger').getByRole('button', {name: 'API traffic'}).click();
    assert.deepEqual(await filters(), ['SXML trace', 'API traffic']);
    const before = await page.evaluate(ACTIVE);
    const followed = /Pid = (\d+)\./.exec((await shown(page)).replace(/\n/g, ''))[1];
    await page.evaluate(() => jQuery('.wps-terminal-host').terminal().exec('self(Pid).'));
    await page.waitForTimeout(300);
    await idle(page);
    await page.click('#terminal-queries');
    await page.getByRole('menuitem', {name: '$Pid ! c.', exact: true}).click();
    await page.waitForFunction(`(${ACTIVE})() !== ${JSON.stringify(before)}`);
    await idle(page);
    assert.ok((await shown(page)).includes('?- ' + followed + ' ! c.\ntrue.'));
    assert.match(await page.innerText('#terminal-heading #chart-run-status'), /^Live/);
    assert.equal(await page.locator('.wps-document-title #chart-run-status').count(), 0);
    assert.equal(await page.$('.chart-toolbar #chart-run-controls button'), null);
    assert.ok(await page.isVisible('#direction') && await page.isDisabled('#direction'));
    assert.equal(await page.$('.wps-chart-area #chart-run-banner'), null);
    assert.equal(await page.getAttribute('.brand .wps-home', 'href'), 'https://www.swi-prolog.org/');
    for (const mode of ['light', 'dark']) {
      await page.click('[data-theme=' + mode + ']');
      const bg = await page.$eval('#logger .wps-logger-item', item => getComputedStyle(item).backgroundColor);
      assert.equal(bg === 'rgb(255, 255, 255)', mode === 'light', mode + ' logger background');
    }
    row('chart toolbar: Queries spawns the chart and the diagram follows it, Queries sends to the followed actor even after rebinding Pid');

    // Abort targets the followed actor even after rebinding Pid.
    assert.ok(await page.isEnabled('#terminal-abort'));
    const first = /Pid = (\S+)\./.exec((await shown(page)).replace(/\n/g, ''))[1];
    await page.evaluate(() => jQuery('.wps-terminal-host').terminal().clear());
    assert.ok(await page.isDisabled('#toolbar-run'));
    await page.click('#terminal-abort');
    await page.waitForSelector('#chart-run-status', {state: 'detached'});
    await idle(page);
    assert.ok(await page.isDisabled('#terminal-abort'));
    assert.deepEqual(await filters(), ['Info', 'SXML trace']);
    await chooseQuery(page);
    await page.waitForFunction(`(${ACTIVE})() !== '' && /Pid = /.test(jQuery('.wps-terminal-host').terminal().get_output())`, null, {timeout: 60000});
    await idle(page);
    let output = (await shown(page)).replace(/\n/g, '');
    assert.match(output, new RegExp('^\\?- statechart_halt\\(' + first + ',\\s*_,\\s*1\\)\\.true\\.\\?- statechart_spawn\\(.*Pid = (?!' + first + '\\.)\\S+\\.$'), output);
    assert.ok(await page.isEnabled('#terminal-abort'));
    assert.deepEqual(await filters(), ['SXML trace']);
    row('Abort halts the followed chart and Queries can spawn it again');

    await page.click('#terminal-queries');
    await page.click('#query-menu button:last-child');
    await page.waitForSelector('#chart-run-status', {state: 'detached'});
    await idle(page);
    assert.match((await shown(page)).replace(/\n/g, ''), /\?- statechart_halt\([^,]+,\s*Reply,\s*1\)\.Reply\s*=/);
    assert.equal(await page.evaluate(ACTIVE), '');
    assert.equal(await page.isDisabled('#terminal-stop'), true);
    assert.deepEqual(await filters(), ['Info', 'SXML trace']);
    row('Logger starts each chart with only SXML trace and restores filters after Abort and Halt');
    assert.deepEqual([await page.$('#chart-run-status'), await page.$('#chart-run-controls')], [null, null]);
    await page.click('#terminal-queries');
    assert.ok(await page.isDisabled('#query-menu button:nth-child(2)'));
    await page.keyboard.press('Escape');
    await chooseQuery(page);
    await page.waitForSelector('#chart-run-status');
    await idle(page);
    const previous = await page.textContent('#chart-run-controls code');
    await page.click('#open');
    await page.click('#open-example');
    await page.click('#example-menu button:has-text("01 pause-and-resume")');
    await page.waitForSelector('.wps-detached');
    assert.equal(await page.textContent('.wps-detached code'), previous);
    await chooseQuery(page);
    await activeIs(page, 'game,play,s1');
    await idle(page);
    const current = await page.textContent('#chart-run-controls code');
    assert.notEqual(current, previous);
    await page.click('.wps-detached button:first-of-type');
    await page.waitForSelector('.wps-detached', {state: 'detached'});
    await idle(page);
    assert.equal(await page.textContent('#chart-run-controls code'), current);
    await page.evaluate(() => jQuery('.wps-terminal-host').terminal().exec('read(Value).'));
    await page.waitForSelector('textarea[aria-label="Prolog response"]');
    assert.ok(await page.isEnabled('#terminal-abort'));
    assert.equal(await page.getAttribute('#terminal-abort', 'aria-label'), 'Abort');
    assert.equal(await page.getAttribute('#terminal-abort', 'title'), 'Abort the running query');
    assert.match(await page.innerText('#terminal-heading'), /Waiting for input/);
    assert.equal(await page.textContent('#terminal-heading code'), current);
    await page.click('#terminal-abort');
    await idle(page);
    assert.match(await page.innerText('#terminal-heading'), /Ready for query/);
    assert.equal(await page.textContent('#terminal-heading code'), current);
    assert.equal(await page.textContent('#chart-run-controls code'), current);
    assert.equal(await page.getAttribute('#terminal-abort', 'aria-label'), 'Halt chart');
    assert.equal(await page.getAttribute('#terminal-abort', 'title'), 'Halt chart ' + current.slice(4));
    row('Abort while waiting for input targets the query and leaves the chart running');
    await run(page, 'statechart_halt($Pid, Reply, 1).');
    await page.waitForSelector('#chart-run-status', {state: 'detached'});
    assert.ok(await page.isDisabled('#terminal-abort'));
    row('changing examples keeps the previous PID separate and a typed halt ends tracking');
    await chooseQuery(page);
    await activeIs(page, 'game,play,s1');
    await idle(page);
    const linked = await page.textContent('#chart-run-controls code');
    await page.evaluate(() => jQuery('.wps-terminal-host').terminal().exec('X = .'));
    await page.waitForFunction(() => jQuery('.wps-terminal-host').terminal().get_command() === 'X = .', null, {timeout: 5000});
    assert.ok((await shown(page)).replace(/\n/g, '').includes('No longer following chart ' + linked));
    assert.equal(await page.evaluate(ACTIVE), '');
    await page.evaluate(() => jQuery('.wps-terminal-host').terminal().set_command(''));
    await chooseQuery(page);
    await activeIs(page, 'game,play,s1');
    await idle(page);
    assert.notEqual(await page.textContent('#chart-run-controls code'), linked);
    await page.click('#terminal-abort');
    await page.waitForSelector('#chart-run-status', {state: 'detached'});
    await idle(page);
    row('a shell syntax error reports lost chart tracking and a new actor can be started');
    await page.click('#mode-prolog');
    assert.equal(await page.textContent('#terminal-queries'), '?-');
    assert.equal(await page.isVisible('#toolbar-run'), true);
    row('chart toolbar: the halt query halts the chart, Run comes back, and event controls are disabled');
  } finally {
    assert.deepEqual(errors, [], 'no page errors in the chart toolbar checks');
    await context.close();
    server.close();
    server.closeAllConnections();
  }
}
(async () => {
  const browser = await chromium.launch({headless: true, executablePath: chrome});
  try {
    for (const node of nodes) {
      if (node === 'browser') { await browserNode(browser); await tourAndLinks(browser); await listsAndInput(browser); await statusAndWorkspace(browser); await chartToolbar(browser); await auditRegressions(browser); }
      else await remoteNode(browser, Number(node));
    }
  } finally {
    await browser.close();
    for (const row of rows) console.log(JSON.stringify(row));
    if (process.env.STUDIO_REPORT) fs.writeFileSync(process.env.STUDIO_REPORT, JSON.stringify(rows, null, 2) + '\n');
  }
  console.log('Trinity Studio in Chrome: ' + rows.length + ' checks passed on ' + nodes.join(', '));
})().catch(error => { console.error(error); process.exitCode = 1; });
