'use strict';
// Web Prolog Studio in real Chrome against the local native nodes, as
// tests/wasm/terminal_output_browser.cjs checks the demonstrator: program
// output as a character stream, time/1's green elapsed line, a 5,000-line
// burst that neither blocks the page nor bloats the logger, and Abort sent at
// once during endless output. Also what only Studio's page shows: the editor's program
// loaded before a query, paging, the status bar and the node menu, and, on
// the browser node, the demonstrator's portable-binding checks
// (tests/wasm/swi_wasm_portable_bindings_browser.cjs) and the editor pane's
// views with the terminal where SXML Studio has its diagram. Phase 5 of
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

const PORTS = {1: 3051, 2: 3052, 3: 3053, 4: 3055};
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
const following = page => page.getAttribute('#toolbar-run', 'aria-label').then(label => label === 'Restart chart');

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

    // The node's shared database, read-only, left of the editor.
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
    assert.equal(await page.textContent('#terminal-state'), 'More answers: ; or space for the next, Enter to stop');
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
      assert.equal(await page.isDisabled('button:has-text("Abort")'), true, 'no Abort on ISOBASE');
      output = await run(page, 'write(a).');
      assert.match(output, /Unknown procedure: write\/1/, output);
      row('ISOBASE: no Abort, no output predicates');
      await page.click('#mode-sxml');
      await page.waitForSelector('#toolbar-run');
      assert.deepEqual([await page.isDisabled('#toolbar-run'), await page.getAttribute('#toolbar-run', 'title'), await page.isDisabled('#toolbar-stop')],
        [true, 'Charts run on an ACTOR node · choose one from the node menu', true]);
      await page.click('#mode-prolog');
      row('ISOBASE: Run in SXML mode says charts run on an ACTOR node');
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

// The terminal shares the editor pane, in the place of SXML Studio's diagram:
// Source, Split (side by side or stacked) and Terminal, a divider between
// editor and terminal, and the layout kept across a reload. Runner, Logger
// and Settings are the side panel's tabs.
async function layout(page, row) {
  const view = () => page.evaluate(() => [document.body.dataset.view, document.body.dataset.layout]);
  assert.deepEqual(await view(), ['split', 'vertical']);
  assert.deepEqual(await page.$$eval('#side-panel [role=tab]', tabs => tabs.map(tab => tab.id)), ['tab-runner', 'tab-logger', 'tab-settings']);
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
    ['terminal-next', 'terminal-stop', 'terminal-abort', 'terminal-clear', 'terminal-restart']);
  assert.ok((await box(page, '#terminal-next')).w < 40, 'icon buttons');
  const first = await box(page, '#terminal-next');
  const last = await box(page, '#terminal-restart');
  assert.ok(Math.abs((first.x + last.x + last.w) / 2 - (tools.x + tools.w / 2)) < 2, 'the groups are centred, as in the editor');
  assert.equal(await page.textContent('.statusbar #terminal-state'), 'Ready', 'the state is in the status bar');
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
  row('layout: terminal beside the editor, Runner, Logger and Settings in the side panel, icon toolbars, state in the status bar, text level and as far apart, one scrollbar style');

  await page.click('.view-switch [data-view=source]');
  assert.equal(await box(page, '.wps-terminal-host'), null);
  assert.ok((await box(page, '.source-pane .code-wrap')).w > editor.w + 100, 'Source widens the editor');
  await page.click('.view-switch [data-view=terminal]');
  assert.equal(await box(page, '.source-pane .code-wrap'), null);
  assert.ok((await box(page, '.wps-terminal-host')).w > terminal.w + 100, 'Terminal widens the terminal');
  assert.match(await run(page, 'X = 1.'), /\nX = 1\.$/);
  row('layout: Source and Terminal views');

  await page.click('.view-switch [data-view=split]');
  await page.waitForSelector('#split-menu [data-split=below]');
  assert.equal(await page.getAttribute('#split-menu [data-split=beside]', 'aria-checked'), 'true');
  await page.click('#split-menu [data-split=below]');
  assert.equal(await page.$('#split-menu'), null, 'the menu closes');
  assert.deepEqual(await view(), ['split', 'horizontal']);
  editor = await box(page, '.source-pane .code-wrap');
  terminal = await box(page, '.wps-terminal-host');
  assert.ok(terminal.y >= editor.y + editor.h - 1, 'the terminal is below the editor');
  const before = Number(await page.getAttribute('#source-divider', 'aria-valuenow'));
  await page.focus('#source-divider');
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
  const after = Number(await page.getAttribute('#source-divider', 'aria-valuenow'));
  assert.ok(after > before, 'the divider moves: ' + before + ' -> ' + after);
  assert.ok((await box(page, '.source-pane .code-wrap')).h > editor.h + 40, 'the editor grows');
  row('layout: stacked split and the divider');

  await page.reload();
  await page.waitForFunction(() => typeof jQuery !== 'undefined' && document.querySelector('.wps-terminal-host .cmd'));
  await idle(page, 60000);
  assert.deepEqual(await view(), ['split', 'horizontal']);
  assert.equal(Number(await page.getAttribute('#source-divider', 'aria-valuenow')), after);
  row('layout: kept across a reload');
}

