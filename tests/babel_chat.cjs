const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const path = require('node:path');
(async () => {
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  });
  const errors = [];
  try {
    async function open(url) {
      const p = await browser.newPage({ viewport: { width: 960, height: 600 } });
      p.on('pageerror', (e) => {
        errors.push(e.message);
        console.log(e.message);
      });
      p.on('console', (m) => {
        if (['error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 120));
      });
      if (process.env.PREVIEW)
        await p.route(/gallery\/(game|atlas|together|microphone|conversation)\.js$/, (r) =>
          r.fulfill({
            path: path.resolve(__dirname, '../web/babel/gallery', r.request().url().split('/').pop()),
          }),
        );
      await p.addInitScript(() => {
        window.pans = [];
        window.received = 0;
        window.sent = 0;
        window.peak = 0;
        const pan = AudioContext.prototype.createPanner;
        AudioContext.prototype.createPanner = function () {
          const p = pan.call(this);
          pans.push(p);
          return p;
        };
        const start = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function (...args) {
          if (this.buffer?.sampleRate === 16000 && this.buffer?.length === 640) {
            received++;
            for (const f of this.buffer.getChannelData(0)) peak = Math.max(peak, Math.abs(f));
          }
          return start.apply(this, args);
        };
        const send = WebSocket.prototype.send;
        WebSocket.prototype.send = function (data) {
          if (data instanceof ArrayBuffer) sent++;
          return send.call(this, data);
        };
        const gum = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia = async (opts) => (window.capture = await gum(opts));
      });
      await p.goto(url);
      await p.locator('#loading').waitFor({ state: 'hidden', timeout: 15000 });
      await p.evaluate(() => {
        window.cam = BABYLON.Engine.LastCreatedScene.activeCamera;
      });
      await p.keyboard.press('Shift');
      assert.equal(await p.evaluate(() => !!window.capture), false);
      return p;
    }
    const a = await open('https://n4.elfenbenstornet.se/babel/gallery/?together');
    await a.getByText(/Waiting for friends/).waitFor({ timeout: 8000 });
    const b = await open(a.url());
    await a.getByText(/1 here/).waitFor({ timeout: 9000 });
    await b.evaluate(() => (cam.position.x = 1.2));
    await b.locator('#microphone').click();
    await b
      .getByText('Mute mic', { exact: true })
      .waitFor({ timeout: 8000 })
      .catch(async (e) => {
        console.log(await b.locator('#party').textContent());
        throw e;
      });
    await a.waitForFunction(() => received > 12 && peak > 0.0001, null, { timeout: 8500 });
    const stats = () =>
      a.evaluate(() => {
        const p = pans.find((p) => p.refDistance === 1.6);
        return [received, peak, p.panningModel, p.positionX.value, p.positionZ.value];
      });
    const before = await stats();
    console.log(before);
    assert.ok(before[2] === 'HRTF' && before[3] > 0.8 && before[4] < -2);
    await a.evaluate(() => (cam.rotation.y = Math.PI));
    await a.waitForTimeout(500);
    const turned = await stats();
    console.log(turned);
    assert.ok(turned[3] < -0.8 && turned[4] > 2);
    await b.evaluate(() => (cam.position.z = -0.42));
    await a.waitForFunction(() => Math.abs(pans.find((p) => p.refDistance === 1.6).positionZ.value) < 1.5);
    assert.equal(await a.evaluate(() => pans.find((p) => p.refDistance === 1.6).distanceModel), 'inverse');
    await a.locator('#settings').click();
    const map = a.locator('dialog[aria-label^="Babel settings"] canvas');
    const rect = await map.boundingBox();
    await a.mouse.click(rect.x + (rect.width * 830) / 1440, rect.y + (rect.height * 842) / 1080);
    await a.waitForFunction(() => document.querySelector('#microphone').textContent === 'Mute mic', null, {
      timeout: 5000,
    });
    await a.mouse.click(rect.x + (rect.width * 1300) / 1440, rect.y + (rect.height * 98) / 1080);

    await b.waitForFunction(() => received > 6, null, { timeout: 6000 });
    await b.getByText('Mute mic', { exact: true }).click();
    assert.equal(await b.evaluate(() => capture.getAudioTracks()[0].readyState), 'ended');
    await a.waitForTimeout(800);
    const count = await a.evaluate(() => received);
    await a.waitForTimeout(500);
    assert.equal(await a.evaluate(() => received), count);
    await a.locator('#sound').click();
    assert.equal(await a.evaluate(() => capture.getAudioTracks()[0].readyState), 'ended');
    await b.evaluate(() => {
      navigator.mediaDevices.getUserMedia = async () => {
        throw new DOMException('Denied', 'NotAllowedError');
      };
    });
    await b.locator('#microphone').click();
    await b.getByText('Mic blocked · Retry', { exact: true }).waitFor({ timeout: 4000 });
    assert.deepEqual(errors, []);
    console.log('Bidirectional voice, spatial rotation, mute and track release passed');
  } finally {
    await browser.close();
  }
})();
