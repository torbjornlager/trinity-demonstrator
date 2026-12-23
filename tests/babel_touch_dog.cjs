const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    for (const multi of [true, false]) {
      const page = await browser.newPage({
        hasTouch: true,
        isMobile: true,
        viewport: { width: 1024, height: 768 },
        deviceScaleFactor: 2,
      });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      if (process.env.PREVIEW) {
        await page.route('**/gallery/sniff.wav', (r) =>
          r.fulfill({ path: 'web/babel/gallery/sniff.wav', contentType: 'audio/wav' }),
        );
        for (const file of ['game', 'dog', 'dogVoice', 'together'])
          await page.route('**/gallery/' + file + '.js', (r) =>
            r.fulfill({ path: 'web/babel/gallery/' + file + '.js' }),
          );
        await page.routeWebSocket('**/babel/api/together', (ws) => {
          const local = new WebSocket('ws://127.0.0.1:18879/babel/api/together', {
            headers: { origin: 'https://n4.elfenbenstornet.se' },
          });
          ws.onMessage((data) =>
            local.readyState === 1
              ? local.send(data)
              : local.addEventListener('open', () => local.send(data), { once: true }),
          );
          local.onmessage = (e) => ws.send(e.data);
          ws.onClose(() => local.close());
        });
      }
      await page.addInitScript(() => {
        const connect = AudioNode.prototype.connect;
        const links = new WeakMap();
        AudioNode.prototype.connect = function (node, ...args) {
          links.set(this, node);
          return connect.call(this, node, ...args);
        };
        const start = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function (...args) {
          if (this.loop && Math.abs(this.buffer.duration - 6) < 0.01) {
            window.sniffPanner = links.get(links.get(this));
            this.addEventListener('ended', () => (window.sniffEnded = true));
          }
          return start.apply(this, args);
        };
      });
      await page.goto('https://n4.elfenbenstornet.se/babel/gallery/?room=102084071' + (multi ? '' : '&solo'));
      await page.waitForFunction(() => window.BABYLON?.Engine.LastCreatedScene?.getMeshByName('Hound head'));
      await page.waitForTimeout(1400);
      assert.equal(await page.locator('#party').count(), multi ? 1 : 0);
      if (multi) assert.match(new URL(page.url()).hash, /^#[a-f0-9]{32}$/);
      const tapDog = async () => {
        const pt = await page.evaluate(() => {
          window.sc = BABYLON.Engine.LastCreatedScene;
          window.body = sc.getMeshByName('Hound body');
          const head = sc.getMeshByName('Hound head');
          const pos = BABYLON.Vector3.Project(
            new BABYLON.Vector3(0, 1.473, -0.112),
            head.getWorldMatrix(),
            sc.getTransformMatrix(),
            sc.activeCamera.viewport.toGlobal(innerWidth, innerHeight),
          );
          return [pos.x, pos.y];
        });
        console.log(multi, pt, errors);
        await page.touchscreen.tap(...pt);
      };
      await tapDog();
      await page.waitForFunction(() => body.position.y < -0.53, null, { timeout: 12000 });
      await page.waitForTimeout(600);
      if (multi) {
        await page.waitForFunction(() => sc.getMeshByName('Hound head').rotation.x < -0.7, null, {
          timeout: 6000,
        });
        await page.waitForFunction(() => window.sniffPanner?.panningModel === 'HRTF', null, {
          timeout: 4000,
        });
        const soundPosition = () =>
          page.evaluate(() => [sniffPanner.positionX.value, sniffPanner.positionZ.value]);
        const before = await soundPosition();
        const noseDown = await page.evaluate(() => body.position.asArray());
        await page.waitForFunction(
          ([x, , z]) => Math.hypot(body.position.x - x, body.position.z - z) > 0.75,
          noseDown,
          { timeout: 5000 },
        );
        await page.waitForFunction(
          () => Math.max(Math.abs(body.position.x), Math.abs(body.position.z)) > 3.05,
          null,
          { timeout: 9000 },
        );
        const after = await soundPosition();
        assert(Math.hypot(before[0] - after[0], before[1] - after[1]) > 0.3);
        await page.waitForFunction(() => sc.getMeshByName('Hound stream').isEnabled(), null, {
          timeout: 17000,
        });
        assert(
          await page.evaluate(() =>
            sc.meshes
              .filter((m) => m.name === 'Hound paw')
              .some((m) => m.position.x > 0.42 && m.position.y > 0.88),
          ),
        );
        await page.waitForFunction(() => !sc.getMeshByName('Hound stream').isEnabled(), null, {
          timeout: 4000,
        });
        await page.waitForFunction(
          () =>
            sc.getMeshByName('Hound head').rotation.x < -0.7 &&
            sc.meshes.filter((m) => m.name === 'Hound paw').every((m) => m.position.x < 0.25),
          null,
          { timeout: 4000 },
        );
        await page.waitForFunction(() => sc.getMeshByName('Pillar puddle')?.isEnabled(), null, {
          timeout: 2000,
        });
        const wet = await page.evaluate(() => {
          window.spot = sc.getMeshByName('Pillar puddle');
          return [spot.position.asArray(), spot.visibility];
        });
        console.log('Pillar marking, leg lift and return to sniffing passed');
        await page.waitForFunction(() => sc.getMeshByName('Hound hips').position.y < 0.78, null, {
          timeout: 25000,
        });
        await page.waitForFunction(() => window.sniffEnded, null, { timeout: 2000 });
        assert.deepEqual(await page.evaluate(() => spot.position.asArray()), wet[0]);
        assert(await page.evaluate((a) => spot.visibility > 0 && spot.visibility < a, wet[1]));
        await page.waitForFunction(() => !spot.isEnabled(), null, { timeout: 11000 });
        console.log('Shared wet spot stayed behind, faded and disappeared');
        await page.evaluate(() => (sc.activeCamera.position.z -= 0.35));
        await page.waitForFunction(() => sc.getMeshByName('Hound hips').position.y > 1, null, {
          timeout: 4000,
        });
      }
      await page.waitForTimeout(900);
      // Look down towards him after he lands.
      await page.evaluate(() =>
        sc.activeCamera.setTarget(body.position.add(new BABYLON.Vector3(0, 1.19, 0))),
      );
      await page.waitForTimeout(350);
      await tapDog();
      await page.waitForFunction(() => sc.getMeshByName('Hound hips').position.y < 0.78, null, {
        timeout: 5000,
      });
      const near = await page.evaluate(() => sc.activeCamera.position.asArray());
      const start = await page.evaluate(() => body.position.asArray());
      await page.evaluate(() => sc.activeCamera.position.set(2.4, 1.59, 0));
      await page.waitForTimeout(900);
      const stayed = await page.evaluate(() => body.position.asArray());
      assert(Math.hypot(start[0] - stayed[0], start[2] - stayed[2]) < 0.05);
      const cross = async (z, title) => {
        await page.evaluate((z) => sc.activeCamera.position.set(0, 1.59, z), z);
        await page.waitForFunction((title) => document.title === title, title, { timeout: 10000 });
        await page.waitForTimeout(500);
      };
      await cross(11.5, 'Babel · Canine');
      assert(await page.evaluate(() => body.isEnabled() && body.isVisible && body.position.z < -9));
      await cross(-11.5, 'Babel · Dog');
      assert(await page.evaluate(() => body.isEnabled() && body.isVisible && body.position.z > 0));
      await page.evaluate((p) => sc.activeCamera.position.set(...p), near);
      await page.waitForTimeout(400);
      await tapDog();
      await page.waitForFunction(() => sc.getMeshByName('Hound hips').position.y > 1, null, {
        timeout: 5000,
      });
      await page.evaluate(() => sc.activeCamera.position.set(2.4, 1.59, 0));
      await page.waitForFunction((x) => body.position.x > x + 0.3, start[0], { timeout: 5000 });
      // Build up a real trail, then enter Canine and walk toward the centre.
      await page.evaluate(async () => {
        sc.activeCamera.rotation.set(0.16, 0, 0);
        const p = sc.activeCamera.position;
        for (let i = 0; i < 42; i++) {
          p.set(0, 1.59, i * 0.26);
          await new Promise((resolve) => setTimeout(resolve, 135));
        }
      });
      await cross(11.1, 'Babel · Canine');
      await page.evaluate(async () => {
        const p = sc.activeCamera.position;
        p.z = -3.6;
        window.hound = () => sc.meshes.find((m) => m.name === 'Hound body' && m.isEnabled() && m.isVisible);
        window.closest = Infinity;
        window.sample = sc.onAfterRenderObservable.add(() => {
          const dog = hound();
          if (dog) closest = Math.min(closest, Math.hypot(p.x - dog.position.x, p.z - dog.position.z));
        });
        for (let i = 0; i < 5; i++) {
          await new Promise((resolve) => setTimeout(resolve, 220));
          p.z += 0.2;
        }
      });
      await page.waitForFunction(() => hound()?.position.x > 1.18 && hound().position.z > -0.35, null, {
        timeout: 6000,
      });
      await page.waitForTimeout(600);
      const ahead = await page.evaluate(() => hound().position.asArray());
      const clearance = await page.evaluate(() => {
        sc.onAfterRenderObservable.remove(sample);
        return closest;
      });
      console.log('Ahead', ahead, 'minimum passing distance', clearance);
      assert(clearance > 0.75);
      if (process.env.SHOTS) await page.screenshot({ path: '/tmp/dogwait.jpg' });
      await page.evaluate(() => (sc.activeCamera.position.z = -1));
      await page.waitForTimeout(600);
      const waiting = await page.evaluate(() => hound().position.asArray());
      assert(Math.hypot(waiting[0] - ahead[0], waiting[2] - ahead[2]) < 0.05);
      await page.evaluate(() => (sc.activeCamera.position.z = 1.2));
      await page.waitForTimeout(420);
      await page.evaluate(() => (sc.activeCamera.position.z = 3.2));
      await page.waitForFunction(
        () => Math.abs(hound().position.z - 1.4) < 0.05 && Math.abs(hound().position.x) < 0.05,
        null,
        { timeout: 5000 },
      );
      console.log('Wait and resume at 1.8m passed');
      assert.deepEqual(errors, []);
      console.log('Tap, approach, hop, sit, stay and resume passed', multi ? 'multiplayer' : 'solo');
      await page.close();
    }
  } finally {
    await browser.close();
  }
})();
