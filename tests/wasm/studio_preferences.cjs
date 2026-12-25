// Run with Playwright and Chrome against a Studio ACTOR or WORKBENCH node.
// node tests/wasm/studio_preferences.cjs http://127.0.0.1:23472/studio
const {chromium} = require('playwright');
const assert = require('node:assert/strict');

async function exercise(browser, url) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const ready = async () => {
    await page.waitForFunction(() => window.webPrologStudio?.terminalState === 'query');
    await page.evaluate(() => {
      webPrologStudio.welcomeOpen = false;
      webPrologStudio.selectTab('settings');
    });
  };
  const output = () => page.evaluate(() => webPrologStudio.$refs.terminal.term.get_output());
  const prefs = () => page.evaluate(() => webPrologStudio.terminalPrefs);
  const fonts = () => page.evaluate(() => ['.CodeMirror', '.wps-terminal-host'].map(selector =>
    getComputedStyle(document.querySelector(selector)).fontFamily));
  async function query(goal) {
    await page.evaluate(q => {
      const studio = webPrologStudio;
      studio.$refs.terminal.term.clear();
      studio.runQuery(q);
    }, goal);
    await page.waitForFunction(() => webPrologStudio.terminalState === 'query' &&
      webPrologStudio.$refs.terminal.term.get_output().includes('?-'));
    return output();
  }
  async function probe(changed) {
    // Use identical text again to exercise the terminal format cache.
    const answer = await query("self(Me),writeln('https://example.org').");
    assert.equal(answer.endsWith('\n'), changed, answer);
    assert.equal(/Me = \d+@/.test(answer), changed, answer);
    const host = page.locator('.wps-terminal-host');
    assert.equal(await host.locator('a[href^="https://example.org"]').count(), changed ? 0 : 2);
    assert.equal(await host.locator('.wps-predicate').count() > 0, !changed);
    const error = await query('throw(error(type_error(integer,abc),context(foo,bar))).');
    assert.match(error, changed ? /error\(type_error\(integer,abc\),_\)/ : /Type error/);
    return answer.match(/Me = (\d+)/)[1];
  }
  await page.goto(url.href);
  await ready();
  assert.match(await output(), /Welcome to/);
  const defaults = await prefs();
  const initialFonts = await fonts();
  const pid = await probe(false);
  for (const id of ['hideLocal','exceptions','greeting','notices','spacing','links','highlight']) {
    await page.locator('#terminal-'+id).click();
  }
  await page.locator('#code-family').selectOption({label:'Courier New'});
  const selected = await prefs();
  assert.ok((await fonts()).every(font => font.includes('Courier New')));
  assert.equal(await probe(true),pid,'Changing display options must preserve the session');
  await page.reload();
  await ready();
  assert.deepEqual(await prefs(),selected);
  assert.doesNotMatch(await output(), /Welcome to|% Spawned/);
  assert.doesNotMatch(await query('true.'), /% Spawned/);
  await page.locator('#ui-font-reset').click();
  assert.deepEqual(await fonts(), initialFonts);
  assert.deepEqual(await prefs(), {...selected, family:defaults.family});
  await page.locator('#code-family').selectOption({label:'Menlo'});
  await page.locator('#preferences-reset').click();
  assert.deepEqual(await prefs(),defaults);
  assert.deepEqual(await fonts(),initialFonts);
  await probe(false);
  assert.deepEqual(errors,[]);
  console.log('PASS', url.href);
  await page.close();
}

(async()=>{
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const url = new URL(process.argv[2]);
    await exercise(browser,url);
    url.searchParams.set('node','swi-wasm');
    await exercise(browser,url);
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
