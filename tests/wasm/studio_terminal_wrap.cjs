// Run with the URL of a Studio ACTOR node, without /studio.
const assert = require('node:assert/strict');

async function check(browser) {
  try {
    for (const search of ['', '?node=swi-wasm']) {
      const page = await browser.newPage({viewport: {width: 1280, height: 800}});
      page.setDefaultTimeout(12000);
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(() => localStorage.setItem('wps.welcomeDismissed', '1'));
      await page.goto(process.argv[2] + '/studio' + search + '#sxml-08');
      await page.waitForFunction(() => window.webPrologStudio?.terminalState === 'query' &&
        document.querySelector('#filename').textContent.includes('08'));
      await page.click('#terminal-queries');
      await page.locator('#query-menu button').first().click();
      await page.waitForFunction(() => webPrologStudio.terminalState === 'query' &&
        document.querySelector('.terminal-output').textContent.includes('p(a,d)'));
      // Exercise the late-write path regardless of the runtime's message order.
      await page.evaluate(() => webPrologStudio.$refs.terminal.screen.stream('Late: [p(a,b),p(b,c),p(c,d),p(a,d)]'));
      await page.waitForFunction(() => document.querySelector('.terminal-output').textContent.includes('Late:'));
      for (const width of [1280, 1550]) {
        await page.setViewportSize({width, height: 800});
        await page.waitForTimeout(300);
        const result = await page.evaluate(() => {
          const output = document.querySelector('.terminal-output');
          const prompt = document.querySelector('.cmd .cmd-prompt span');
          const walker = document.createTreeWalker(output, NodeFilter.SHOW_TEXT);
          const range = document.createRange();
          const broken = [], terms = [];
          let node;
          while ((node = walker.nextNode())) {
            for (const match of node.data.matchAll(/p\(\w,\w\)|[a-zA-Z_]{4,}/g)) {
              range.setStart(node, match.index);
              range.setEnd(node, match.index + match[0].length);
              const rects = [...range.getClientRects()];
              if (rects.some(r => r.top > rects[0].top + 2)) broken.push(match[0]);
              if (match[0].startsWith('p(')) terms.push(match[0]);
            }
          }
          return {broken, terms, left: prompt.getBoundingClientRect().left - output.getBoundingClientRect().left,
            gap: prompt.getBoundingClientRect().top - output.getBoundingClientRect().bottom,
            overflow: output.scrollWidth - output.clientWidth};
        });
        assert.deepEqual(result.broken, []);
        assert.ok(result.terms.length >= 10, JSON.stringify(result));
        assert.ok(Math.abs(result.left) < 2 && result.gap >= -2 && result.overflow <= 1, JSON.stringify(result));
      }
      await page.evaluate(() => webPrologStudio.$refs.terminal.term.exec('write(a),write(b).'));
      await page.waitForFunction(() => webPrologStudio.terminalState === 'query' &&
        document.querySelector('.terminal-output').textContent.includes('ab'));
      assert.deepEqual(errors, []);
      console.log('PASS', browser.browserType().name(), search || 'native');
      await page.close();
    }
  } finally { await browser.close(); }
}

(async () => {
  await check(await require('playwright').chromium.launch({channel: 'chrome'}));
  await check(await require(process.env.WEBKIT_DRIVER || 'playwright').webkit.launch());
})().catch(error => { console.error(error); process.exitCode = 1; });
