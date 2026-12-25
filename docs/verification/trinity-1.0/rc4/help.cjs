// node help.cjs http://localhost:36514
const assert = require('node:assert/strict');
const studio = new URL('/studio?node=swi-wasm', process.argv[2]);

async function check(browser) {
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(15000);
    await page.addInitScript(() => localStorage.setItem('wps.welcomeDismissed', '1'));
    await page.goto(studio.href);
    await page.click('#studio-help');
    const [manual] = await Promise.all([
      page.waitForEvent('popup'),
      page.click('#help-manual')
    ]);
    await manual.waitForSelector('h1');
    assert.equal(manual.url(), new URL('/manual', studio).href);
    assert.equal(await manual.title(), 'Web Prolog manual · Trinity 1.0');
    assert.equal(await manual.locator('.predicate-entry').count(), 69);
    assert.equal(await manual.evaluate(() => window.opener === null), true);
    const mark = page.locator('.brand-mark');
    assert.equal(await mark.getAttribute('src'), '/img/swi-logo.png');
    assert.deepEqual(await mark.evaluate(image => [
      image.getBoundingClientRect().width, getComputedStyle(image).borderWidth
    ]), [42, '0px']);
    console.log(browser.browserType().name(), 'Help and logo passed');
  } finally {
    await browser.close();
  }
}

(async () => {
  await check(await require('playwright').chromium.launch({channel: 'chrome'}));
  const {webkit} = require(process.env.WEBKIT_DRIVER || 'playwright');
  await check(await webkit.launch());
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
