const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');
const vendor = path.resolve(process.argv[2]);
(async () => {
  const browser = process.env.ICON_BROWSER === 'webkit'
    ? await require(process.env.WEBKIT_DRIVER || 'playwright').webkit.launch()
    : await chromium.launch({channel: 'chrome'});
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => route.fulfill({status:404}));
    await page.setContent('<div id="term" style="width:640px;height:340px"></div>');
    await page.addStyleTag({path:path.join(vendor,'jquery.terminal.min.css')});
    for (const file of ['jquery.min.js','jquery.terminal.min.js'])
      await page.addScriptTag({path:path.join(vendor,file)});
    await page.evaluate(() => {
      window.t = $('#term').terminal(()=>{}, {greetings:false});
      window.line = '[[@;;;;https://example.invalid/missing.png]missing]';
      t.echo(line);
    });
    const icon = page.locator('.terminal-output svg.terminal-broken-image use').first();
    await icon.waitFor({state:'visible', timeout:5000});
    assert.deepEqual(await icon.evaluate(el => {
      const box = el.getBBox();
      return [box.width,box.height,document.querySelector('#terminal-broken-image').getAttribute('fill-rule')];
    }), [16,14,'evenodd']);
    await page.evaluate(()=>{t.echo('continued')});
    await page.getByText('continued',{exact:true}).first().waitFor({timeout:3000});
    if (process.argv[3]) {
      await page.addScriptTag({path:path.resolve(process.argv[3])});
      await page.evaluate(()=>{t.less(line);});
      await page.getByText('[BROKEN IMAGE]',{exact:true}).first().waitFor({timeout:5000});
    }
    assert.deepEqual(errors,[]);
    console.log(browser.version(), 'passed');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
