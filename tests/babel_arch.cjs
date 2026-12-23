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
    const room = await (await p.request.get('https://n4.elfenbenstornet.se/babel/api/room/101322604')).json();
    for (const j of [1, 7, 0, 9, 2, 3, 4, 5, 6, 8, 10, 11]) {
      const x = 5 + 2 * (j % 6),
        sign = j < 6 ? 1 : -1;
      const word = room.ancestry[j % room.ancestry.length];
      await p.evaluate(
        ({ x, sign }) => {
          cam.position.set(x, 1.59, 0);
          cam.rotation.set(0, sign === 1 ? 0 : Math.PI, 0);
          history.replaceState(null, '', '?test');
        },
        { x, sign },
      );
      await p.waitForFunction(
        (name) => sc.meshes.some((m) => m.isEnabled() && m.name === 'Arch view · ' + name && m.isReady(true)),
        word.name[0].toUpperCase() + word.name.slice(1),
        { timeout: 8000 },
      );
      const stats = await p.evaluate(() => {
        const preview = sc.meshes.filter((m) => m.name.startsWith('Arch view · '));
        return {
          visible: new Set(preview.filter((m) => m.isEnabled()).map((m) => m.name)).size,
          cached: new Set(preview.map((m) => m.name)).size,
        };
      });
      assert.ok(stats.visible <= 3 && stats.cached <= 6);
      await p.keyboard.down('w');
      await p.waitForFunction((id) => location.search === '?room=' + id, word.id, { timeout: 8500 });
      await p.keyboard.up('w');
      await p.waitForFunction(() => !sc.meshes.some((m) => m.name.startsWith('Arch view · ')), null, {
        timeout: 3000,
      });
      await p.waitForFunction(
        () => sc.meshes.some((m) => m.name === 'Return view' && m.isEnabled() && m.isReady(true)),
        null,
        { timeout: 3500 },
      );
      if (word.id === 100001740) {
        const art = await p.evaluate(() => {
          const t = sc.getMaterialByName('Entity landscape').diffuseTexture;
          return [t.isReady(), t.getSize().width, t.getSize().height];
        });
        assert.deepEqual(art, [true, 2296, 1630]);
      }
      console.log(j, word.name, await p.evaluate(() => cam.position.asArray()));
      await p.evaluate(() => (cam.rotation.y += Math.PI));
      await p.keyboard.down('w');
      await p.waitForFunction((x) => Math.abs(cam.position.x - x) < 0.05, x, { timeout: 6500 });
      await p.keyboard.up('w');
      assert.equal(await p.title(), 'Babel · Puppy');
      await p.waitForFunction(() => !sc.getMeshByName('Return view'), null, { timeout: 2000 });
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})();