// SXML mode: the mode tabs swap the program for a statechart, the diagram
// takes the terminal's place, and the same terminal, with its session, moves
// to the side panel.
async function sxmlMode(page, row) {
  const cm = () => page.evaluate(() => document.querySelector('.source-pane .CodeMirror').CodeMirror.getValue());
  const setChart = text => page.evaluate(text => document.querySelector('.source-pane .CodeMirror').CodeMirror.setValue(text), text);
  const states = () => page.evaluate(() => document.querySelectorAll('#chart svg.chart g.state').length);
  const sideTabs = () => page.$$eval('#side-panel [role=tab]', tabs => tabs.map(tab => tab.id + (tab.getAttribute('aria-selected') === 'true' ? '*' : '')));
  const where = () => page.evaluate(() => document.querySelector('.wps-terminal-host').closest('#side-terminal') ? 'side' : 'pane');
  const program = await cm();
  assert.match(await run(page, 'X = 7.'), /\nX = 7\.$/);
  assert.deepEqual(await page.$$eval('.wps-mode-tabs [role=tab]', tabs => tabs.map(t => t.id + ':' + t.getAttribute('aria-selected'))),
    ['mode-prolog:true', 'mode-sxml:false']);
  await page.click('#mode-sxml');
  await page.waitForFunction(() => document.querySelector('#chart svg.chart g.state'));
  assert.match(await cm(), /<statechart version="0.2"/, 'a new chart');
  assert.deepEqual([await page.textContent('#filename'), await where(), await sideTabs()],
    ['untitled.sxml', 'side', ['tab-inspector', 'tab-terminal*', 'tab-logger', 'tab-settings']]);
  assert.equal(await box(page, '#terminal'), null, 'the terminal\'s place in the pane is the diagram\'s');
  assert.ok(await box(page, '#diagram .chart-host') && await box(page, '#side-terminal .wps-terminal-host'));
  assert.equal(await page.getAttribute('.view-switch [data-view=terminal]', 'aria-label'), 'Diagram');
  assert.ok(await box(page, '#source-format'), 'Format XML');
  let output = await run(page, 'Y is $X + 1.');
  assert.match(output, /\nY = 8\.$/, output);
  output = await run(page, 'once(p(X)).');
  assert.match(output, /\nX = 1\.$/, 'the program is still loaded: ' + output);
  row('SXML mode: chart, diagram, and the same terminal session in the side panel');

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
  await page.click('#source-format');
  assert.ok((await cm()).split('\n').length > 4, 'formatted: ' + await cm());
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
  // The side panel is narrow, so the terminal wraps its lines.
  assert.match(output.replace(/\n/g, ''), /% <editor> expanded from "untitled\.sxml"\.Pid = \S+\.$/, output);
  row('SXML mode: src_text(<editor>) sends the chart from the side panel\'s terminal');

  // The chart is kept across a reload, in SXML mode.
  const chart = await cm();
  await page.reload();
  await page.waitForFunction(() => typeof jQuery !== 'undefined' && document.querySelector('#side-terminal .wps-terminal-host .cmd'));
  await idle(page, 60000);
  await page.waitForFunction(() => document.querySelectorAll('#chart svg.chart g.state').length === 2);
  assert.deepEqual([await cm(), await page.getAttribute('#mode-sxml', 'aria-selected'), await sideTabs()],
    [chart, 'true', ['tab-inspector', 'tab-terminal*', 'tab-logger', 'tab-settings']]);
  row('SXML mode: kept across a reload');

  // Back to Web Prolog: the program, and the terminal in the pane.
  await page.click('#mode-prolog');
  assert.deepEqual([await cm(), await where(), await sideTabs()], [program, 'pane', ['tab-runner*', 'tab-logger', 'tab-settings']]);
  assert.ok(await box(page, '#terminal .wps-terminal-host'));
  assert.equal(await page.getAttribute('.view-switch [data-view=terminal]', 'aria-label'), 'Terminal');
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
  assert.equal(await following(page), false, 'no chart followed yet');
  let output = await run(page, 'statechart_spawn(Pid, [src_text(<editor>)]).');
  assert.match(output.replace(/\n/g, ''), /Pid = \S+\.$/, output);
  await activeIs(page, 'idle');
  assert.equal(await following(page), true);
  assert.deepEqual(await lit(), {active: ['idle'], fired: []});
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
  await page.waitForSelector('#toolbar-run[aria-label="Run chart"]');
  assert.deepEqual((await lit()).active, []);
  row('running chart: a changed source ends the following');

  await page.evaluate(() => jQuery('.wps-terminal-host').terminal().clear());
  await page.click('#toolbar-run');
  await activeIs(page, 'idle');
  await idle(page);
  await page.click('#toolbar-stop');
  await page.waitForSelector('#toolbar-run[aria-label="Run chart"]');
  await idle(page);
  output = await shown(page);
  assert.match(output.replace(/\n/g, ''), /\?- statechart_spawn\(Pid, \[src_text\(<editor>\)\]\)\..*Pid = (\S+)\.\?- statechart_halt\(\1, _, 1\)\.true\.$/, output);
  assert.deepEqual((await lit()).active, [], 'Stop ends the following');
  row('running chart: Run spawns the chart from the editor and Stop halts it');

  // A datamodel and initial onentry content are traced before the chart's
  // first configuration (examples 04, 09 and 10); the chart is still followed.
  // On the browser node its datamodel note shows the chart's facts, as SXML
  // Studio's does (examples 08 and 09); only that runtime traces them.
  const note = () => page.evaluate(() => [...document.querySelectorAll('#chart svg.chart g.note')].map(g => g.textContent).join(' '));
  await setChart('<statechart version="0.2" initial="start">\n    <datamodel>\n        :- dynamic seed/1.\n    </datamodel>\n' +
    '    <state id="start">\n        <onentry>assertz(seed(1))</onentry>\n        <go on="next" to="start">assertz(seed(2))</go>\n    </state>\n</statechart>\n');
  await page.waitForFunction(() => document.querySelectorAll('#chart svg.chart g.state').length === 1);
  await page.waitForSelector('#toolbar-run[aria-label="Run chart"]');
  await page.click('#toolbar-run');
  await activeIs(page, 'start');
  await idle(page);
  assert.equal(await following(page), true);
  assert.equal(await page.isDisabled('#toolbar-stop'), false, 'Stop is enabled (red) while the chart is followed');
  if (browserNode) {
    await page.waitForFunction(() => /seed\(1\)\./.test([...document.querySelectorAll('#chart svg.chart g.note')].map(g => g.textContent).join(' ')));
    assert.doesNotMatch(await note(), /dynamic/);
    await clickTransition('next');
    await page.waitForFunction(() => /seed\(2\)\./.test([...document.querySelectorAll('#chart svg.chart g.note')].map(g => g.textContent).join(' ')));
    await idle(page);
  }
  await page.click('#toolbar-stop');
  await page.waitForSelector('#toolbar-run[aria-label="Run chart"]');
  await idle(page);
  if (browserNode) {
    await page.waitForFunction(() => /dynamic seed\/1/.test([...document.querySelectorAll('#chart svg.chart g.note')].map(g => g.textContent).join(' ')));
    assert.doesNotMatch(await note(), /seed\(1\)/, 'Stop shows the datamodel\'s source again');
  }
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
  assert.deepEqual(await sideTabs(), ['tab-inspector', 'tab-terminal*', 'tab-logger', 'tab-settings']);

  // A click selects: the Inspector shows the state, and its lines are marked.
  await clickState('busy');
  await settle();
  assert.deepEqual(await sideTabs(), ['tab-inspector*', 'tab-terminal', 'tab-logger', 'tab-settings']);
  assert.equal(await page.inputValue('#inspector #state-id'), 'busy');
  assert.ok(await page.evaluate(() => document.querySelectorAll('.source-selection-gutter').length > 0), 'the selection is marked in the source');
  assert.deepEqual(await page.$$eval('#chart .state-bar button', b => b.map(x => x.dataset.action)), ['child', 'transition', 'connect', 'delete']);
  // The Inspector renames, with references; Undo and Redo take it back and again.
  await page.fill('#inspector #state-id', 'working');
  await page.press('#inspector #state-id', 'Enter');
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
  await page.waitForSelector('#inspector .wps-open-nested');
  await page.evaluate(() => { document.querySelector('#inspector details[data-section=spawn]').open = true; });
  await page.click('#inspector .wps-open-nested');
  await page.waitForFunction(() => document.querySelector('#chart svg.chart g.state[data-state="b"]'));
  assert.deepEqual([await page.textContent('#filename'), await page.getAttribute('#nested-back', 'title')],
    ['↳ nested chart.sxml', 'Back to untitled.sxml']);
  assert.match(await cm(), /^<statechart version="0.2" initial="a">/);
  await clickState('b', true);
  await page.waitForSelector('#chart .inplace input');
  await page.fill('#chart .inplace input', 'done');
  await page.press('#chart .inplace input', 'Enter');
  await page.waitForFunction(() => /id="done"/.test(document.querySelector('.source-pane .CodeMirror').CodeMirror.getValue()));
  await page.click('#nested-back');
  await page.waitForFunction(() => document.querySelector('#chart svg.chart g.state[data-state="outer"]') && !document.querySelector('#nested-back'));
  assert.match(await cm(), /<go on="next" to="done"\/>\n {16}<\/state>\n {16}<state id="done"\/>/);
  assert.equal(await page.textContent('#filename'), 'untitled.sxml');
  row('editing: a nested chart as a document of its own, written back into its parent');

  // While a chart is followed, the diagram and the Inspector do not edit.
  await run(page, 'statechart_spawn(Pid, [src_text(<editor>)]).');
  await page.waitForSelector('#toolbar-run[aria-label="Restart chart"]');
  await clickState('outer');
  await settle();
  assert.deepEqual([await page.isDisabled('#inspector #state-id'), await page.isDisabled('#direction'),
    await page.$$eval('#chart .state-bar:not([hidden]) button', b => b.length)], [true, true, 0]);
  await page.keyboard.press('Delete');
  await settle();
  assert.match(await cm(), /id="outer"/);
  assert.equal(await page.textContent('.editor-foot [role=status]'), 'Stop the chart to edit it');
  await page.click('#toolbar-stop');
  await idle(page);
  assert.equal(await page.isDisabled('#inspector #state-id'), false);
  row('editing: none while a chart is followed, until Stop');
  await page.click('#mode-prolog');
}

