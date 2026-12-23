const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const path = require('node:path');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const errors = [];
  try {
    async function open(url) {
      const p = await browser.newPage({ viewport: { width: 960, height: 600 } });
      p.on('pageerror', (e) => {
        errors.push(e.message);
        console.log(e.message);
      });
      if (process.env.PREVIEW)
        await p.route(/gallery\/(game|visitor|together)\.js$/, (r) =>
          r.fulfill({
            path: path.resolve(__dirname, '../web/babel/gallery', r.request().url().split('/').pop()),
          }),
        );
      await p.goto(url);
      await p.locator('#loading').waitFor({ state: 'hidden', timeout: 12000 });
      await p.evaluate(() => {
        window.sc = BABYLON.Engine.LastCreatedScene;
      });
      return p;
    }
    const a = await open('https://n4.elfenbenstornet.se/babel/gallery/');
    await a.getByText('Jade · Waiting for friends').waitFor({ timeout: 8000 });
    const b = await open(a.url());
    await a.waitForFunction(() => sc.getNodeByName('Guest Ember')?.isEnabled(), null, { timeout: 8000 });
    await b.waitForFunction(() => sc.getNodeByName('Guest Jade')?.isEnabled());
    const ids = await Promise.all([a, b].map((page) => page.locator('#party').getAttribute('data-pc')));
    assert(ids.every(Boolean));
    assert.notEqual(...ids);
    console.log('met', await b.locator('#party').textContent());
    await b.getByText('Wave', { exact: true }).click();
    await a.waitForFunction(
      () =>
        sc
          .getNodeByName('Guest Ember')
          .getChildTransformNodes()
          .some((n) => n.rotation.z > 1),
      null,
      { timeout: 4500 },
    );

    await b.keyboard.down('w');
    await a.waitForFunction(() => sc.getNodeByName('Guest Ember').position.z < 1.1, null, { timeout: 5500 });
    await b.keyboard.up('w');
    console.log('wave and walk');
    await b.evaluate(() => {
      const c = sc.activeCamera;
      c.position.set(0, 1.59, 4.4);
      c.rotation.y = 0;
    });
    await b.keyboard.down('w');
    await b.waitForFunction(() => document.title === 'Babel · Dog', null, { timeout: 16000 });
    await b.keyboard.up('w');
    assert.equal(new URL(a.url()).hash, new URL(b.url()).hash);
    await a.waitForFunction(() => !sc.getNodeByName('Guest Ember').isEnabled());
    await a.evaluate(() => sc.activeCamera.position.set(0, 1.59, 8));
    await a.waitForFunction(
      () =>
        sc.getNodeByName('Guest Ember').isEnabled() &&
        sc.getNodeByName('Guest Ember').position.z > 10 &&
        sc.getNodeByName('Guest Ember').position.y > 3,
      null,
      { timeout: 7000 },
    );
    await b.waitForFunction(
      () => sc.getNodeByName('Guest Jade').isEnabled() && sc.getNodeByName('Guest Jade').position.z < -6,
      null,
      { timeout: 5000 },
    );
    console.log('Both players visible across the staircase');
    await a.getByText(/1 away/).waitFor();
    await b.close();
    await a.getByText(/Waiting for friends/).waitFor({ timeout: 6000 });
    assert.deepEqual(errors, []);
    console.log('room change and disconnect passed');
  } finally {
    await browser.close();
  }
})();
