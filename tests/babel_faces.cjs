const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const path = require('node:path');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const errors = [];
  try {
    async function open(url) {
      const p = await browser.newPage({ viewport: { width: 960, height: 600 } });
      p.on('pageerror', (e) => {
        errors.push(e.message);
        console.log(e.message);
      });
      if (process.env.PREVIEW)
        await p.route(/gallery\/(game|visitor|expression|together|lift|conversation)\.js$/, (r) =>
          r.fulfill({
            path: path.resolve(__dirname, '../web/babel/gallery', r.request().url().split('/').pop()),
          }),
        );
      await p.addInitScript(() => {
        navigator.mediaDevices.getUserMedia = async () => {
          const ac = new AudioContext(),
            osc = ac.createOscillator(),
            dest = ac.createMediaStreamDestination();
          window.volume = ac.createGain();
          volume.gain.value = 0.18;
          osc.connect(volume).connect(dest);
          osc.start();
          await ac.resume();
          return dest.stream;
        };
      });
      await p.goto(url);
      await p.locator('#loading').waitFor({ state: 'hidden', timeout: 15000 });
      await p.evaluate(() => {
        window.sc = BABYLON.Engine.LastCreatedScene;
        window.cam = sc.activeCamera;
      });
      await p.keyboard.press('Shift');
      return p;
    }
    const a = await open('https://n4.elfenbenstornet.se/babel/gallery/?together');
    await a.getByText(/Waiting for friends/).waitFor({ timeout: 9000 });
    const b = await open(a.url());
    await b.getByText(/You: Ember/).waitFor();
    const c = await open(a.url());
    await c.getByText(/You: Iris/).waitFor();
    await a.getByText(/2 here/).waitFor();
    await a.evaluate(() => {
      cam.position.set(0, 1.59, -1.45);
      cam.rotation.x = 0;
      window.guest = (name) => sc.getNodeByName('Guest ' + name);
      window.jaw = () =>
        guest('Ember')
          .getChildMeshes()
          .find((m) => m.name === 'Speaking mouth').scaling.y;
      window.turn = () =>
        guest('Iris')
          .getChildTransformNodes()
          .find((n) => n.name === 'Visitor head').rotation.y;
    });
    await b.evaluate(() => {
      cam.position.set(-0.56, 1.59, 0);
      cam.rotation.set(0, Math.PI, 0);
    });
    await c.evaluate(() => {
      cam.position.set(0.56, 1.59, 0.05);
      cam.rotation.set(0, Math.PI, 0);
    });
    await b.locator('#microphone').click();
    await a.waitForFunction(() => jaw() > 0.65 && turn() > 0.75, null, { timeout: 9500 });
    if (process.env.PREVIEW) await a.screenshot({ path: 'speaking.png' });
    console.log('Talking', await a.evaluate(() => [jaw(), turn()]));
    await b.evaluate(() => (volume.gain.value = 0.03));
    await a.waitForFunction(() => jaw() > 0.1 && jaw() < 0.42 && turn() > 0.7, null, { timeout: 5000 });
    await b.evaluate(() => (volume.gain.value = 0));
    await a.waitForFunction(() => jaw() === 0 && Math.abs(turn()) < 0.06, null, { timeout: 6500 });
    await b.evaluate(() => (volume.gain.value = 0.19));
    await a.waitForFunction(() => jaw() > 0.65 && turn() > 0.75, null, { timeout: 6500 });
    await b.locator('#microphone').click();
    await a.waitForFunction(() => jaw() === 0 && Math.abs(turn()) < 0.06, null, { timeout: 6500 });
    await c.locator('#microphone').click();
    await a.waitForFunction(
      () =>
        guest('Ember')
          .getChildTransformNodes()
          .find((n) => n.name === 'Visitor head').rotation.y < -0.65 && jaw() === 0,
      null,
      { timeout: 7500 },
    );
    await c.locator('#room').click();
    await c.getByText('Call elevator').click();
    await c.waitForFunction(
      () =>
        sc
          .getNodeByName('Visitor reflection')
          ?.getChildMeshes()
          .find((m) => m.name === 'Speaking mouth').scaling.y > 0.55,
      null,
      { timeout: 9500 },
    );
    await c.locator('#microphone').click();
    await c.waitForFunction(
      () =>
        sc
          .getNodeByName('Visitor reflection')
          .getChildMeshes()
          .find((m) => m.name === 'Speaking mouth').scaling.y === 0,
      null,
      { timeout: 4500 },
    );
    console.log('Speaker change and mirror passed');
    assert.deepEqual(errors, []);
    console.log('Speech, soft speech, silence and mute passed');
  } finally {
    await browser.close();
  }
})();
