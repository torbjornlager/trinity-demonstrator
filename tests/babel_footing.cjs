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
    await p.goto(process.argv[2] || 'http://127.0.0.1:18871/babel/gallery/');
    await p.locator('#loading').waitFor({ state: 'hidden', timeout: 8500 });
    await p.keyboard.press('Shift');
    await p.evaluate(() => {
      window.sc = BABYLON.Engine.LastCreatedScene;
      window.cam = sc.activeCamera;
    });
    for (const sign of [1, -1]) {
      const result = await p.evaluate(async (sign) => {
        cam.rotation.set(0, sign === 1 ? 0 : Math.PI, 0);
        const boots = ['Left boot', 'Right boot'].map((name) => sc.getNodeByName(name));
        const stepFrames = async () => {
          await new Promise((resolve) => sc.onAfterRenderObservable.addOnce(resolve));
          return boots.map((m) => m.absolutePosition.clone());
        };
        let error = 0,
          clearance = 0,
          seen = new Set(),
          shadow = false;
        for (let i = 0; i < 96; i++) {
          const q = sign > 0 ? (i + 0.5) / 8 : 12 - (i + 0.5) / 8;
          cam.position.set(0, 1.59, 4.84 + 0.36 * q);
          const poses = await stepFrames();
          const expected = 0.012 + 0.16 * (Math.floor(q) + 1);
          const foot = poses[Math.floor(q) % 2];
          error = Math.max(
            error,
            Math.abs(foot.y - 0.104 - expected),
            Math.abs(foot.z + 0.05 * sign - (4.84 + 0.36 * (Math.floor(q) + 0.5))),
          );
          seen.add(Math.round((foot.y - 0.116) / 0.16));
          clearance = Math.max(clearance, Math.abs(poses[0].y - poses[1].y));
          shadow ||= sc.meshes.filter((m) => m.name === 'Foot shadow' && m.isEnabled()).length >= 3;
        }
        return { error, clearance, seen: seen.size, shadow };
      }, sign);
      console.log(sign > 0 ? 'Up' : 'Down', result);
      assert.ok(result.error < 0.002 && result.clearance > 0.16 && result.seen === 12 && result.shadow);
    }
    await p.waitForTimeout(500);
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})();
