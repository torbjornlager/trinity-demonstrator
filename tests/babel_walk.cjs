const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path');
const url = process.argv[2] || 'http://127.0.0.1:8894/babel/walk/';
(async () => {
  const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
  const errors = [];
  try {
    for (const mode of ['hand', 'controller', 'flat']) {
      const p = await b.newPage({ viewport: { width: 950, height: 700 }, hasTouch: true });
      p.on('pageerror', (e) => {
        errors.push(e.message);
        console.log(e.message);
      });
      p.on('response', (r) => {
        if (r.status() >= 400) errors.push(r.url());
      });
      p.setDefaultTimeout(11000);
      if (mode !== 'flat') {
        const iwer = path.resolve(path.dirname(require.resolve('iwer')), '../build/iwer.min.js');
        await p.addInitScript({
          content:
            fs.readFileSync(iwer, 'utf8') +
            `;window.device=new IWER.XRDevice(IWER.metaQuest3);
       device.primaryInputMode='${mode}';
       device.installRuntime({forceInstall:true});`,
        });
      }
      await p.goto(url);
      await p.locator('#loading').waitFor({ state: 'hidden' });
      await p.evaluate(() => {
        window.scene = BABYLON.EngineStore.LastCreatedScene;
        window.pos = () => scene.activeCamera.position;
      });
      if (mode !== 'flat') {
        await p.locator('#vr').click();
        await p.waitForFunction(() => scene.activeCamera.getClassName() === 'WebXRCamera');
        await p.waitForTimeout(700);
        const first = await p.evaluate(() => pos().z);
        console.log(mode, first);
        if (mode === 'hand') {
          await p.waitForFunction(() => scene.getMeshByName('Tracked right')?.isEnabled());
          const pinch = async (both = false) => {
            for (const v of [1, 0]) {
              await p.evaluate(
                ([v, both]) => {
                  device.hands.right.setPinchValueImmediate(v);
                  if (both) device.hands.left.setPinchValueImmediate(v);
                },
                [v, both],
              );
              await p.waitForTimeout(350);
            }
          };
          await pinch();
          await p.waitForFunction((z) => pos().z > z + 0.5, first);
          await pinch();
          const stopped = await p.evaluate(() => pos().z);
          await p.waitForTimeout(300);
          assert(Math.abs((await p.evaluate(() => pos().z)) - stopped) < 0.03);
          await pinch(true);
          await p.waitForFunction(() => scene.getMeshByName('Atlas'));
          await pinch(true);
          await p.waitForFunction(() => !scene.getMeshByName('Atlas'));
        } else {
          await p.evaluate(() => device.controllers.left.updateAxes('thumbstick', 0, -1));
          const ground = await p.evaluate(() => pos().y);
          await p.evaluate(() => device.controllers.left.updateAxes('thumbstick', 1, 0));
          await p.waitForFunction(() => pos().x > 3.26);
          await p.evaluate(() => device.controllers.left.updateAxes('thumbstick', 0, -1));
          await p.waitForFunction(() => pos().z > 4);
          assert(Math.abs((await p.evaluate(() => pos().y)) - ground - 4.5) < 0.05);
          await p.waitForFunction(() => pos().z > 10);
          assert(Math.abs((await p.evaluate(() => pos().y)) - ground) < 0.05);
          await p.evaluate(() => {
            device.controllers.left.updateAxes('thumbstick', 0, 0);
            device.controllers.right.updateAxes('thumbstick', 1, 0);
          });
          await p.waitForFunction(() => scene.activeCamera.getForwardRay().direction.x > 0.4);
          await p.evaluate(() => device.controllers.right.updateButtonValue('b-button', 1));
          await p.waitForFunction(() => scene.getMeshByName('Atlas'));
        }
      } else {
        await p.locator('#world').tap();
        await p.waitForFunction(() => pos().z > 3.97);
        await p.locator('#world').tap();
        assert.match(await p.locator('#name').textContent(), /passage/);
        async function step(key, fn) {
          await p.keyboard.down(key);
          await p.waitForFunction(fn);
          await p.keyboard.up(key);
        }
        await step('d', () => pos().x > 5.99);
        await step('w', () => pos().z > 12.17);
        await step('a', () => pos().x < 0.12);
        await step('s', () => pos().z < 9);
        assert.equal(await p.locator('#name').textContent(), 'Pug');
        await p.keyboard.down('s');
        await p.waitForTimeout(2200);
        await p.keyboard.up('s');
        assert(await p.evaluate(() => pos().z > 5.1));
        await p.keyboard.press('m');
        await p.locator('#in').tap();
        await p.locator('#reset').tap();
        await p.waitForFunction(() => document.querySelector('#name').textContent === 'Puppy');
        await step('d', () => pos().x > 3.26);
        await p.locator('#move').tap();
        await p.waitForFunction(() => pos().z >= 4.1);
        await p.waitForTimeout(400);
        assert(await p.evaluate(() => pos().z < 4.3));
        assert.equal(await p.locator('#name').textContent(), 'Dog');
        await step('w', () => pos().z > 10);
        assert.equal(await p.locator('#name').textContent(), 'Pug');
        await step('s', () => pos().z < -1.6);
        assert.equal(await p.locator('#name').textContent(), 'Puppy');
        await p.locator('#title').tap();
        await p.locator('#atlas').tap();
        await p.getByText('Walk from Puppy', { exact: false }).first().tap();
        await p.locator('#loading').waitFor({ state: 'hidden' });
        assert.equal(await p.locator('#name').textContent(), 'Puppy');
      }
      console.log(mode, 'passed');
      await p.close();
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})();
