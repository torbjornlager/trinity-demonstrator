const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const expected = fs.readFileSync(path.join(__dirname, 'template.xml'), 'utf8');

async function check(browser) {
  try {
    for (const search of ['', '?node=swi-wasm']) {
      const page = await browser.newPage({viewport: {width: 1440, height: 860}});
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('dialog', d => d.accept());
      page.setDefaultTimeout(15000);
      await page.addInitScript(() => localStorage.setItem('wps.welcomeDismissed', '1'));
      await page.goto(process.argv[2] + '/studio' + search + '#sxml-02');
      await page.waitForFunction(() => window.webPrologStudio?.terminalState === 'query' &&
        /02 spaghetti/.test(document.querySelector('#filename').textContent));
      await page.getByRole('button', {name: 'New document', exact: true}).click();
      await page.waitForSelector('#chart g.state[data-state="s1"]');
      const source = () => page.evaluate(() => document.querySelector('.source-pane .CodeMirror').CodeMirror.getValue());
      assert.equal(await source(), expected);
      for (const [i, state] of ['s0', 's1', ''].entries()) {
        await page.click('#terminal-queries');
        const items = page.locator('#query-menu button');
        assert.equal(await items.count(), 3);
        await items.nth(i).click();
        await page.waitForFunction(wanted => {
          const active = [...document.querySelectorAll('#chart g.state.active')];
          return webPrologStudio.terminalState === 'query' &&
            active.map(g => g.getAttribute('data-state')).join(',') === wanted;
        }, state);
      }
      const output = await page.evaluate(() => jQuery('.wps-terminal-host').terminal().get_output());
      assert.match(output.replace(/\s/g,''), /Reply=(true|stopped)\./);
      assert.equal(await source(), expected);
      assert.deepEqual(errors, []);
      console.log(browser.browserType().name(), search || 'native', 'PASS new, spawn, e0, halt');
      await page.close();
    }
  } finally { await browser.close(); }
}

(async () => {
  await check(await require('playwright').chromium.launch({channel: 'chrome'}));
  await check(await require(process.env.WEBKIT_DRIVER || 'playwright').webkit.launch());
})().catch(error => { console.error(error); process.exitCode = 1; });
