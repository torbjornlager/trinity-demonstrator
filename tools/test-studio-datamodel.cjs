'use strict';
// Run against a local Studio actor node with Playwright available.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const page = await browser.newPage({viewport:{width:1500,height:940}});
    page.setDefaultTimeout(9000);
    await page.addInitScript(() => {
      if (location.protocol === 'http:') localStorage.setItem('wps.welcomeDismissed','1');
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
        await page.goto('http://localhost:' + (process.env.STUDIO_PORT || 3061) + '/studio' + mode + '#sxml-' + id);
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
        await page.waitForFunction(() => document.querySelector('#chart-run-banner')?.innerText.match(/final|finished/i));
        const lines = await note.locator('div').allTextContents();
        assert.deepEqual(lines.map(s=>s.trim()).filter(Boolean),expected);
        assert.doesNotMatch(await page.innerText('#logger'),/datamodel_snapshot/);
        console.log(mode || 'native',id,'final datamodel OK');
      }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
