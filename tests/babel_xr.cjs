const { chromium } = require('playwright-core');
(async () => {
  let b = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    let page = await b.newPage({ viewport: { width: 1200, height: 780 } });
    page.on('pageerror', console.log);
    page.on('console', (m) => console.log(m.text().slice(0, 200)));
    await page.addInitScript({
      content:
        require('fs').readFileSync(
          require('node:path').resolve(require.resolve('iwer'), '../../build/iwer.min.js'),
          'utf8',
        ) + ';window.device=new IWER.XRDevice(IWER.metaQuest3);device.installRuntime({forceInstall:true});',
    });
    await page.goto(process.argv[2] || 'http://127.0.0.1:18871/babel/');
    await page.locator('#vr').click({ timeout: 8000 });
    await page.waitForTimeout(1400);
    const assert = require('node:assert/strict');
    assert.equal(
      await page.evaluate(() => BABYLON.Engine.LastCreatedScene.activeCamera.getClassName()),
      'WebXRCamera',
    );

    let step = 0;
    for (const [x, y, target] of [
      [0, 1.55, 'Dog'],
      [0, 1.55, 'Lift'],
      [0, 2.1, 'Andiron'],
      [0, 2.31, 'Andiron'],
      [2.95, 1.6, 'Lift'],
      [0, 2.1, 'Dog'],
      [-2.78, 1.55, 'Puppy'],
    ]) {
      const side = step % 2 ? 'left' : 'right';
      const button = step === 0 ? 'a-button' : step === 1 ? 'x-button' : 'trigger';
      step++;
      await page.evaluate(
        ([x, y, side]) => {
          const c = device.controllers[side];
          c.position.set(0, 1.55, -0.2);
          const a = -Math.atan2(x, 4.52) / 2,
            b = Math.atan2(y - 1.55, 3.98) / 2;
          c.quaternion.set(
            Math.cos(a) * Math.sin(b),
            Math.sin(a) * Math.cos(b),
            -Math.sin(a) * Math.sin(b),
            Math.cos(a) * Math.cos(b),
          );
        },
        [x, y, side],
      );
      await page.waitForTimeout(330);
      await page.evaluate(
        ([side, button]) => device.controllers[side].updateButtonValue(button, 1),
        [side, button],
      );
      await page.waitForTimeout(300);
      await page.evaluate(
        ([side, button]) => device.controllers[side].updateButtonValue(button, 0),
        [side, button],
      );
      await page.waitForTimeout(700);
      console.log(await page.title());
      assert.equal(await page.title(), 'Babel · ' + target);
    }
    assert.equal(await page.locator('#chapter').textContent(), 'Riddle solved');
    await page.evaluate(() => BABYLON.Engine.LastCreatedScene.activeCamera._xrSessionManager.session.end());
    await page.waitForFunction(
      () => BABYLON.Engine.LastCreatedScene.activeCamera.getClassName() === 'FreeCamera',
    );
    await page.locator('#vr').click({ timeout: 5000 });
    await page.waitForFunction(
      () => BABYLON.Engine.LastCreatedScene.activeCamera.getClassName() === 'WebXRCamera',
    );
    console.log('VR re-entry OK');
  } finally {
    await b.close();
  }
})();
