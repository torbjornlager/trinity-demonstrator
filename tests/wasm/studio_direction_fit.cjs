'use strict';
// Pass a local Studio URL as the first argument.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

(async () => {
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:940}});
    page.setDefaultTimeout(7500);
    await page.addInitScript(()=>localStorage.setItem('wps.welcomeDismissed','1'));
    await page.goto(process.argv[2]);
    await page.click('#mode-sxml');
    await page.waitForSelector('#chart svg.chart g.state');
    const transform = () => page.locator('#chart svg.chart g[transform]').first().getAttribute('transform');
    for (let i=0; i<2; ++i) {
      for (let j=0; j<5; ++j) await page.click('#zoom-out');
      const small = await transform();
      await page.click('#direction');
      await page.waitForFunction(old => document.querySelector('#chart svg.chart g[transform]')?.getAttribute('transform') !== old,small);
      const automatic = await transform();
      await page.click('#fit');
      assert.equal(automatic,await transform());
      assert.notEqual(automatic,small);
    }
    console.log('PASS both direction changes match explicit Fit');
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
