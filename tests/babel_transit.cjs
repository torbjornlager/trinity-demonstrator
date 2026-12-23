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
    await p.addInitScript(() => {
      localStorage.setItem('babel.walkingView', 'Full body');
      window.loops = [];
      const proto = AudioBufferSourceNode.prototype,
        orig = proto.start;
      proto.start = function (...args) {
        if (this.loop) loops.push(this.buffer.duration);
        return orig.apply(this, args);
      };
    });
    if (!process.argv[2])
      await p.route('**/babel/api/**', async (r) =>
        r.fulfill({
          response: await p.request.get(
            r.request().url().replace('http://127.0.0.1:18871', 'https://n4.elfenbenstornet.se'),
          ),
        }),
      );
    await p.goto(process.argv[2] || 'http://127.0.0.1:18871/babel/gallery/');
    await p.locator('#loading').waitFor({ state: 'hidden', timeout: 8500 });
    await p.keyboard.press('Shift');
    await p.evaluate(() => {
      window.sc = BABYLON.Engine.LastCreatedScene;
      window.cam = sc.activeCamera;
      cam.position.set(4.35, 1.59, 0);
      cam.rotation.set(0, Math.PI / 2, 0);
    });
    await p.waitForTimeout(500);
    assert.ok(await p.evaluate(() => sc.getMeshByName('ashlar')));
    await p.evaluate(() => {
      cam.position.set(-3.9, 1.59, 0);
      cam.rotation.set(0.16, -Math.PI / 2, 0);
    });
    await p.waitForTimeout(500);
    async function checkRail(lane) {
      await p.waitForFunction(
        () => Math.abs(cam.position.y - 1.59) > 0.9 && Math.abs(cam.position.y - 1.59) < 2.9,
        null,
        { timeout: 15000 },
      );
      const points = await p.evaluate(
        () =>
          new Promise((resolve) => {
            const hand = sc.getNodeByName('Grasp'),
              samples = [];
            const watcher = sc.onAfterRenderObservable.add(() => {
              samples.push([
                hand.isEnabled(),
                ...hand.absolutePosition.asArray(),
                cam.position.x,
                cam.position.y,
              ]);
              if (samples.length === 6) {
                sc.onAfterRenderObservable.remove(watcher);
                resolve(samples);
              }
            });
          }),
      );
      for (const [enabled, x, y, z, eyeX, eyeY] of points) {
        assert.ok(enabled && Math.abs(z - lane * 1.08) < 0.03);
        assert.ok(Math.abs(y - (eyeY - 1.59 + 0.986 + (0.065 * 0.16) / 0.36)) < 0.003);
        assert.ok(Math.abs(x - eyeX + 0.065) < 0.003);
      }
      assert.ok(lane * (points[0][1] - points.at(-1)[1]) > 0);
    }
    await p.evaluate(() => cam.position.set(-4.92, 1.59, 0.52));
    await checkRail(1);
    await p.waitForFunction(() => cam.position.x <= -13.48, null, { timeout: 26000 });
    assert.ok(
      await p.evaluate(
        () =>
          Math.abs(cam.position.y - 5.43) < 0.01 &&
          !sc.meshes.some(
            (m) => m.isVisible && m.name === 'Door 3' && Math.abs(m.position.x + 16.48) < 0.1,
          ) &&
          Math.abs(cam.position.x + 13.48) < 0.04 &&
          loops.includes(4),
      ),
    );
    assert.equal(await p.evaluate(() => sc.getNodeByName('Grasp').isEnabled()), false);
    console.log('Up two floors, three metres clear');
    await p.keyboard.down('w');
    await p.waitForFunction(() => document.title === 'Babel · Domestic animal', null, { timeout: 12500 });
    await p.keyboard.up('w');
    await p.evaluate(() => {
      cam.rotation.y = Math.PI / 2;
      cam.position.z = -0.52;
    });
    await p.keyboard.down('w');
    await p.waitForFunction(() => cam.position.y < 1.46, null, { timeout: 8500 });
    await p.keyboard.up('w');
    await checkRail(-1);
    await p.waitForFunction(() => cam.position.y <= -2.249, null, { timeout: 26000 });
    await p.keyboard.down('w');
    await p.waitForFunction(() => document.title === 'Babel · Puppy', null, { timeout: 12500 });
    await p.keyboard.up('w');
    console.log('Escalator passed both directions');
    await p.goto(process.argv[2] || 'http://127.0.0.1:18871/babel/gallery/');
    await p.locator('#loading').waitFor({ state: 'hidden' });
    await p.evaluate(() => {
      window.cam = BABYLON.Engine.LastCreatedScene.activeCamera;
      cam.position.set(15.25, 1.59, 0);
      cam.rotation.set(0, Math.PI / 2, 0);
    });

    await p.waitForTimeout(3300);
    await p.keyboard.down('w');
    await p.waitForTimeout(1500);
    await p.keyboard.up('w');
    assert.ok(p.url().includes('110493835'));
    console.log('Vault passed');
    await p.goto(process.argv[2] || 'http://127.0.0.1:18871/babel/gallery/');
    await p.locator('#room').click();
    await p.getByText('Call elevator').click();
    await p.waitForTimeout(2100);
    await p.evaluate(() => (BABYLON.Engine.LastCreatedScene.activeCamera.position.z = 5.3));
    await p.waitForTimeout(900);
    assert.ok(await p.evaluate(() => loops.includes(24)));
    assert.deepEqual(errors, []);
    console.log('Cabin music passed');
  } finally {
    await b.close();
  }
})();
