'use strict';
// Run with Playwright and its WebKit browser, or pass "chrome" for Chrome.
// Keep the real globe and its pointer handlers. All requests stay in the fixture.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');

(async () => {
  const browser = process.argv[2] === 'chrome'
    ? await chromium.launch({channel:'chrome', args:['--enable-unsafe-swiftshader']})
    : await webkit.launch();
  try {
    const page = await browser.newPage({...devices['iPad Pro 11'], viewport:{width:1194,height:834}, reducedMotion:'reduce'});
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const sites = [
      {id:'amsterdam', kind:'dev', name:'SWI-Prolog', place:'Amsterdam', lat:52.37, lng:4.90, note:'Prolog', url:'https://swi.example/'},
      {id:'london', kind:'lp', name:'LPS', place:'London', lat:51.50, lng:-0.18, note:'LP', url:'https://lps.example/'},
      // The topmost circle overlaps Amsterdam at the overview zoom.
      {id:'nearby', kind:'dev', name:'Nearby', place:'Nearby', lat:52.10, lng:5.12, note:'Overlap', url:'https://nearby.example/'}
    ];
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/discovery/sites') return route.fulfill({json:{revision:1, sites}});
      if (url.pathname === '/call') return route.fulfill({json:{type:'failure'}});
      const files = ['/vendor/globe.gl.min.js', '/vendor/studio/js/local-web-network.js'];
      if (url.pathname === '/discovery-hub' || files.includes(url.pathname)) {
        const name = url.pathname === '/discovery-hub' ? 'discovery-hub.html' : url.pathname;
        return route.fulfill({path:path.join(__dirname, '../web', name)});
      }
      return route.abort();
    });
    await page.goto('https://n0.elfenbenstornet.se/discovery-hub');
    await page.waitForFunction(() => window.globe && siteRevision === 1);
    // globe.gl queues its own click on the next frame. Check the settled card.
    async function settle() {
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    }
    async function tap(site, offset) {
      const dot = page.locator('[data-marker="' + site.id + '"] i');
      await dot.waitFor({state:'visible'});
      const {x,y,width,height} = await dot.boundingBox();
      await page.touchscreen.tap(x + width/2 + offset, y + height/2);
      await settle();
    }
    async function expectSite(site) {
      assert.equal(await page.isVisible('#info'), true);
      assert.equal(await page.textContent('#info h4'), site.name);
      assert.equal(await page.getAttribute('#info a', 'href'), site.url);
    }
    await tap(sites[0], 0);
    await expectSite(sites[0]);
    await tap(sites[1], 0);
    await expectSite(sites[1]);
    await tap(sites[1], -60);
    assert.equal(await page.isVisible('#info'), false);
    await tap(sites[1], -12);
    await expectSite(sites[1]);
    await page.tap('#info .x');
    assert.equal(await page.isVisible('#info'), false);
    assert.deepEqual(errors, []);
    console.log('Discovery touch passed for both site types, near taps and dismissal');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
