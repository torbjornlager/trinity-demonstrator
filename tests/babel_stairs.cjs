const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    const p = await b.newPage({ viewport: { width: 960, height: 600 } });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text().slice(0, 120));
    });
    if (!process.argv[2])
      await p.route('**/babel/api/**', async (r) =>
        r.fulfill({
          response: await p.request.get(
            r.request().url().replace('http://127.0.0.1:18871', 'https://n4.elfenbenstornet.se'),
          ),
        }),
      );
    await p.addInitScript(() => localStorage.setItem('babel.walkingView', 'Full body'));
    await p.goto(process.argv[2] || 'http://127.0.0.1:18871/babel/gallery/');
    await p.locator('#loading').waitFor({ state: 'hidden', timeout: 8500 });
    await p.keyboard.press('Shift');
    await p.evaluate(() => {
      window.sc = BABYLON.Engine.LastCreatedScene;
      window.cam = sc.activeCamera;
    });
    p.on('pageerror', console.log);
    assert.equal(await p.evaluate(() => sc.getMeshByName('Door 0')), null);
    await p.evaluate(() => cam.position.set(0, 1.59, 4.2));
    await p.waitForTimeout(1700);
    const checkRail = async () => {
      const samples = await p.evaluate(
        () =>
          new Promise((resolve) => {
            const points = [];
            const hand = sc.getNodeByName('Grasp');
            const observer = sc.onAfterRenderObservable.add(() => {
              points.push([hand.isEnabled(), ...hand.absolutePosition.asArray()]);
              if (points.length === 6) {
                sc.onAfterRenderObservable.remove(observer);
                resolve(points);
              }
            });
          }),
      );
      for (const [enabled, x, y, z] of samples) {
        assert.ok(enabled && Math.abs(Math.abs(x) - 0.94) < 0.03);
        // Puppy and Dog have different local origins, but identical rail slopes.
        const top = 0.94 + ((z - 4.84) * 0.16) / 0.36 + (z < 0 ? (14.7 * 0.16) / 0.36 - 1.92 : 0);
        assert.ok(Math.abs(y - top - 0.046) < 0.003, JSON.stringify(samples));
      }
      assert.notEqual(samples[0][3], samples.at(-1)[3]);
    };
    const released = async () =>
      assert.equal(await p.evaluate(() => sc.getNodeByName('Grasp').isEnabled()), false);
    await p.keyboard.down('w');
    await p.waitForFunction(() => cam.position.z > 6);
    await checkRail();
    await p.waitForFunction(() => cam.position.z > 7.5);
    await p.keyboard.up('w');
    if (!process.argv[2]) await p.screenshot({ path: 'stair.png' });
    await p.keyboard.down('w');
    await p.waitForFunction(() => document.title === 'Babel · Dog', null, { timeout: 8500 });
    await p.keyboard.up('w');
    await released();
    console.log('Dog', await p.evaluate(() => cam.position.asArray()));
    await p.evaluate(() => (cam.rotation.y = Math.PI));
    await p.keyboard.down('w');
    await p.waitForFunction(() => cam.position.z < -6.5);
    await checkRail();
    await p.waitForFunction(() => document.title === 'Babel · Puppy', null, { timeout: 12000 });
    await p.keyboard.up('w');
    await released();
    console.log('Puppy', await p.evaluate(() => cam.position.asArray()));
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})();