// The Runner, on a first visit: an example the node runs is open, the Runner
// shows it and the shared database is closed. The Runner's buttons run the
// program's example queries in the terminal; one waits while the terminal is
// busy, and an answer with more to come is kept first.
async function runner(page, row) {
  const queries = () => page.$$eval('.wps-runner-query code', codes => codes.map(code => code.textContent));
  const terminalText = async () => (await shown(page)).replace(/\n/g, '');
  await page.waitForFunction(() => document.querySelector('#filename').textContent === '06 ping-pong.pl');
  assert.deepEqual([await page.getAttribute('#tab-runner', 'aria-selected'), await page.getAttribute('#toggle-shared', 'aria-pressed')],
    ['true', 'false']);
  assert.equal(await page.textContent('.wps-runner-name'), '06 ping-pong.pl');
  assert.match(await page.textContent('.wps-runner-head'), /ping_pong is det\./);
  const paragraphs = () => page.$$eval('.wps-runner-about p:not(.wps-runner-head)', ps => ps.length);
  assert.equal(await paragraphs(), 1);
  await page.click('.wps-runner-more');
  assert.ok(await paragraphs() > 1);
  assert.deepEqual(await queries(), ['ping_pong.']);
  await page.evaluate(() => jQuery('.wps-terminal-host').terminal().clear());
  await page.click('.wps-runner-query');
  await page.waitForTimeout(300);
  await idle(page);
  // The two actors print after the answer.
  await page.waitForFunction(() => /Ping received pong/.test(jQuery('.wps-terminal-host').terminal().get_output()));
  assert.match(await terminalText(), /\?- ping_pong\..*true\..*Pong received ping/, await shown(page));
  row('Runner: a first visit opens ping-pong, described, and runs its query from a button');

  await setProgram(page, 'r(1).\nr(2).\n\n/** <examples>\n\n% All of them.\n\n?- r(X).\n\n?- r(2).\n\n?- sleep(1), writeln(slept).\n*/\n');
  await page.waitForFunction(() => document.querySelectorAll('.wps-runner-query').length === 3);
  assert.deepEqual(await queries(), ['r(X).', 'r(2).', 'sleep(1), writeln(slept).']);
  assert.equal(await page.textContent('.wps-runner-note'), 'All of them.');
  assert.match(await page.textContent('.wps-runner-about'), /A comment at the start of the program describes it here\./);
  const button = n => page.click('.wps-runner-list li:nth-child(' + n + ') .wps-runner-query');
  await page.evaluate(() => jQuery('.wps-terminal-host').terminal().clear());
  await button(1);
  await page.waitForTimeout(300);
  await idle(page);
  assert.match(await page.textContent('#terminal-state'), /^More answers/);
  await button(2);
  await page.waitForTimeout(300);
  await idle(page);
  assert.match(await terminalText(), /\?- r\(X\)\..*X = 1\..*\?- r\(2\)\..*true\.$/, await shown(page));
  row('Runner: a query after an answer with more to come keeps the answer, then runs');
  await page.evaluate(() => jQuery('.wps-terminal-host').terminal().clear());
  await button(3);
  await page.waitForFunction(() => /^Running/.test(document.querySelector('#terminal-state').textContent));
  await button(2);
  assert.match(await page.textContent('.wps-runner-status'), /^Runs when the running query ends\./);
  await page.waitForFunction(() => document.querySelector('.wps-runner-status').textContent === '');
  await idle(page);
  assert.match(await terminalText(), /sleep\(1\), writeln\(slept\)\..*slept.*true\..*\?- r\(2\)\..*true\.$/, await shown(page));
  row('Runner: a query while one runs waits for it');
  // From the Source view, a query shows the terminal again.
  await page.click('.view-switch [data-view=source]');
  await button(2);
  assert.equal(await page.evaluate(() => document.body.dataset.view), 'split');
  await idle(page);
  row('Runner: from the Source view a query shows the terminal');
}

