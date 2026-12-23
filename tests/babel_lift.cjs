const { chromium, webkit } = require('playwright-core');
const assert = require('node:assert/strict');
const url = process.argv[2] || 'https://n4.elfenbenstornet.se/babel/gallery/';
(async () => {
  for (const touch of [false, true]) {
    const browser = await (touch ? webkit : chromium).launch(touch ? {} : { channel: 'chrome' });
    try {
      const page = await browser.newPage({
        viewport: { width: 1100, height: 750 },
        hasTouch: touch,
        isMobile: touch,
      });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      if (url.startsWith('http:'))
        await page.route('**/babel/api/**', async (r) =>
          r.fulfill({
            response: await page.request.get(
              r.request().url().replace('http://127.0.0.1:18871', 'https://n4.elfenbenstornet.se'),
            ),
          }),
        );
      await page.goto(url);
      await page.locator('#loading').waitFor({ state: 'hidden' });
      await page.evaluate(() => {
        window.sc = BABYLON.Engine.LastCreatedScene;
        window.cam = sc.activeCamera;
        window.changes = [];
        new MutationObserver(() =>
          changes.push([performance.now(), document.querySelector('#quest').textContent]),
        ).observe(document.querySelector('#quest'), { childList: true });
      });
      async function press(name) {
        const pt = await page.evaluate((name) => {
          const m = sc.getMeshByName(name),
            e = sc.getEngine(),
            p = BABYLON.Vector3.Project(
              m.absolutePosition,
              BABYLON.Matrix.Identity(),
              sc.getTransformMatrix(),
              cam.viewport.toGlobal(e.getRenderWidth(), e.getRenderHeight()),
            );
          return [(p.x * innerWidth) / e.getRenderWidth(), (p.y * innerHeight) / e.getRenderHeight()];
        }, name);
        if (touch) await page.touchscreen.tap(...pt);
        else await page.mouse.click(...pt);
      }
      await press('summit');
      await page.waitForFunction(() => sc.getNodeByName('Babel carriage'));
      await page.waitForTimeout(1250);
      await press('lift:board');
      await page.waitForFunction(() => cam.position.z > 5.12, null, { timeout: 16000 });
      await page.waitForTimeout(400);
      await page.evaluate(() => {
        cam.position.x = -0.14;
        cam.rotation.y = 0.035;
        changes.length = 0;
      });
      await page.waitForTimeout(250);
      const pose = await page.evaluate(() => {
        const face = sc.getNodeByName('Visitor reflection');
        return [face.position.x, face.rotation.y];
      });
      assert.ok(Math.abs(pose[0] + 0.14) < 0.001 && Math.abs(pose[1] + 0.035) < 0.001);
      await press('lift:0');
      await page.waitForFunction(() => document.title === 'Babel · Entity', null, { timeout: 16500 });
      const levels = await page.evaluate(() =>
        changes.filter(([, msg]) => msg.startsWith('Depth') || msg.startsWith('Arrived')),
      );
      const elapsed = levels.at(-1)[0] - levels[0][0];
      console.log(touch ? 'WebKit' : 'Chrome', levels, elapsed);
      assert.equal(levels.length, 10);
      assert.ok(Math.abs(elapsed - 9000) < 300);
      await page.waitForTimeout(1700);
      await press('lift:9');
      await page.waitForFunction(() => document.title === 'Babel · Puppy', null, { timeout: 15000 });
      await page.waitForTimeout(1700);
      await press('lift:exit');
      await page.waitForFunction(() => !sc.getNodeByName('Babel carriage'), null, { timeout: 3500 });
      assert.deepEqual(errors, []);
      console.log('Return and exit passed');
    } finally {
      await browser.close();
    }
  }
})();
