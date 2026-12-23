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
    await page.goto(process.argv[2] || 'http://127.0.0.1:18871/babel/gallery/');
    await page.locator('#vr').click({ timeout: 10000 });
    await page.waitForTimeout(1000);
    await page.evaluate(() => {
      window.sc = BABYLON.Engine.LastCreatedScene;
      window.cam = sc.activeCamera;
      window.hand = device.hands.right;
      window.aim = (name) => {
        const pos = sc.getMeshByName(name).absolutePosition.subtract(cam.position);
        const yaw = Math.atan2(pos.x, pos.z),
          pitch = Math.atan2(-pos.y, Math.hypot(pos.x, pos.z));
        device.quaternion.set(
          -Math.sin(pitch / 2) * Math.cos(yaw / 2),
          -Math.sin(yaw / 2) * Math.cos(pitch / 2),
          -Math.sin(yaw / 2) * Math.sin(pitch / 2),
          Math.cos(yaw / 2) * Math.cos(pitch / 2),
        );
      };
    });
    const pinch = async (name) => {
      await page.evaluate((name) => aim(name), name);
      await page.waitForTimeout(500);
      console.log(
        name,
        await page.evaluate(() => [sc.getMeshByName('Head aim').position.asArray(), cam.position.asArray()]),
      );
      for (const v of [1, 0]) {
        await page.evaluate((v) => hand.setPinchValueImmediate(v), v);
        await page.waitForTimeout(300);
      }
    };
    await pinch('summit');
    await page.waitForTimeout(1000);
    await page.evaluate(() => {
      device.quaternion.set(-0.17, 0, 0, Math.sqrt(1 - 0.17 * 0.17));
    });
    await page.waitForTimeout(400);
    await page.evaluate(() => hand.setPinchValueImmediate(1));
    await page.waitForFunction(() => cam.position.z > 5.1, null, { timeout: 50000 });
    await page.evaluate(() => hand.setPinchValueImmediate(0));
    // Puppy has a four-metre radius. Its mirror sits at z = 7.5.
    await page.waitForFunction(() => Math.abs(cam.position.z - 6.5) < 0.001, null, { timeout: 8000 });
    await page.evaluate(() => device.quaternion.set(0, 1, 0, 0));
    await page.waitForTimeout(650);
    assert.ok(await page.evaluate(() => Math.abs(cam.position.z - 6.5) < 0.001));
    console.log('Stopped 1 m before mirror and stayed still when turning');
    await page.evaluate(() => {
      const proto = XRFrame.prototype,
        get = proto.getJointPose;
      window.goal = null;
      proto.getJointPose = function (j, r) {
        const pose = get.call(this, j, r);
        if (!goal || !pose || j.jointName !== 'index-finger-tip') return pose;
        if (pose.transform.position.x < 0) return pose;
        return { transform: { position: { x: goal.x, y: goal.y, z: -goal.z } } };
      };
    });
    assert.equal(
      await page.evaluate(() => sc.meshes.filter((m) => /^lift:[0-9]+$/.test(m.name) && m.visibility).length),
      19,
    );
    assert.ok(
      await page.evaluate(() =>
        ['left', 'right'].every(
          (side) => sc.getMeshByName('Tracked ' + side).isEnabled() && !sc.getMeshByName('Reflected ' + side),
        ),
      ),
    );
    async function press(key) {
      await page.evaluate((key) => {
        window.goal = sc.getMeshByName(key).absolutePosition.clone();
        goal.z -= 0.1;
      }, key);
      await page.waitForTimeout(300);
      await page.evaluate(() => (goal.z += 0.11));
      await page.waitForTimeout(450);
      console.log(key, await page.evaluate(() => document.querySelector('#quest').textContent));
      await page.evaluate(() => (goal = null));
    }
    await page.evaluate(() => {
      window.seenPress = false;
      sc.onAfterRenderObservable.add(() => {
        if (
          sc.getNodeByName('Mirror press')?.isEnabled() &&
          sc.getNodeByName('Reflected coat').rotation.y < -0.1
        )
          seenPress = true;
      });
    });
    await pinch('lift:9');
    assert(await page.evaluate(() => seenPress));
    await page.waitForTimeout(600);
    await page.evaluate(() => (seenPress = false));
    await press('lift:18');
    assert(await page.evaluate(() => seenPress));
    await page.waitForFunction(() => document.title.includes('Guernsey'), null, { timeout: 16500 });
    await page.waitForTimeout(1700);
    await press('lift:exit');
    assert.ok(await page.evaluate(() => !sc.getNodeByName('Babel carriage')));
    assert.deepEqual(errors, []);
    console.log('Fingertip ride and exit passed');
  } finally {
    await b.close();
  }
})();
