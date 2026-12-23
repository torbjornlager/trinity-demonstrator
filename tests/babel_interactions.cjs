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
    if (process.env.PREVIEW)
      await p.route(/gallery\/(game|visitor|lift)\.js$/, (r) =>
        r.fulfill({
          path: require('node:path').resolve(
            __dirname,
            '../web/babel/gallery',
            r.request().url().split('/').pop(),
          ),
        }),
      );
    await p.goto(process.argv[2] || 'http://127.0.0.1:18871/babel/gallery/');
    await p.locator('#loading').waitFor({ state: 'hidden', timeout: 8500 });
    await p.keyboard.press('Shift');
    await p.evaluate(() => {
      window.sc = BABYLON.Engine.LastCreatedScene;
      window.cam = sc.activeCamera;
    });
    p.on('pageerror', console.log);
    await p.evaluate(() => {
      cam.position.set(15.24, 1.59, 0);
      cam.rotation.y = Math.PI / 2;
    });
    await p.waitForFunction(() => sc.getMeshByName('Door lever 1')?.rotation.z > 0.35, null, {
      timeout: 6500,
    });
    if (!process.argv[2]) await p.screenshot({ path: 'grasp.png' });
    await p.waitForFunction(
      () => document.querySelector('#hint').textContent.startsWith('Walk through'),
      null,
      { timeout: 5500 },
    );
    await p.reload();
    await p.locator('#room').click();
    await p.getByText('Call elevator').click();
    await p.waitForTimeout(1700);
    await p.evaluate(() => {
      window.sc = BABYLON.Engine.LastCreatedScene;
      window.cam = sc.activeCamera;
      cam.position.set(0, 1.59, 5.25);
      cam.rotation.set(0, 0, 0);
    });
    await p.waitForTimeout(320);
    const xy = await p.evaluate(() => {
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
    await p.mouse.click(...xy);
    await p.waitForFunction(
      () => {
        const tip = sc.getMeshByName('Visitor index fingertip'),
          face = sc.getMeshByName('lift:8');
        if (!sc.getNodeByName('Mirror press').isEnabled() || !tip.isEnabled() || face.position.z < 3.261)
          return false;
        const delta = face.absolutePosition.subtract(tip.absolutePosition);
        return Math.hypot(delta.x, delta.y) < 0.002 && Math.abs(delta.z - 0.0125) < 0.002;
      },
      null,
      { timeout: 4500 },
    );
    if (!process.argv[2]) await p.screenshot({ path: 'press.png' });
    await p.waitForFunction(() => document.title === 'Babel · Dog', null, { timeout: 9500 });
    assert.deepEqual(errors, []);
    console.log('Door and elevator passed');
  } finally {
    await b.close();
  }
})();