// The browser node, with the demonstrator's portable-binding checks in Studio's terminal.
async function browserNode(browser) {
  const server = createServer({webRoot, target: 'http://localhost:' + PORTS[3]});
  const port = await listen(server);
  const {context, page, errors} = await open(browser, 'http://localhost:' + port + '/studio?node=swi-wasm');
  const row = (check, extra) => rows.push(Object.assign({node: 'SWI-WASM', check, passed: true}, extra || {}));
  try {
    assert.match(await page.textContent('#status'), /Node: SWI-WASM \(browser node\)/);
    await runner(page, row);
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
    const accept = () => page.once('dialog', dialog => dialog.accept());
    const text = selector => page.evaluate(selector => (document.querySelector(selector) || {}).textContent || '', selector);
    const disabled = selector => page.evaluate(selector => document.querySelector(selector).disabled, selector);
    async function apply() {
      accept();
      await page.click('#shared-apply');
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
    row('shared database: toolbar as the program\'s, name, badge and Apply above it');
    await page.evaluate(() => {
      const cm = document.querySelector('#shared-db .CodeMirror').CodeMirror;
      cm.setValue(cm.getValue() + '\nstudio_shared(42).\n');
    });
    shared = await sharedDb(page);
    assert.deepEqual([shared.badge, await text('#shared-dirty'), await disabled('#shared-apply')], ['not running', '*', false]);
    output = await run(page, 'catch(studio_shared(X), error(existence_error(_, _), _), X = none).');
    assert.doesNotMatch(output, /Restarted/, output);
    assert.match(output, /\nX = none\.$/, output);
    row('shared database: an edit is not run until applied');
    await page.evaluate(() => jQuery('.wps-terminal-host').terminal().clear());
    output = await apply();
    assert.match(flat(output), /% Restarted the browser node with the shared database shared_db\.pl and loaded/, output);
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
    accept();
    await page.click('#shared-open-menu .wps-shared-source');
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

// On the browser node: the welcome's Take the tour, the whole guided tour in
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
    await page.waitForFunction(() => document.querySelector('#filename').textContent === '06 ping-pong.pl');
    await idle(page, 60000);
    await setProgram(page, 'mine(1).\n');
    await page.waitForTimeout(600);
    const stored = () => page.evaluate(() => JSON.stringify(Object.assign({}, localStorage)));
    const before = await stored();
    await page.click('#welcome-tour');
    await page.waitForSelector('#tour-demo-shell[open] iframe');
    const frame = await (await page.$('#tour-demo-shell iframe')).contentFrame();
    await frame.waitForSelector('#studio-tour[open]', {timeout: 90000});
    await page.waitForFunction(() => document.querySelector('#tour-demo-loading').hidden);
    const total = Number(/of (\d+)$/.exec(await frame.textContent('#tour-count'))[1]);
    assert.equal(total, 22);
    const seen = [];
    for (let i = 0; i < total; i++) {
      await frame.waitForFunction(() => !document.querySelector('#tour-next').disabled, null, {timeout: 60000});
      seen.push(await frame.evaluate(() => ({title: document.querySelector('#tour-title').textContent,
        highlight: !document.querySelector('#tour-highlight').hidden, file: document.querySelector('#filename').textContent,
        output: jQuery('.wps-terminal-host').terminal().get_output(),
        chart: [...document.querySelectorAll('#chart svg.chart g.state.active')].length,
        run: (document.querySelector('#toolbar-run') || {}).ariaLabel || '',
        selected: (document.querySelector('#chart svg.chart g.state.selected') || {getAttribute: () => ''}).getAttribute('data-state'),
        stateBar: !!document.querySelector('#chart .state-bar:not([hidden])'),
        layout: (document.querySelector('#layout-selection-title') || {}).textContent || '',
        side: (document.querySelector('#side-panel [role=tab][aria-selected=true]') || {}).id || '',
        logger: (document.querySelector('#logger') || {}).textContent || ''})));
      await frame.click('#tour-next');
    }
    assert.deepEqual(seen.map(step => step.highlight), [false].concat(Array(total - 1).fill(true)), 'every step but the first highlights its part');
    assert.equal(seen[0].file, '06 ping-pong.pl');
    assert.match(seen[5].output, /\?- ping_pong\.[\s\S]*Pong received ping/, 'the tour ran the Runner\'s query');
    // The SXML steps, as SXML Studio's on its Parallel example.
    assert.deepEqual([seen[11].title, seen[11].file, seen[11].side], ['Statecharts in SXML mode', '06 parallel.xml', 'tab-terminal']);
    assert.deepEqual([seen[13].title, seen[13].stateBar, seen[13].selected === '', seen[13].side], ['Work directly in the diagram', true, false, 'tab-inspector']);
    assert.deepEqual([seen[14].title, seen[14].selected, seen[14].layout], ['Let the layout do the work', 'p', 'Selected parallel state — p']);
    assert.deepEqual([seen[17].title, seen[17].run, seen[17].chart > 0], ['Run, restart and stop', 'Restart chart', true]);
    assert.match(seen[17].output, /\?- statechart_spawn\(Pid, /, 'the tour ran the chart');
    assert.match(seen[18].output, /\?- \$Pid ! e\.\ntrue\./, 'and sent it its first example event');
    assert.deepEqual([seen[19].title, seen[19].side], ['Follow the trace', 'tab-logger']);
    assert.match(seen[19].logger, /In: \[p,[\s\S]*To: [\s\S]*On: e/, 'the Logger shows the chart\'s trace: the event, transitions and states');
    assert.deepEqual([seen[20].title, seen[20].run, seen[20].chart], ['Stop the chart', 'Run chart', 0]);
    assert.match(seen[20].output, /\?- statechart_halt\(\S+, _, 1\)\.\ntrue\./, 'and stopped it');
    assert.equal(seen[21].file, '06 ping-pong.pl');
    await page.waitForFunction(() => !document.querySelector('#tour-demo-shell').open);
    assert.equal(await page.locator('#tour-demo-shell iframe').count(), 0);
    assert.deepEqual([await stored(), await program()], [before, 'mine(1).\n'], 'the visitor\'s storage and program are untouched');
    row('tour: Take the tour runs all 22 steps in a copy of the page, the Runner\'s query and SXML Studio\'s steps on a running chart included, and leaves the visitor\'s program alone');

    // Open: Open document and Open example, whose submenu lists the mode's examples; and its keys.
    await page.click('#open');
    await page.waitForSelector('#open-menu');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'open-document');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => document.activeElement.closest('#example-menu'));
    const items = await page.$$eval('#example-menu button', buttons => buttons.map(b => b.textContent));
    assert.deepEqual([items.length, items[0], items[2]], [20, '01 queens', '03 expert-system']);
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.evaluate(() => [!!document.querySelector('#example-menu'), document.activeElement.id].join()), 'false,open-example');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => [!!document.querySelector('#open-menu'), document.activeElement.id].join()), 'false,open');
    await page.click('#open');
    await page.hover('#open-example');
    await page.waitForSelector('#example-menu');
    page.once('dialog', dialog => dialog.accept());
    await page.click('#example-menu button:nth-child(3)');
    await page.waitForFunction(() => document.querySelector('#filename').textContent === '03 expert-system.pl');
    row('Open: Open example lists the examples, by mouse and by keys, and opens one after asking about unsaved changes');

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
// On the browser node: each mode lists its own examples, without extensions;
// a program's request for input is answered in a dialog (Enter sends; Escape
// leaves it to the terminal; Abort query aborts), unless Settings turns that off.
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
  const listed = () => page.$$eval('.wps-example-group h3, .wps-example-group a', els => els.map(e => e.textContent.trim()));
  const state = () => page.textContent('#terminal-state');
  const dialogOpen = () => page.evaluate(() => document.querySelector('#input-dialog').open);
  try {
    await page.goto('http://localhost:' + port + '/studio?node=swi-wasm#03');
    await page.waitForFunction(() => document.querySelector('#filename').textContent === '03 expert-system.pl');
    await idle(page, 60000);
    let names = await listed();
    assert.deepEqual(names.slice(0, 4), ['Web Prolog code', '01 queens', '02 grammar', '03 expert-system']);
    assert.ok(!names.includes('SXML code') && names.every(n => !/\.(pl|xml)$/.test(n)), names.join(' | '));
    assert.ok(!names.includes('Tutorials'), 'the tutorials are left out for now');
    await page.click('#mode-sxml');
    names = await listed();
    assert.deepEqual(names.slice(0, 3), ['SXML code', '01 pause-and-resume', '02 spaghetti']);
    assert.ok(!names.includes('Web Prolog code'));
    await page.click('#open');
    await page.hover('#open-example');
    await page.waitForSelector('#example-menu');
    assert.equal(await page.textContent('#example-menu button'), '01 pause-and-resume');
    await page.keyboard.press('Escape');
    await page.click('#mode-prolog');
    row('examples: each mode lists its own, without extensions, in the panel and in Open example');

    await page.evaluate(() => jQuery('.wps-terminal-host').terminal().clear());
    await page.click('.wps-runner-query');
    for (const question of ['Does it have feathers?', 'Does it tweet?', 'Is it small?']) {
      await page.waitForFunction(q => document.querySelector('#input-dialog').open && document.querySelector('#input-question').textContent === q, question);
      await page.fill('#input-value', 'yes.');
      await page.press('#input-value', 'Enter');
    }
    await idle(page);
    const output = await shown(page);
    assert.match(output, /Does it have feathers\?\n\|: yes\.\nDoes it tweet\?\n\|: yes\.\nIs it small\?\n\|: yes\./, output);
    assert.equal(await page.evaluate(() => jQuery('.wps-terminal-host').terminal().get_command()), '', 'nothing typed reached the command line');
    row('input dialog: the program\'s questions, answered with Enter, show in the terminal as typed there');

    await page.click('.wps-runner-query');
    await page.waitForSelector('#input-dialog[open]');
    await page.keyboard.press('Escape');
    assert.deepEqual([await dialogOpen(), await state()], [false, 'Waiting for input']);
    await page.keyboard.type('no.');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('#input-dialog').open && document.querySelector('#input-question').textContent === 'Is it cuddly?');
    await page.click('#input-abort');
    await idle(page);
    assert.match(await shown(page), /\|: no\.\nIs it cuddly\?\n[\s\S]*Computation aborted\./);
    row('input dialog: Escape leaves the question to the terminal, and Abort query aborts');

    await page.click('#tab-settings');
    await page.click('#input-dialog-setting');
    assert.equal(await page.evaluate(() => localStorage.getItem('wps.terminal.v1')), '{"inputDialog":false}');
    await page.click('#tab-runner');
    await page.click('.wps-runner-query');
    await page.waitForFunction(() => document.querySelector('#terminal-state').textContent === 'Waiting for input');
    await page.waitForTimeout(500);
    assert.equal(await dialogOpen(), false);
    await page.click('#terminal-abort');
    await idle(page);
    row('input dialog: turned off in Settings, the terminal alone asks');
  } finally {
    assert.deepEqual(errors, [], 'no page errors in the lists and input checks');
    await context.close();
    server.close();
    server.closeAllConnections();
  }
}
// On the browser node: the editor's status line says what the document
// holds (a program's predicates and clauses, a chart's states and
// transitions), and Settings › Workspace shows or hides the Examples panel.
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

    page.on('dialog', dialog => dialog.accept());
    await page.click('#mode-sxml');
    await page.click('#open');
    await page.hover('#open-example');
    await page.waitForSelector('#example-menu');
    await page.click('#example-menu button:nth-child(2)');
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
    assert.equal(await page.isChecked('#show-examples'), true);
    await page.click('#show-examples');
    await page.waitForSelector('#examples-panel', {state: 'detached'});
    assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('wps.layout.v1') || '{}')).examplesVisible, false);
    await page.click('#toggle-examples');
    await page.waitForSelector('#examples-panel');
    assert.equal(await page.isChecked('#show-examples'), true, 'the header button and the setting agree');
    assert.match(await page.textContent('#settings'), /Applies to interface text, source code, the terminal/);
    row('settings: Workspace › Show examples panel, in step with the header\'s Examples button');
  } finally {
    assert.deepEqual(errors, [], 'no page errors in the status line and workspace checks');
    await context.close();
    server.close();
    server.closeAllConnections();
  }
}
// On the browser node: in SXML mode the chart's Runner sits above the
// terminal (its description and example queries), Run in the diagram's
// toolbar spawns the chart and the diagram follows it, and Stop halts it.
async function chartRunner(browser) {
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
    assert.equal(await page.getAttribute('#tab-terminal', 'aria-selected'), 'true');
    assert.equal(await page.textContent('#chart-runner .wps-runner-name'), '02 spaghetti.xml');
    assert.match((await page.textContent('#chart-runner .wps-runner-about')).trim(), /^Spaghetti: transition selection in a deeply nested chart\./);
    const queries = await page.$$eval('#chart-runner .wps-runner-query code', codes => codes.map(c => c.textContent));
    assert.equal(queries.length, 10);
    assert.match(queries[0], /^statechart_spawn\(Pid, \[/);
    assert.deepEqual([queries[1], queries[9]], ['$Pid ! a.', 'statechart_halt($Pid, Reply, 1).']);
    const box = await page.$eval('#side-terminal-panel', panel => [panel.getBoundingClientRect().height,
      panel.querySelector('#chart-runner').getBoundingClientRect().height]);
    assert.ok(box[1] <= box[0] * 0.46, 'the Runner leaves the terminal most of the panel: ' + box);
    assert.deepEqual([await page.isEnabled('#toolbar-run'), await page.getAttribute('#toolbar-run', 'aria-label'), await page.isDisabled('#toolbar-stop')],
      [true, 'Run chart', true], 'Run and Stop at the end of the toolbar, as SXML Studio\'s');
    assert.equal(await page.$eval('.wps-diagram .chart-toolbar', bar => bar.lastElementChild.getAttribute('aria-label')), 'Run controls');
    row('chart Runner: in SXML mode, the chart\'s description and example queries above the terminal');

    await page.evaluate(() => jQuery('.wps-terminal-host').terminal().clear());
    await page.click('#toolbar-run');
    await page.waitForFunction(`(${ACTIVE})() !== ''`);
    await idle(page);
    assert.match((await shown(page)).replace(/\n/g, ''), /\?- statechart_spawn\(Pid, \[\s*src_text\(<editor>\)\s*\]\)\.% <editor> expanded from "02 spaghetti\.xml"\.Pid = \S+\./);
    const before = await page.evaluate(ACTIVE);
    await page.click('#chart-runner .wps-runner-query:has-text("$Pid ! c.")');
    await page.waitForFunction(`(${ACTIVE})() !== ${JSON.stringify(before)}`);
    await idle(page);
    assert.match(await shown(page), /\?- \$Pid ! c\.\ntrue\./);
    row('chart Runner: Run spawns the chart and the diagram follows it; a Runner button sends an event');

    // Restart: Run, while a chart is followed, halts it and spawns it again.
    assert.equal(await page.getAttribute('#toolbar-run', 'aria-label'), 'Restart chart');
    const first = /Pid = (\S+)\./.exec((await shown(page)).replace(/\n/g, ''))[1];
    await page.evaluate(() => jQuery('.wps-terminal-host').terminal().clear());
    await page.click('#toolbar-run');
    await page.waitForFunction(`(${ACTIVE})() !== '' && /Pid = /.test(jQuery('.wps-terminal-host').terminal().get_output())`, null, {timeout: 60000});
    await idle(page);
    let output = (await shown(page)).replace(/\n/g, '');
    assert.match(output, new RegExp('^\\?- statechart_halt\\(' + first + ', _, 1\\)\\.true\\.\\?- statechart_spawn\\(.*Pid = (?!' + first + '\\.)\\S+\\.$'), output);
    assert.equal(await page.getAttribute('#toolbar-run', 'aria-label'), 'Restart chart');
    row('chart Runner: Restart halts the chart and spawns it again, and the diagram follows the new one');

    await page.click('#toolbar-stop');
    await page.waitForSelector('#toolbar-run[aria-label="Run chart"]');
    await idle(page);
    assert.match(await shown(page), /\?- statechart_halt\(\S+, _, 1\)\.\ntrue\.$/);
    assert.equal(await page.evaluate(ACTIVE), '');
    assert.equal(await page.isDisabled('#toolbar-stop'), true);
    await page.click('#chart-runner .wps-runner-fold');
    assert.equal(await page.$('#chart-runner .wps-runner-query'), null);
    assert.equal(await page.getAttribute('#chart-runner .wps-runner-fold', 'aria-expanded'), 'false');
    await page.click('#chart-runner .wps-runner-fold');
    assert.equal(await page.$$eval('#chart-runner .wps-runner-query', b => b.length), 10);
    await page.click('#mode-prolog');
    assert.equal(await page.$('#chart-runner'), null, 'the Web Prolog Runner is a side tab of its own');
    row('chart Runner: Stop halts the chart, Run comes back, and the chart\'s name folds the Runner away');
  } finally {
    assert.deepEqual(errors, [], 'no page errors in the chart Runner checks');
    await context.close();
    server.close();
    server.closeAllConnections();
  }
}
(async () => {
  const browser = await chromium.launch({headless: true, executablePath: chrome});
  try {
    for (const node of nodes) {
      if (node === 'browser') { await browserNode(browser); await tourAndLinks(browser); await listsAndInput(browser); await statusAndWorkspace(browser); await chartRunner(browser); }
      else await remoteNode(browser, Number(node));
    }
  } finally {
    await browser.close();
    for (const row of rows) console.log(JSON.stringify(row));
    if (process.env.STUDIO_REPORT) fs.writeFileSync(process.env.STUDIO_REPORT, JSON.stringify(rows, null, 2) + '\n');
  }
  console.log('Web Prolog Studio in Chrome: ' + rows.length + ' checks passed on ' + nodes.join(', '));
})().catch(error => { console.error(error); process.exitCode = 1; });
