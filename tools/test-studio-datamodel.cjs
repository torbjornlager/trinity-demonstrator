'use strict';
// Run against a Studio ACTOR node with Playwright available.
// STUDIO_ORIGIN may select a deployed node; STUDIO_PORT defaults to 3061.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const page = await browser.newPage({viewport:{width:1500,height:940}});
    page.setDefaultTimeout(9000);
    await page.addInitScript(() => {
      if (location.protocol === 'http:' || location.protocol === 'https:') localStorage.setItem('wps.welcomeDismissed','1');
    });
    let sent, frames, inspectionRequests;
    page.on('websocket', socket => {
      if (!socket.url().endsWith('/ws')) return;
      socket.on('framesent', f => sent.push(JSON.parse(f.payload)));
      socket.on('framereceived', f => frames.push(JSON.parse(f.payload)));
    });
    page.on('request', r => {
      if (new URL(r.url()).pathname === '/statechart_inspection') inspectionRequests.push(r);
    });
    const run = async text => {
      await page.waitForFunction(() => document.querySelector(".wps-terminal-host .cmd-prompt")?.textContent.includes("?-"));
      await page.click('#terminal-queries');
      await page.locator('#query-menu button').filter({hasText:text}).click();
    };
    const note = page.locator('#chart .note-content');
    for (const mode of ['', '?node=swi-wasm']) {
      for (const id of ['08','09']) {
        await page.goto('about:blank');
        sent = []; frames = []; inspectionRequests = [];
        await page.goto((process.env.STUDIO_ORIGIN || 'http://localhost:' + (process.env.STUDIO_PORT || 3061)) + '/studio' + mode + '#sxml-' + id);
        await note.waitFor();
        await run('statechart_spawn');
        if (id === '09') {
          await note.getByText('(no clauses)',{exact:true}).waitFor();
          await run('integers(');
        }
        const expected = id === '08'
          ? ['p(a,b).','p(b,c).','p(c,d).','p(a,c).','p(b,d).','p(a,d).']
          : Array(4).fill('int(5).');
        await page.waitForFunction(fact => document.querySelector('#chart .note-content')?.textContent.includes(fact), expected.at(-1));
        await page.locator('#chart-run-controls').getByRole('button', {name:'Return to editing', exact:true}).waitFor();
        const lines = await note.locator('div').allTextContents();
        assert.deepEqual(lines.map(s=>s.trim()).filter(Boolean),expected);
        assert.doesNotMatch(await page.innerText('#logger'),/datamodel_snapshot/);
        if (!mode.includes('swi-wasm')) {
          const spawn = sent.find(m => m.command === 'toplevel_spawn');
          assert.equal(spawn.statechart_inspection, true);
          assert.equal(spawn.inspection_transport, undefined);
          assert.doesNotMatch(JSON.stringify(sent), /trinity:inspect-datamodel/);
          const isSnapshot = m => m.type === 'statechart_trace' && m.data.startsWith('datamodel_snapshot(');
          assert.equal(inspectionRequests.length, 0);
          const snapshots = frames.filter(isSnapshot);
          for (const name of ['guard_result', 'transition_fired', 'macrostep_complete']) {
            assert.ok(frames.some(m => m.type === 'statechart_trace' && m.data.startsWith(name)), name);
          }
          assert.equal(snapshots.length, id === '08' ? 4 : 9);
          assert.ok(snapshots[0].pid);
          assert.ok(snapshots.every(s => s.pid === snapshots[0].pid));
          assert.ok(frames.some(s => s.type === 'statechart_trace' && s.pid === snapshots[0].pid && s.data.startsWith('configuration(')));
        }
        console.log(mode || 'native WebSocket',id,'final datamodel OK');
      }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
