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
    await a.evaluate(() => cam.position.set(0, 1.59, -1.68));
    await both((p) => p.evaluate(() => (cam.rotation.y = 0)));
    await a.locator('#room').click();
    await a.getByText('Call elevator').click();
    await both((p) => p.waitForFunction(() => sc.getMeshByName('lift:8'), null, { timeout: 8000 }));
    console.log('Both saw elevator');
    await both((p, i) => p.evaluate((x) => cam.position.set(x, 1.59, 5.25), i ? 0.56 : -0.56));
    await a.waitForTimeout(1700);
    async function checkMirrors() {
      await both((p, i) =>
        p.waitForFunction(
          (name) => {
            const original = sc.getNodeByName(name);
            const mirror = sc.getNodeByName(name + ' reflection');
            if (!mirror?.isEnabled() || !original.isEnabled()) return false;
            const plane = sc.getNodeByName('Babel carriage').position.z + 3.5;
            const source = original.getChildMeshes(),
              copies = mirror.getChildMeshes();
            return (
              source.length > 20 &&
              source.length === copies.length &&
              source.every((m, j) => {
                m.computeWorldMatrix(true);
                copies[j].computeWorldMatrix(true);
                const a = m.getBoundingInfo().boundingBox.centerWorld,
                  b = copies[j].getBoundingInfo().boundingBox.centerWorld;
                return (
                  Math.hypot(a.x - b.x, a.y - b.y, a.z + b.z - 2 * plane) < 0.001 &&
                  m.isVisible === copies[j].isVisible
                );
              })
            );
          },
          i ? 'Guest Jade' : 'Guest Ember',
          { timeout: 5000 },
        ),
      );
    }
    if (process.env.SHOTS) await a.screenshot({ path: '/tmp/guest.jpg' });
    await checkMirrors();
    const xy = await b.evaluate(() => {
      const m = sc.getMeshByName('lift:8'),
        e = sc.getEngine(),
        p = BABYLON.Vector3.Project(
          m.absolutePosition,
          BABYLON.Matrix.Identity(),
          sc.getTransformMatrix(),
          cam.viewport.toGlobal(e.getRenderWidth(), e.getRenderHeight()),
        );
      return [(p.x * innerWidth) / e.getRenderWidth(), (p.y * innerHeight) / e.getRenderHeight()];
    });
    await a.evaluate(() => (cam.rotation.y = Math.PI / 2));
    console.log('press', xy);
    await b.mouse.click(...xy);
    await both((p) =>
      p.waitForFunction(() => document.querySelector('#quest').textContent === 'Doors closing', null, {
        timeout: 10000,
      }),
    );
    console.log('both closing');
    await a.waitForTimeout(330);
    assert.ok(await a.evaluate(() => sc.getNodeByName('Guest Ember').isEnabled()));
    await checkMirrors();
    await both((p) => p.waitForFunction(() => document.title === 'Babel · Dog', null, { timeout: 8000 }));
    await checkMirrors();
    console.log('Both riders reflected during boarding, ride and arrival');
    await b.close();
    await a.waitForFunction(() => !sc.getNodeByName('Guest Ember reflection')?.isEnabled(), null, {
      timeout: 5000,
    });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();
