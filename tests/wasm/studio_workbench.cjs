// Run against a WORKBENCH Studio URL with Playwright and Chrome.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({channel: 'chrome'});
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const url = new URL(process.argv[2]);
    const mode = page.locator('#workbench-mode');
    async function open() {
      await page.goto(url.href);
      await page.waitForFunction(() => window.webPrologStudio?.terminalState === 'query');
      await page.evaluate(() => {
        webPrologStudio.welcomeOpen = false;
        webPrologStudio.$refs.editor.editor.setValue('answer(42).');
        webPrologStudio.selectTab('settings');
      });
      await page.locator('#browser-mode').waitFor();
      assert.equal(await page.locator('.wps-terminal-toolbar .wps-profile').count(), 0);
    }
    async function verify(expected) {
      assert.equal(await mode.inputValue(), expected);
      await page.waitForFunction(m => webPrologStudio.terminalNode.transport === m &&
        webPrologStudio.terminalState === 'query', expected);
      await page.evaluate(() => {
        webPrologStudio.$refs.terminal.term.clear();
        webPrologStudio.runQuery('answer(X).');
      });
      await page.waitForFunction(() => webPrologStudio.terminalState === 'query' &&
        webPrologStudio.$refs.terminal.term.get_output().includes('X = 42'));
      console.log(expected, 'query passed');
    }
    await open();
    await verify('actor');
    page.once('dialog', d => d.dismiss());
    await mode.selectOption('stateless');
    await verify('actor');
    page.on('dialog', d => d.accept());
    await mode.selectOption('isotope');
    await verify('isotope');
    await mode.selectOption('stateless');
    await verify('stateless');
    await open();
    await verify('stateless');
    await page.click('#preferences-reset');
    await page.waitForFunction(() => webPrologStudio.terminalNode.transport === 'actor');
    await open();
    await verify('actor');
    url.searchParams.set('node', 'swi-wasm');
    await open();
    assert.equal(await mode.count(), 0);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
