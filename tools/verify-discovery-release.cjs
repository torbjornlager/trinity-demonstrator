// Read-only N0 release check. Supply a candidate HTML path for a browser-only rehearsal.
// Without it, the public response must already match the workspace page.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const hub = 'https://n0.elfenbenstornet.se/discovery-hub';
const candidate = process.argv[2];
const expected = fs.readFileSync(path.join(__dirname, '../web/discovery-hub.html'));
const hash = data => crypto.createHash('sha256').update(data).digest('hex');
if (candidate) assert.equal(hash(fs.readFileSync(candidate)), hash(expected));
(async () => {
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const page = await browser.newPage({viewport:{width:1024,height:768}});
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    let fault = '';
    await page.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url());
      if (request.method() !== 'GET') return route.abort();
      if (fault && url.pathname === '/call' && url.searchParams.get('goal')?.includes(fault)) return route.abort();
      if (candidate && url.origin + url.pathname === hub) {
        const response = await route.fetch();
        assert.equal(response.status(), 200);
        return route.fulfill({response, path:candidate, contentType:'text/html; charset=utf-8'});
      }
      return route.continue();
    });
    const live = await page.request.get(hub);
    assert.equal(live.status(), 200);
    const actual = hash(await live.body());
    console.log('Public',actual,'Expected',hash(expected),candidate ? '(rehearsal)' : '(live)');
    if (!candidate) assert.equal(actual,hash(expected),'N0 still serves a different page');
    const ready = f => f.waitForFunction(()=>typeof MODE !== 'undefined' && MODE==='live' && !polling);
    await page.goto(hub,{waitUntil:'domcontentloaded'});
    await ready(page);
    const ids = await page.evaluate(()=>RAW.map(r=>r.id).sort());
    assert.ok(ids.includes('n3'));
    assert.ok(await page.evaluate(()=>!!globe));
    console.log('Standalone',ids);
    fault = 'node_provides(Id,Predicate)';
    await page.evaluate(()=>tick());
    await page.fill('#cap','human/1');
    await page.click('#run');
    await page.waitForFunction(()=>confirmed?.size > 0);
    const result = await page.evaluate(()=>[Array.from(confirmed).sort(),Array.from(document.querySelectorAll('.card'),c=>c.id.slice(5)).sort()]);
    assert.deepEqual(result[0],result[1]);
    console.log('Incomplete catalogue, confirmed cards',result[1]);
    fault = 'node_directory_row';
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>MODE==='snapshot' && !polling);
    fault = '';
    await page.press('#retry-details','Enter');
    await ready(page);
    assert.equal(await page.locator('#demo').count(),0);
    assert.deepEqual(await page.evaluate(()=>RAW.map(r=>r.id).sort()),ids);
    console.log('Snapshot recovered with the live register');
    // Use the local Studio shell with the public iframe URL used outside loopback.
    await page.goto('http://localhost:3061/studio?node=swi-wasm',{waitUntil:'domcontentloaded'});
    await page.click('#welcome-edit');
    await page.click('#mode-hub');
    await page.locator('#discovery-hub').evaluate((el,url)=>{el.src=url},hub+'?embed=studio');
    const frame = await page.locator('#discovery-hub').elementHandle().then(el=>el.contentFrame());
    await frame.waitForURL(hub+'?embed=studio');
    await ready(frame);
    assert.ok(await frame.locator('body.studio-embed').count());
    await frame.fill('#cap','human/1');
    await frame.press('#card-n3 [data-locate]','Enter');
    await page.waitForFunction(()=>document.querySelector('a.wps-header-link').hash.includes('node=n3'));
    console.log('Cross-origin Studio frame and selection passed');
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
