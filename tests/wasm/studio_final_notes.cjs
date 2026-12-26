// Run against a Studio ACTOR node, e.g. node studio_final_notes.cjs http://localhost:3061
const assert = require('node:assert/strict');

async function check(browser) {
  try {
    for (const search of ['', '?node=swi-wasm']) {
      for (const example of ['08', '09']) {
        const page = await browser.newPage({viewport: {width: 1440, height: 900}});
        page.setDefaultTimeout(12000);
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.addInitScript(() => localStorage.setItem('wps.welcomeDismissed', '1'));
        await page.goto(process.argv[2] + '/studio' + search + '#sxml-' + example);
        await page.waitForFunction(n => window.webPrologStudio?.terminalState === 'query' &&
          document.querySelector('#filename').textContent.includes(n), example);
        assert.doesNotMatch(await page.locator('body').innerText(), /\bpreview\b/i);
        const note = page.locator('#chart .note-content').first();
        const original = await note.textContent();
        const final = example === '08' ? 'f' : 'stop';
        const expected = example === '08'
          ? ['p(a,b).', 'p(b,c).', 'p(c,d).', 'p(a,c).', 'p(b,d).', 'p(a,d).']
          : Array(4).fill('int(5).');
        for (const index of example === '08' ? [0] : [0, 1]) {
          if (index) await page.waitForSelector('#chart g.state.active[data-state="init"]');
          await page.click('#terminal-queries');
          await page.locator('#query-menu button').nth(index).click();
        }
        const marker = page.locator('#chart g.state.active[data-state="' + final + '"]');
        await marker.waitFor();
        await page.waitForFunction(text =>
          document.querySelector('#chart .note-content')?.textContent.replace(/\s/g, '') === text,
          expected.join(''));
        assert.equal(await page.locator('#chart svg.chart.running').count(), 0);
        await marker.click();
        await marker.waitFor({state: 'detached'});
        await page.waitForFunction(text =>
          document.querySelector('#chart .note-content')?.textContent === text, original);
        assert.deepEqual(errors, []);
        console.log('PASS', browser.browserType().name(), search || 'native', example);
        await page.close();
      }
    }
  } finally { await browser.close(); }
}

(async () => {
  await check(await require('playwright').chromium.launch({channel: 'chrome'}));
  await check(await require(process.env.WEBKIT_DRIVER || 'playwright').webkit.launch());
})().catch(error => { console.error(error); process.exitCode = 1; });
