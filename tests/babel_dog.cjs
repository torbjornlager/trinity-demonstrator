const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const url =
    'https://n4.elfenbenstornet.se/babel/gallery/?room=102084071&together#' +
    randomUUID().replaceAll('-', '');
  const errors = [],
    sockets = [];
  try {
    async function open(xr) {
      const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
      page.on('pageerror', (e) => {
        errors.push(e.message);
        console.log(e.message);
      });
      if (process.env.PREVIEW) {
        await page.route(/gallery\/(game|hall|dog|dogVoice|together)\.js$/, (r) =>
          r.fulfill({
            path: path.resolve(__dirname, '../web/babel/gallery', r.request().url().split('/').pop()),
          }),
        );
        await page.routeWebSocket('**/babel/api/together', (ws) => {
          const local = new WebSocket('ws://127.0.0.1:18879/babel/api/together', {
            headers: { origin: 'https://n4.elfenbenstornet.se' },
          });
          sockets.push(local);
          ws.onMessage((data) =>
            local.readyState === 1
              ? local.send(data)
              : local.addEventListener('open', () => local.send(data), { once: true }),
          );
          local.onmessage = (e) => ws.send(e.data);
          ws.onClose(() => local.close());
          local.onclose = () => ws.close();
        });
      }
      if (xr)
        await page.addInitScript({
          content:
            fs.readFileSync(
              path.resolve(path.dirname(require.resolve('iwer')), '../build/iwer.min.js'),
              'utf8',
            ) +
            ';window.device=new IWER.XRDevice(IWER.metaQuest3);device.primaryInputMode="hand";device.installRuntime({forceInstall:true});',
        });
      await page.addInitScript(() => {
        window.pans = [];
        window.strokes = 0;
        const pan = AudioContext.prototype.createPanner;
        AudioContext.prototype.createPanner = function () {
          const p = pan.call(this);
          pans.push(p);
          return p;
        };
        const send = WebSocket.prototype.send;
        WebSocket.prototype.send = function (data) {
          if (typeof data === 'string' && data.includes('"pet"')) strokes++;
          return send.call(this, data);
        };
      });
      await page.goto(url);
      await page.waitForFunction(() => document.querySelector('#party')?.dataset.pc, {}, { timeout: 10000 });
      await page.keyboard.press('Shift');
      await page.evaluate(() => {
        window.sc = BABYLON.Engine.LastCreatedScene;
        window.eyes = sc.getMeshByName('Hound eyes');
        window.minEye = 1;
        window.wag = 0;
        sc.onBeforeRenderObservable.add(() => {
          minEye = Math.min(minEye, eyes.scaling.y);
          wag = Math.max(wag, Math.abs(sc.getMeshByName('Hound tail').rotation.z));
        });
      });
      return page;
    }
    const observer = await open(false);
    const owner = await open(true);
    if (process.env.SHOTS) {
      await observer.evaluate(() => {
        sc.activeCamera.position.set(0.66, 1.22, -0.72);
        sc.activeCamera.setTarget(new BABYLON.Vector3(-1.95, 1.03, 1.88));
      });
      await observer.waitForTimeout(300);
      await observer.screenshot({ path: '/tmp/seated.jpg' });
    }
    await owner.locator('#vr').click({ timeout: 10000 });
    await owner.waitForTimeout(1000);
    await owner.evaluate(() => {
      sc.activeCamera.rotationQuaternion.set(0, 0, 0, 1);
      sc.activeCamera.position.set(-1.95, 1.6, 1.08);
    });
    await owner.waitForTimeout(600);
    for (const p of [owner, observer])
      await p.evaluate(() => {
        pans.length = 0;
        minEye = 1;
        wag = 0;
      });
    await owner.evaluate(async () => {
      const hand = device.hands.right;
      for (let i = 0; i < 24; i++) {
        hand.setPin({ anchor: 'index-finger-tip', target: [0.13 - (0.26 * i) / 23, 1.39, -0.65] });
        await new Promise(requestAnimationFrame);
      }
    });
    await owner.waitForTimeout(550);
    for (const p of [owner, observer]) {
      const result = await p.evaluate(() => ({
        minEye,
        wag,
        strokes,
        audio: pans.map((p) => [p.panningModel, p.positionX.value, p.positionZ.value]),
      }));
      console.log(p === owner ? 'petter' : 'observer', result);
      assert(result.minEye < 0.35 && result.wag > 0.12);
      assert(p === owner ? result.strokes > 0 : result.strokes === 0);
      assert.equal(result.audio.length, 1);
      assert.equal(result.audio[0][0], 'HRTF');
      assert(Math.hypot(...result.audio[0].slice(1)) > 0.2);
    }
    await observer.waitForFunction(() => eyes.scaling.y > 0.97, null, { timeout: 5000 });
    await owner.evaluate(() => device.hands.right.setPin(null));
    await observer.waitForFunction(() => sc.getMeshByName('Hound body').position.y < -0.54, null, {
      timeout: 5000,
    });
    await observer.waitForTimeout(450);
    if (process.env.SHOTS) await observer.screenshot({ path: '/tmp/standing.jpg' });
    await owner.evaluate(async () => {
      const p = sc.activeCamera.position;
      for (let i = 0; i < 36; i++) {
        p.x = -1.95 + (1.95 * (i + 1)) / 36;
        p.z = 1.08;
        await new Promise((r) => setTimeout(r, 28));
      }
    });
    const advance = async (n) =>
      owner.evaluate(async (n) => {
        for (let i = 0; i < n; i++) {
          sc.activeCamera.position.z += 0.055;
          await new Promise((r) => setTimeout(r, 28));
        }
      }, n);
    await advance(134);
    const pos = (page) =>
      page.evaluate(() =>
        sc.meshes.find((m) => m.name === 'Hound body' && m.isEnabled())?.position.asArray(),
      );
    if (process.env.SHOTS) await observer.screenshot({ path: '/tmp/stairs.jpg' });
    const upper = await pos(observer);
    console.log('On stairs', upper, await pos(owner));
    assert(upper[2] > 5 && upper[1] > -0.45);
    await advance(70);
    await owner.waitForFunction(() => document.title !== 'Babel · Dog', null, { timeout: 6000 });
    await owner.waitForTimeout(650);
    console.log('Arrived', await owner.title(), await pos(owner), await pos(observer));
    assert.ok(await pos(owner));
    assert.equal(await pos(observer), undefined);
    await owner.close();
    await observer.waitForFunction(() => sc.getMeshByName('Hound body').isEnabled(), null, { timeout: 5000 });
    assert.deepEqual(errors, []);
  } finally {
    sockets.forEach((s) => s.close());
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
