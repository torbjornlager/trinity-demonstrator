const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const url = process.argv[2] || 'https://n4.elfenbenstornet.se/babel/gallery/';
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const iwer = path.resolve(path.dirname(require.resolve('iwer')), '../build/iwer.min.js');
    await page.addInitScript({
      content:
        fs.readFileSync(iwer, 'utf8') +
        `;window.device=new IWER.XRDevice(IWER.metaQuest3);
 device.primaryInputMode='hand';
 device.installRuntime({forceInstall:true});`,
    });
    if (url.startsWith('http:'))
      await page.route('**/babel/api/**', async (r) =>
        r.fulfill({
          response: await page.request.get(
            r.request().url().replace('http://127.0.0.1:18871', 'https://n4.elfenbenstornet.se'),
          ),
        }),
      );
    await page.addInitScript(() => {
      window.petSounds = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        if ([1.43, 1.2].includes(+this.buffer.duration.toFixed(2))) petSounds.push(this.buffer.duration);
        return start.apply(this, args);
      };
    });
    if (process.env.PREVIEW)
      for (const file of ['game', 'hands', 'voice'])
        await page.route('**/gallery/' + file + '.js', (r) =>
          r.fulfill({ path: 'web/babel/gallery/' + file + '.js' }),
        );
    await page.goto(url);
    await page.locator('#vr').click();
    await page.waitForFunction(() =>
      BABYLON.Engine.LastCreatedScene.getMeshByName('Tracked right')?.isEnabled(),
    );
    await page.evaluate(() => {
      window.scene = BABYLON.Engine.LastCreatedScene;
      window.aim = (a) => device.quaternion.set(Math.sin(a / 2), 0, 0, Math.cos(a / 2));
      window.pinch = (v) => device.hands.right.setPinchValueImmediate(v);
      aim(-0.55);
    });
    await page.waitForTimeout(300);
    // IWER provides an index pinch. Simulate middle fingertip contact
    // independently so the index can remain extended.
    await page.evaluate(() => {
      const pose = XRFrame.prototype.getJointPose;
      XRFrame.prototype.getJointPose = function (joint, space) {
        if (window.turn) {
          const hand = device.hands[window.turn].inputSource.hand;
          if (joint === hand.get('middle-finger-tip')) joint = hand.get('thumb-tip');
        }
        return pose.call(this, joint, space);
      };
      window.yaw = () => {
        const d = scene.activeCamera.getForwardRay().direction;
        return Math.atan2(d.x, d.z);
      };
    });
    for (const [side, target] of [
      ['left', -Math.PI / 6],
      ['right', 0],
    ]) {
      await page.evaluate((s) => (window.turn = s), side);
      await page.waitForFunction((t) => Math.abs(window.yaw() - t) < 0.01, target, { timeout: 3500 });
      await page.waitForTimeout(450);
      assert.ok(
        await page.evaluate(
          (t) =>
            Math.abs(window.yaw() - t) < 0.01 &&
            scene.meshes.every((m) => !['laserPointer', 'gazeTracker'].includes(m.name) || !m.isVisible),
          target,
        ),
      );
      await page.evaluate(() => (window.turn = null));
      await page.waitForTimeout(300);
    }
    await page.evaluate(() => pinch(1));
    await page.waitForTimeout(300);
    await page.evaluate(() => pinch(0));
    await page.waitForFunction(() => scene.activeCamera.position.z > -0.5, null, { timeout: 6000 });
    await page.evaluate(() => aim(0.27));
    await page.waitForTimeout(200);
    await page.evaluate(() => device.hands.left.setPinchValueImmediate(1));
    await page.waitForTimeout(250);
    await page.evaluate(() => device.hands.left.setPinchValueImmediate(0));
    await page.waitForTimeout(300);
    const z = await page.evaluate(() => scene.activeCamera.position.z);
    await page.evaluate(() => aim(0.27));
    await page.waitForTimeout(350);
    assert.ok(Math.abs((await page.evaluate(() => scene.activeCamera.position.z)) - z) < 0.02);
    await page.evaluate(() => pinch(1));
    await page.waitForFunction(() => scene.getMeshByName('Hound head')?.isVisible);
    assert.equal(await page.title(), 'Babel · Puppy');
    // Puppy to Dog is an open staircase. The sign pinch starts walking.
    await page.evaluate(() => {
      pinch(0);
      aim(-0.55);
    });
    console.log('Walk, release, opposite-hand stop and stair sign passed');
    await page.waitForFunction(() => document.title === 'Babel · Dog', {}, { timeout: 45000 });
    await page.waitForTimeout(250);
    await page.evaluate(() => pinch(1));
    await page.waitForTimeout(200);
    const arrival = await page.evaluate(() => scene.activeCamera.position.asArray());
    assert.ok(arrival[2] < -2.5 && Math.abs(arrival[1] - 1.6) < 0.08, JSON.stringify(arrival));
    await page.evaluate(() => {
      pinch(0);
      aim(0);
      scene.activeCamera.position.set(-1.95, 1.6, 1.08);
    });
    await page.waitForTimeout(500);
    for (const side of ['left', 'right']) {
      if (side === 'right') {
        // The second stroke is at floor level, after he has hopped down.
        await page.waitForFunction(() => scene.getMeshByName('Hound body').position.y < -0.54);
        await page.waitForTimeout(1000);
      }
      const stroke = async (y) =>
        page.evaluate(
          async ({ side, y }) => {
            const hand = device.hands[side],
              eyes = scene.getMeshByName('Hound eyes');
            let min = 1;
            for (let i = 0; i < 30; i++) {
              const target = [0.13 - (0.26 * i) / 29, y, -0.65];
              if (side === 'right') {
                const head = scene.getMeshByName('Hound head');
                const centre = BABYLON.Vector3.TransformCoordinates(
                  new BABYLON.Vector3(0, 1.473, -0.112),
                  head.getWorldMatrix(),
                );
                target[0] += centre.x - scene.activeCamera.position.x;
                target[1] += centre.y - 1.21;
                target[2] = scene.activeCamera.position.z - centre.z;
              }
              hand.setPin({ anchor: 'index-finger-tip', target });
              await new Promise(requestAnimationFrame);
              min = Math.min(min, eyes.scaling.y);
            }
            hand.setPin(null);
            return min;
          },
          { side, y },
        );
      const count = await page.evaluate(() => petSounds.length);
      assert.ok((await stroke(1.95)) > 0.95);
      assert.equal(await page.evaluate(() => petSounds.length), count);
      assert.ok((await stroke(1.39)) < 0.65);
      assert.equal(await page.evaluate(() => petSounds.length), count + 1);
      await page.waitForFunction(() => scene.getMeshByName('Hound eyes').scaling.y > 0.98);
    }
    assert.deepEqual(errors, []);
    console.log('Hand walking, stop, stairs, near misses and both index fingers passed.');
  } finally {
    await browser.close();
  }
})();
