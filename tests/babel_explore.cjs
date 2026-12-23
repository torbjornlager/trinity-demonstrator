const { chromium, webkit } = require('playwright-core');
const assert = require('node:assert/strict');
const url = process.argv[2] || 'http://127.0.0.1:18871/babel/gallery/';
(async () => {
  for (const touch of [false, true]) {
    const b = await (touch ? webkit : chromium).launch(touch ? {} : { channel: 'chrome' });
    try {
      const p = await b.newPage({ viewport: { width: 1100, height: 750 }, hasTouch: touch, isMobile: touch });
      const errors = [];
      p.on('pageerror', (e) => {
        errors.push(e.message);
        console.log(e.message);
      });
      if (url.startsWith('http:'))
        await p.route('**/babel/api/**', async (r) =>
          r.fulfill({
            response: await p.request.get(
              r.request().url().replace('http://127.0.0.1:18871', 'https://n4.elfenbenstornet.se'),
            ),
          }),
        );
      const expect = async (name) => {
        await p.waitForFunction((n) => document.title === 'Babel · ' + n, name, { timeout: 8500 });
        console.log(name);
      };
      const tap = async (x, y) => (touch ? p.touchscreen.tap(x, y) : p.mouse.click(x, y));
      await p.goto(url);
      await expect('Puppy');
      await p.locator('#loading').waitFor({ state: 'hidden' });
      await tap(550, 210);
      await expect('Dog');

      await p.evaluate(() => (BABYLON.Engine.LastCreatedScene.activeCamera.position.z = -1.85));
      await p.waitForTimeout(150);
      const press = touch ? 'tap' : 'click';
      await p.locator('#settings')[press]();
      const map = p.locator('dialog[aria-label^="Babel settings"] canvas');
      await map.waitFor();
      const r = await map.boundingBox();
      await tap(r.x + r.width * 0.69, r.y + r.height * 0.48);
      const preview = p.waitForResponse(
        (res) => res.url().endsWith('/voice/102084071?voice=scotland') && res.ok(),
        { timeout: 5000 },
      );
      await tap(r.x + r.width * 0.5, r.y + r.height * 0.78);
      await preview;
      assert.equal(await p.evaluate(() => localStorage.getItem('babel.voice')), 'scotland');
      await tap(r.x + r.width * 0.9, r.y + r.height * 0.09);
      await map.waitFor({ state: 'hidden', timeout: 3000 });
      await tap(838, 330);
      await p.waitForFunction(() => document.querySelector('#chapter').textContent.includes('2 of'), null, {
        timeout: 4000,
      });
      await p.locator('#room')[press]();
      await p.locator('input').fill('corgi');
      await p.locator('#options div button').first()[press]();
      await expect('Corgi');
      await p.locator('#room')[press]();
      await p.getByText('Back to Dog', { exact: true })[press]();
      await expect('Dog');
      await p.goto(url + '?room=103309808');
      await expect('Fabric');
      await p.locator('#loading').waitFor({ state: 'hidden' });
      console.log(await p.locator('#chapter').textContent());
      if (!touch) {
        await p.goto(url);
        await expect('Puppy');
        await p.locator('#loading').waitFor({ state: 'hidden' });
        for (const [key, room] of [
          ['a', 'Domestic animal'],
          ['d', 'Puppy'],
          ['w', 'Dog'],
          ['s', 'Puppy'],
        ]) {
          await p.evaluate((k) => {
            const sc = BABYLON.Engine.LastCreatedScene,
              e = sc.getEngine(),
              r = sc.render,
              d = e.getDeltaTime;
            try {
              sc.render = () => {};
              e.getDeltaTime = () => 50;
              sc.activeCamera.rotation.y = 0;
              sc.activeCamera.position.set(0, 1.59, 0);
              window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Key' + k.toUpperCase() }));
              for (let i = 0; i < 185; i++) e.activeRenderLoops[0]();
            } finally {
              window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Key' + k.toUpperCase() }));
              sc.render = r;
              e.getDeltaTime = d;
            }
          }, key);
          // A still-open return connection can cross the threshold during
          // the accelerated walk without another door-opening animation.

          await p.keyboard.down(key);
          await expect(room);
          await p.keyboard.up(key);
        }
      }
      assert.deepEqual(errors, []);
    } finally {
      await b.close();
    }
  }
})();
