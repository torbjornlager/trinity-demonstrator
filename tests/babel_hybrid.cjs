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
    if (process.env.PREVIEW)
      await page.route(/gallery\/(game|visitor|atlas|together|floorPlan|hall)\.js$/, (r) =>
        r.fulfill({
          path: path.resolve(__dirname, '../web/babel/gallery', r.request().url().split('/').pop()),
        }),
      );
    if (process.env.PREVIEW)
      for (const file of ['game', 'hands', 'voice'])
        await page.route('**/gallery/' + file + '.js', (r) =>
          r.fulfill({ path: 'web/babel/gallery/' + file + '.js' }),
        );
    await page.goto(url);
    await page.locator('#loading').waitFor({ state: 'hidden' });
    for (const mode of ['Upper body', 'Full body', 'Hybrid']) {
      await page.locator('#settings').click();
      const box = await page.locator('dialog[open] canvas').boundingBox();
      await page.mouse.click(box.x + box.width * 0.69, box.y + box.height * 0.235);
      await page.keyboard.press('Escape');
      assert.equal(await page.evaluate(() => localStorage.getItem('babel.walkingView')), mode);
    }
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
    await page.evaluate(() => {
      window.pc = scene.getNodeByName('Walking visitor');
      window.eye = scene.activeCamera;
      window.look = (yaw) => {
        const pitch = 0.62;
        device.quaternion.set(
          -Math.sin(pitch / 2) * Math.cos(yaw / 2),
          -Math.sin(yaw / 2) * Math.cos(pitch / 2),
          -Math.sin(yaw / 2) * Math.sin(pitch / 2),
          Math.cos(yaw / 2) * Math.cos(pitch / 2),
        );
      };
    });
    const pose = () =>
      page.evaluate(() => [
        pc.isEnabled(),
        ...pc.position.asArray(),
        pc.rotation.y,
        ...eye.position.asArray(),
        yaw(),
      ]);
    const first = await pose();
    console.log('Initial', first, errors);
    assert(first[0]);
    for (const side of [-0.77, 0.82, -0.4]) {
      await page.evaluate((a) => look(a), side);
      await page.waitForTimeout(460);
      const next = await pose();
      console.log('Look', next);
      assert(Math.abs(next[8] - side) < 0.03);
      for (const i of [1, 2, 3, 4]) assert(Math.abs(first[i] - next[i]) < 0.005);
    }
    await page.evaluate(() => pinch(1));
    await page.waitForFunction(() => eye.position.z > -0.6, null, { timeout: 5000 });
    await page.evaluate(() => pinch(0));
    await page.waitForTimeout(300);
    await page.evaluate(() => pinch(1));
    await page.waitForTimeout(250);
    await page.evaluate(() => pinch(0));
    await page.waitForTimeout(250);
    const forward = await pose();
    console.log('Forward', forward);
    assert(Math.abs(forward[5]) < 0.02 && forward[3] > first[3] + 1);
    await page.evaluate(() => device.hands.left.setPinchValueImmediate(1));
    await page.waitForFunction(() => eye.position.z < -1.35, null, { timeout: 5000 });
    await page.evaluate(() => device.hands.left.setPinchValueImmediate(0));
    await page.waitForTimeout(350);
    await page.evaluate(() => pinch(1));
    await page.waitForTimeout(250);
    await page.evaluate(() => pinch(0));
    await page.waitForTimeout(250);
    console.log('Reverse', await pose());
    await page.evaluate(() => (window.turn = 'right'));
    await page.waitForFunction(() => Math.abs(pc.rotation.y - Math.PI / 6) < 0.01, null, { timeout: 5000 });
    await page.evaluate(() => (window.turn = null));
    console.log('Turn', await pose());
    await page.evaluate(() => (device.primaryInputMode = 'controller'));
    await page.waitForTimeout(500);
    await page.evaluate(() => device.controllers.right.updateAxes('thumbstick', -1, 0));
    await page.waitForFunction(() => Math.abs(pc.rotation.y) < 0.01, null, { timeout: 3500 });
    await page.evaluate(() => {
      device.controllers.right.updateAxes('thumbstick', 0, 0);
      device.controllers.left.updateAxes('thumbstick', 0, -1);
    });
    await page.waitForFunction(() => eye.position.z > -0.7, null, { timeout: 4000 });
    await page.evaluate(() => device.controllers.left.updateAxes('thumbstick', 0, 0));
    assert(Math.abs((await pose())[5]) < 0.025);
    console.log('Controller turn and independent heading passed');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();
