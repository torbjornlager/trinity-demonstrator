const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path');
const url = process.argv[2] || 'http://127.0.0.1:8894/babel/walk/';
(async () => {
  const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
  const errors = [];
  try {
    for (const mode of ['controller', 'hand', 'flat']) {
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
        async function press(map) {
          for (let value of [1, 0]) {
            await p.evaluate(
              ([mode, map, value]) => {
                if (mode === 'hand') {
                  device.hands.right.setPinchValueImmediate(value);
                  if (map) device.hands.left.setPinchValueImmediate(value);
                } else device.controllers.right.updateButtonValue(map ? 'b-button' : 'trigger', value);
              },
              [mode, map, value],
            );
            await p.waitForTimeout(500);
          }
        }
        await press(true);
        await p.waitForFunction(() => scene.getMeshByName('Atlas'));
        await p.evaluate(() => {
          device.quaternion.x = -Math.sin(0.16);
          device.quaternion.w = Math.cos(0.16);
        });
        await p.waitForTimeout(500);
        await press(false);
        await p.waitForFunction(() => scene.getMeshByName('Celestial galleries'));
        await p.evaluate(() => {
          device.quaternion.x = 0;
          device.quaternion.w = 1;
        });
        await p.waitForTimeout(550);
        await press(true);
        await p.waitForFunction(() => scene.getMeshByName('Atlas'));
        await p.evaluate(() => {
          device.quaternion.x = -Math.sin(0.16);
          device.quaternion.w = Math.cos(0.16);
        });
        await p.waitForTimeout(550);
        await press(false);
        await p.waitForFunction(() => !scene.getMeshByName('Celestial galleries'));
        assert.equal(await p.locator('#name').textContent(), 'Puppy');
      } else {
        await p.locator('#atrium').tap();
        await p.locator('#move').tap();
        await p.waitForFunction(
          () => document.querySelector('#hint').textContent.includes('straight off'),
          null,
          { timeout: 35000 },
        );
        await p.locator('#move').tap();
        await p.waitForFunction(() => document.querySelector('#name').textContent === 'Entity', null, {
          timeout: 25000,
        });
        await p.locator('#atrium').tap();
        await p.locator('#atrium').tap();
        assert.equal(await p.locator('#name').textContent(), 'Entity');
      }
      console.log(mode, 'passed');
      await p.close();
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})();
