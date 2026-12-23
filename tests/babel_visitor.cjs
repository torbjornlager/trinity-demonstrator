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
    await p.goto(process.argv[2] || 'http://127.0.0.1:18871/babel/gallery/');
    await p.locator('#loading').waitFor({ state: 'hidden', timeout: 8500 });
    await p.keyboard.press('Shift');
    await p.evaluate(() => {
      window.sc = BABYLON.Engine.LastCreatedScene;
      window.cam = sc.activeCamera;
    });
    for (const mode of ['Upper body', 'Full body', 'Hybrid', 'None']) {
      await p.locator('#settings').click();
      const r = await p.locator('dialog[open] canvas').boundingBox();
      await p.mouse.click(r.x + r.width * 0.69, r.y + r.height * 0.235);
      await p.keyboard.press('Escape');
      await p.keyboard.down('w');
      await p.waitForTimeout(420);
      assert.deepEqual(
        await p.evaluate(() => [
          localStorage.getItem('babel.walkingView'),
          sc.getNodeByName('Walking visitor').isEnabled(),
          sc.getNodeByName('Upper body').isEnabled(),
          sc.getNodeByName('Left boot').isEnabled(),
        ]),
        [mode, mode !== 'None', mode !== 'None', ['Full body', 'Hybrid'].includes(mode)],
      );
      if (['Full body', 'Hybrid'].includes(mode)) {
        const angles = await p.evaluate(async () => {
          const leg = sc.getNodeByName('Left boot').parent.parent;
          const before = leg.rotation.x;
          await new Promise((resolve) => setTimeout(resolve, 130));
          return [before, leg.rotation.x];
        });
        assert.notEqual(angles[0], angles[1]);
      }
      await p.keyboard.up('w');
      await p.waitForTimeout(450);
      assert.equal(await p.evaluate(() => sc.getNodeByName('Walking visitor').isEnabled()), mode !== 'None');
      console.log(mode, 'passed');
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})();
