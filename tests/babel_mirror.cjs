const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({
      viewport: { width: 1024, height: 768 },
      hasTouch: true,
      isMobile: true,
    });
    const errors = [];
    page.on('pageerror', (e) => {
      errors.push(e.message);
      if (errors.length < 3) console.log(e.stack);
    });
    if (process.env.PREVIEW)
      for (const f of ['game', 'lift'])
        await page.route('**/gallery/' + f + '.js', (r) =>
          r.fulfill({ path: 'web/babel/gallery/' + f + '.js' }),
        );
    await page.goto(
      'https://n4.elfenbenstornet.se/babel/gallery/?room=102084071' +
        (process.env.MULTI ? '&together#' + randomUUID().replaceAll('-', '') : ''),
    );
    await page.locator('#loading').waitFor({ state: 'hidden' });
    await page.evaluate(() => {
      window.sc = BABYLON.Engine.LastCreatedScene;
      window.cam = sc.activeCamera;
    });
    const press = async (name) => {
      const pt = await page.evaluate((name) => {
        const m = sc.getMeshByName(name);
        const p = BABYLON.Vector3.Project(
          m.getBoundingInfo().boundingBox.centerWorld,
          BABYLON.Matrix.Identity(),
          sc.getTransformMatrix(),
          cam.viewport.toGlobal(innerWidth, innerHeight),
        );
        return [p.x, p.y];
      }, name);
      console.log(name, pt);
      await page.touchscreen.tap(...pt);
    };
    await page.waitForTimeout(1000);
    await press('Hound head');
    await page.waitForFunction(() => sc.getMeshByName('Hound body').position.y < -0.54, null, {
      timeout: 10000,
    });
    await page.evaluate(() => {
      cam.position.set(0, 1.59, -1.68);
      cam.rotation.set(0, 0, 0);
    });
    await page.waitForTimeout(500);
    await press('summit');
    await page.waitForFunction(() => sc.getNodeByName('Babel carriage'), null, { timeout: 5000 });
    await page.waitForTimeout(1400);
    await press('lift:board');
    await page.waitForFunction(
      () => cam.position.z > sc.getNodeByName('Babel carriage').position.z + 0.9,
      null,
      { timeout: 13000 },
    );
    await page.waitForTimeout(1700);
    const verify = async () => {
      const result = await page.evaluate(() => {
        const glass = sc.getNodeByName('Babel carriage').position.z + 3.5;
        const parts = ['Hound body', 'Hound head'].flatMap((n) => {
          const m = sc.getMeshByName(n);
          return [m, ...m.getChildMeshes()];
        });
        const copies = sc.meshes.filter((m) => m.name.startsWith('Reflected Hound ') && m.isEnabled());
        return [
          parts.length,
          copies.length,
          ...parts.map((m, i) => {
            const a = m.getBoundingInfo().boundingBox.centerWorld,
              b = copies[i].getBoundingInfo().boundingBox.centerWorld;
            return Math.hypot(a.x - b.x, a.y - b.y, a.z + b.z - 2 * glass);
          }),
        ];
      });
      console.log(result);
      assert(result[0] > 10 && result[0] === result[1] && result.slice(2).every((e) => e < 0.001));
    };
    if (process.env.SHOTS) await page.screenshot({ path: '/tmp/mirr.jpg' });
    await verify();
    await press('lift:6');
    await page.waitForTimeout(1700);
    await verify();
    await page.waitForFunction(() => document.title !== 'Babel · Dog', null, { timeout: 12000 });
    await page.waitForTimeout(1600);
    await verify();
    await press('lift:exit');
    await page.waitForFunction(() => !sc.getNodeByName('Babel carriage'), null, { timeout: 6000 });
    assert.equal(await page.evaluate(() => sc.getNodeByName('Dog reflection')), null);
    assert.deepEqual(errors, []);
    console.log('Reflection, arrival and cleanup passed');
  } finally {
    await browser.close();
  }
})();
