const assert = require('node:assert/strict');
const path = require('node:path');
const iwer = path.resolve(path.dirname(require.resolve('iwer')), '../build/iwer.min.js');
const { chromium } = require('playwright-core');
(async () => {
  let b = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    let page = await b.newPage({ viewport: { width: 1200, height: 780 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => console.log(m.text().slice(0, 200)));
    await page.addInitScript({
      content:
        require('fs').readFileSync(iwer, 'utf8') +
        ';window.device=new IWER.XRDevice(IWER.metaQuest3);device.primaryInputMode="hand";device.installRuntime({forceInstall:true});',
    });
    if (!process.argv[2])
      await page.route('**/babel/api/**', async (r) =>
        r.fulfill({
          response: await page.request.get(
            r.request().url().replace('http://127.0.0.1:18871', 'https://n4.elfenbenstornet.se'),
          ),
        }),
      );
    if (process.env.PREVIEW)
      await page.route(/gallery\/(game|visitor|lift)\.js$/, (r) =>
        r.fulfill({
          path: path.resolve(__dirname, '../web/babel/gallery', r.request().url().split('/').pop()),
        }),
      );
    await page.addInitScript(() => localStorage.setItem('babel.walkingView', 'Full body'));
    await page.goto(process.argv[2] || 'http://127.0.0.1:18871/babel/gallery/');
    await page.locator('#vr').click({ timeout: 10000 });
    await page.waitForTimeout(1000);
    await page.evaluate(() => {
      window.sc = BABYLON.Engine.LastCreatedScene;
      window.cam = sc.activeCamera;
      window.hand = device.hands.right;
      window.sizes = new Set();
      sc.onAfterRenderObservable.add(() => sizes.add(sc.getNodeByName('Walking visitor').scaling.x));
      cam.position.set(2.35, 1.6, 3.55);
    });
    await page.waitForTimeout(500);
    const visitor = () =>
      page.evaluate(() => {
        const pc = sc.getNodeByName('Walking visitor');
        return { visible: pc.isEnabled(), z: pc.position.z, scale: pc.scaling.asArray() };
      });
    const close = await visitor();
    assert(close.visible && close.z > 3.55 && close.z < 4, JSON.stringify(close));
    assert.deepEqual(close.scale, [1, 1, 1]);
    await page.evaluate(() => (cam.position.z = 1));
    await page.waitForTimeout(350);
    const back = await visitor();
    assert(back.visible && back.z < close.z);
    await page.evaluate(() => device.quaternion.set(0, 1, 0, 0));
    await page.waitForTimeout(350);
    const turned = await visitor();
    assert(turned.visible && turned.z < 1);
    console.log('Close wall, reverse and turn passed');
    const pose = () =>
      page.evaluate(() => [
        document.title,
        ...cam.position.asArray(),
        sc.getNodeByName('Walking visitor').scaling.x,
      ]);
    await page.evaluate(() => {
      device.quaternion.set(0, Math.SQRT1_2, 0, Math.SQRT1_2);
      cam.position.set(-5.1, 1.6, 0.52);
    });
    await page.waitForTimeout(1400);
    console.log('up', await pose());
    await page.evaluate(() => (cam.position.x = -16.95));
    await page.waitForFunction(() => document.title.includes('Domestic'), null, { timeout: 8000 });
    await page.waitForTimeout(500);
    console.log('top', await pose());
    await page.evaluate(() => {
      const pitch = 0.56,
        yaw = Math.PI / 2;
      device.quaternion.set(
        -Math.sin(pitch / 2) * Math.cos(yaw / 2),
        -Math.sin(yaw / 2) * Math.cos(pitch / 2),
        -Math.sin(yaw / 2) * Math.sin(pitch / 2),
        Math.cos(yaw / 2) * Math.cos(pitch / 2),
      );
    });
    await page.waitForTimeout(600);
    await page.evaluate(() => hand.setPinchValueImmediate(1));
    await page.waitForFunction(() => cam.position.y < 1.46, null, { timeout: 10000 });
    await page.evaluate(() => hand.setPinchValueImmediate(0));
    assert((await pose())[3] < -0.35);
    console.log('down', await pose());
    await page.waitForFunction(() => cam.position.y < -2.22, null, { timeout: 30000 });
    console.log('base', await pose());
    assert.deepEqual(await page.evaluate(() => [...sizes]), [1]);
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})();
