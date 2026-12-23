const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path');
const url = process.argv[2] || 'http://127.0.0.1:8894/babel/walk/';
(async () => {
  const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
  const errors = [];
  try {
    for (const mode of ['upright', 'reclined']) {
      const p = await b.newPage({ viewport: { width: 720, height: 500 }, hasTouch: true });
      p.on('pageerror', (e) => {
        errors.push(e.message);
        console.log(e.message);
      });
      p.on('response', (r) => {
        if (r.status() >= 400) errors.push(r.url());
      });
      p.setDefaultTimeout(11000);
      const iwer = path.resolve(path.dirname(require.resolve('iwer')), '../build/iwer.min.js');
      await p.addInitScript({
        content:
          fs.readFileSync(iwer, 'utf8') +
          `;window.device=new IWER.XRDevice(IWER.metaQuest3);
       device.primaryInputMode='controller';
       device.installRuntime({forceInstall:true});`,
      });
      await p.goto(url + '?atrium=train');
      await p.locator('#loading').waitFor({ state: 'hidden' });
      await p.evaluate(() => {
        window.scene = BABYLON.EngineStore.LastCreatedScene;
        window.pos = () => scene.activeCamera.position;
      });
      if (mode === 'upright') {
        await p.evaluate(() => (device.position.y = 1.27));
        await p.locator('#vr').click();
        await p.waitForFunction(() => scene.activeCamera.getClassName() === 'WebXRCamera');
        await p.waitForTimeout(800);
        assert(
          await p.evaluate(
            () => !scene.getMeshByName('Recline setup') && Math.abs(pos().y - 33.27) < 0.01,
          ),
        );
        console.log('Upright height preserved');
        await p.close();
        continue;
      }
      await p.evaluate(() => {
        device.position.y = 0.6;
        device.quaternion.set(Math.SQRT1_2, 0, 0, Math.SQRT1_2);
        window.pose = () => [
          ...pos().asArray(),
          ...scene.activeCamera.getForwardRay().direction.asArray(),
        ];
      });
      await p.locator('#recline').click();
      await p.waitForFunction(() => scene.getMeshByName('Recline setup'));
      console.log('before', await p.evaluate(() => pose()));
      await p.waitForFunction(() => !scene.getMeshByName('Recline setup'));
      async function show(label) {
        await p.waitForTimeout(800);
        let v = await p.evaluate(() => pose());
        console.log(
          label,
          v.map((n) => n.toFixed(3)),
        );
        return v;
      }
      const base = await show('level');
      assert(Math.abs(base[1] - 33.58) < 0.02 && base[5] > 0.999);
      async function button(id) {
        await p.evaluate((id) => device.controllers.left.updateButtonValue(id, 1), id);
        await p.waitForTimeout(550);
        await p.evaluate((id) => device.controllers.left.updateButtonValue(id, 0), id);
        await p.waitForTimeout(450);
      }
      async function stick(hand, x, y) {
        await p.evaluate(
          ([hand, x, y]) => device.controllers[hand].updateAxes('thumbstick', x, y),
          [hand, x, y],
        );
        await p.waitForTimeout(850);
        await p.evaluate((hand) => device.controllers[hand].updateAxes('thumbstick', 0, 0), hand);
      }
      await stick('left', 0, -1);
      assert((await show('walk'))[2] > base[2]);
      await stick('right', 1, 0);
      assert(Math.abs((await show('turn'))[3] - 0.5) < 0.01);
      await stick('right', 0, -1);
      assert((await show('tilt'))[4] > 0.16);
      await button('x-button');
      assert(Math.abs((await show('reset'))[4]) < 0.01);
      await button('y-button');
      assert(
        await p.evaluate(() => {
          let m = scene.getMeshByName('Atlas');
          return (
            !!m &&
            BABYLON.Vector3.Dot(
              m.position.subtract(pos()).normalize(),
              scene.activeCamera.getForwardRay().direction,
            ) > 0.99
          );
        }),
      );
      console.log('map ok');
      await p.close();
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})();
