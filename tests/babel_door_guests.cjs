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
        await p.route(/gallery\/(game|visitor|together|lift)\.js$/, (r) =>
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
    const a = await open('https://n4.elfenbenstornet.se/babel/gallery/?together');
    await a.getByText('Jade · Waiting for friends').waitFor({ timeout: 8000 });
    const b = await open(a.url());
    await a.waitForFunction(() => sc.getNodeByName('Guest Ember')?.isEnabled(), null, { timeout: 8000 });
    await b.waitForFunction(() => sc.getNodeByName('Guest Jade')?.isEnabled());
    const both = (fn) => Promise.all([a, b].map(fn));
    await both((p) =>
      p.evaluate(() => {
        window.cam = sc.activeCamera;
        cam.rotation.y = Math.PI / 2;
      }),
    );
    await a.evaluate(() => cam.position.set(15.3, 1.59, 0));
    await both((p) =>
      p.waitForFunction(() => sc.getMeshByName('Door 1').rotation.y < 0.05, null, { timeout: 10000 }),
    );
    console.log('Both saw door open');
    assert.ok(await b.evaluate(() => Math.abs(cam.position.x) < 0.01));
    await a.waitForFunction(() => document.querySelector('#hint').textContent.startsWith('Walk through'));
    await b.evaluate(() => cam.position.set(14, 1.59, 0));
    await a.evaluate(() => {
      cam.position.set(17, 1.59, 0);
      cam.rotation.y = -Math.PI / 2;
    });
    await a.waitForFunction(() => cam.position.x < 0, null, { timeout: 5000 });
    await a.evaluate(() => cam.position.set(-1, 1.59, 0));
    await b.waitForFunction(
      () => sc.getNodeByName('Guest Jade').isEnabled() && sc.getNodeByName('Guest Jade').position.x > 18,
      null,
      { timeout: 5000 },
    );
    await a.waitForFunction(
      () => sc.getNodeByName('Guest Ember').isEnabled() && sc.getNodeByName('Guest Ember').position.x < -5,
      null,
      { timeout: 5000 },
    );
    await a.waitForTimeout(650);
    if (process.env.SHOTS) {
      await a.screenshot({ path: '/tmp/door-a.jpg' });
      await b.screenshot({ path: '/tmp/door-b.jpg' });
    }
    await a.getByText('Wave', { exact: true }).click();
    await b.waitForFunction(
      () =>
        sc
          .getNodeByName('Guest Jade')
          .getChildTransformNodes()
          .some((n) => n.rotation.z > 1),
      null,
      { timeout: 4000 },
    );
    console.log('Both sides visible, wave through doorway passed');
    await a.waitForFunction(() => !sc.getNodeByName('Guest Ember').isEnabled(), null, { timeout: 18000 });
    console.log('Closed doorway hides adjoining visitor');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();
