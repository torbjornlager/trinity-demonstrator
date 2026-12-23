const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 1100, height: 850 }, hasTouch: true });
    const errors = [];
    page.on('pageerror', (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    if (process.env.PREVIEW)
      await page.route(/gallery\/(game|atlas|floorPlan|hall)\.js$/, (r) =>
        r.fulfill({ path: 'web/babel/gallery/' + r.request().url().split('/').pop() }),
      );
    await page.addInitScript({
      content:
        require('node:fs').readFileSync(
          require('node:path').resolve(require.resolve('iwer'), '../../build/iwer.min.js'),
          'utf8',
        ) + ';window.device=new IWER.XRDevice(IWER.metaQuest3);device.installRuntime({forceInstall:true});',
    });
    await page.goto('https://n4.elfenbenstornet.se/babel/gallery/');
    await page.locator('#loading').waitFor({ state: 'hidden', timeout: 12000 });
    const plaque = await page.evaluate(() => {
      const sc = BABYLON.Engine.LastCreatedScene;
      const pos = BABYLON.Vector3.Project(
        sc.getMeshByName('settings').getAbsolutePosition(),
        BABYLON.Matrix.Identity(),
        sc.getTransformMatrix(),
        sc.activeCamera.viewport.toGlobal(innerWidth, innerHeight),
      );
      return [pos.x, pos.y];
    });
    await page.mouse.click(...plaque);
    await page.locator('dialog[open][aria-label="Babel settings"]').waitFor({ timeout: 3000 });
    await page.keyboard.press('Escape');
    await page.locator('#map').click();
    const map = page.locator('dialog[open] canvas');
    const box = await map.boundingBox();
    const tap = (x, y) =>
      page.touchscreen.tap(box.x + (x * box.width) / 1440, box.y + (y * box.height) / 1080);
    const dot = () =>
      map.evaluate((c) => Array.from(c.getContext('2d').getImageData(720, 550, 1, 1).data).slice(0, 3));
    await page.waitForTimeout(1000);
    if (process.env.SHOTS) await map.screenshot({ path: '/tmp/plan.png' });
    assert.deepEqual(await dot(), [255, 56, 56]);
    await tap(1150, 995);
    await tap(1150, 995);
    await page.waitForTimeout(1500);
    if (process.env.SHOTS) await map.screenshot({ path: '/tmp/plan2.png' });
    await tap(910, 560);
    assert.notDeepEqual(await dot(), [255, 56, 56]);
    await tap(950, 990);
    assert.deepEqual(await dot(), [255, 56, 56]);
    await tap(1300, 995);
    await tap(950, 92);
    assert.notDeepEqual(await dot(), [255, 56, 56]);
    await tap(950, 92);
    assert.deepEqual(await dot(), [255, 56, 56]);
    await tap(1300, 92);
    await page.locator('#settings').tap();
    await tap(990, 255);
    assert.equal(await page.evaluate(() => localStorage.getItem('babel.walkingView')), 'Upper body');
    await tap(990, 520);
    await tap(1100, 92);
    await tap(1300, 92);
    await page.locator('#vr').click();
    await page.waitForFunction(
      () => BABYLON.Engine.LastCreatedScene.activeCamera.getClassName() === 'WebXRCamera',
    );
    await page.waitForTimeout(600);
    const press = async () => {
      await page.evaluate(() => device.controllers.right.updateButtonValue('b-button', 1));
      await page.waitForTimeout(300);
      await page.evaluate(() => device.controllers.right.updateButtonValue('b-button', 0));
      await page.waitForTimeout(300);
    };
    await press();
    await page.waitForFunction(
      () => BABYLON.Engine.LastCreatedScene.getMeshByName('Atlas').isEnabled(),
      null,
      { timeout: 3500 },
    );
    const xrDot = () =>
      page.evaluate(() =>
        Array.from(
          BABYLON.Engine.LastCreatedScene.getMeshByName('Atlas')
            .material.emissiveTexture.getContext()
            .getImageData(720, 550, 1, 1).data,
        ).slice(0, 3),
      );
    assert.deepEqual(await xrDot(), [255, 56, 56]);
    await page.evaluate(() => (device.position.x += 1.2));
    await page.waitForTimeout(500);
    assert.notDeepEqual(await xrDot(), [255, 56, 56]);
    await press();
    assert.equal(
      await page.evaluate(() => BABYLON.Engine.LastCreatedScene.getMeshByName('Atlas').isEnabled()),
      false,
    );
    assert.deepEqual(errors, []);
    console.log('Floor plan marker, zoom, recenter, history and separate settings passed');
  } finally {
    await browser.close();
  }
})();
