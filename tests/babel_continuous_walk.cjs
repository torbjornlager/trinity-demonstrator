const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    for (const touch of [false, true]) {
      const page = await browser.newPage({
        viewport: { width: 1024, height: 768 },
        hasTouch: touch,
        isMobile: touch,
      });
      if (process.env.PREVIEW)
        await page.route('**/gallery/game.js', (r) => r.fulfill({ path: 'web/babel/gallery/game.js' }));
      page.on('pageerror', (e) => console.error(e.message));
      await page.goto('https://n4.elfenbenstornet.se/babel/gallery/');
      await page.waitForFunction(() => document.querySelector('#loading').hidden);
      await page.evaluate(() => {
        window.cam = BABYLON.Engine.LastCreatedScene.activeCamera;
        cam.rotation.x = 0.85;
        window.originZ = cam.position.z;
      });
      await page.waitForTimeout(300);
      const click = (x, y) => (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
      await click(512, 530);
      await page.waitForFunction(() => cam.position.z - originZ > 1.8, null, { timeout: 6000 });
      await page.mouse.move(512, 380);
      await page.mouse.down();
      await page.mouse.move(220, 380, { steps: 4 });
      await page.mouse.up();
      const x = await page.evaluate(() => cam.position.x);
      await page.waitForFunction((x) => cam.position.x - x > 0.4, x, { timeout: 3000 });
      await click(512, 350);
      const stopped = await page.evaluate(() => cam.position.asArray());
      await page.waitForTimeout(450);
      assert.deepEqual(await page.evaluate(() => cam.position.asArray()), stopped);
      console.log(touch ? 'Touch' : 'Mouse', 'continued past tap, steered and stopped', stopped);
      await page.close();
    }
  } finally {
    await browser.close();
  }
})();
