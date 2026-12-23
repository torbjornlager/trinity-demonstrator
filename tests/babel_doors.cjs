const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const url = process.argv[2] || 'https://n4.elfenbenstornet.se/babel/gallery/';
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const p = await browser.newPage({ viewport: { width: 1100, height: 750 } });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.addInitScript(() => {
      window.doors = [];
      window.spatial = [];
      const create = AudioContext.prototype.createPanner;
      AudioContext.prototype.createPanner = function () {
        const panner = create.call(this);
        spatial.push(panner);
        return panner;
      };
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (Math.abs(this.buffer.duration - 1.7) < 0.001)
          doors.push(this.buffer.getChannelData(0).some((x) => Math.abs(x) > 0.01));
        return start.apply(this, args);
      };
    });
    let fail = true,
      release;
    const gate = new Promise((resolve) => (release = resolve));
    await p.route('**/babel/api/**', async (r) => {
      if (r.request().url().includes('room/102084071')) {
        if (fail) return r.fulfill({ status: 503, body: 'Unavailable' });
        await gate;
      }
      // Exercise dog audio and door motion together on a level test corridor.
      // The real Puppy–Dog flight is open and covered by babel_stairs.cjs.
      if (/room\/(101322604|102084071)/.test(r.request().url())) {
        const response = await p.request.get(r.request().url().replace('http://127.0.0.1:18871', 'https://n4.elfenbenstornet.se'));
        const room = await response.json();
        const target = room.synset_id === 101322604 ? 102084071 : 101322604;
        if (room.synset_id === 101322604) room.exits = [
          {name:'dog',target,relation:'sense'}, {name:'puppy',target:110493835,relation:'sense'}
        ];
        else room.exits = room.exits.map(e => e.target === target ? {...e,relation:'sense'} : e);
        return r.fulfill({json: room});
      }
      await r.fulfill({
        response: await p.request.get(
          r.request().url().replace('http://127.0.0.1:18871', 'https://n4.elfenbenstornet.se'),
        ),
      });
    });
    await p.goto(url);
    await p.locator('#loading').waitFor({ state: 'hidden' });
    const click = () => p.mouse.click(550, 210);
    await click();
    await p.waitForFunction(() => document.querySelector('#hint').textContent.includes('unavailable'));
    const angle = () => p.evaluate(() => BABYLON.Engine.LastCreatedScene.getMeshByName('Door 0').rotation.y);
    await p.waitForTimeout(450);
    assert.equal(await angle(), 0);
    assert.equal(await p.title(), 'Babel · Puppy');
    fail = false;
    await p.evaluate(() => (BABYLON.Engine.LastCreatedScene.activeCamera.position.z = -1.68));
    await click();
    await p.waitForTimeout(700);
    assert.equal(await angle(), 0);
    release();
    await p.waitForFunction(() => BABYLON.Engine.LastCreatedScene.getMeshByName('Door 0').rotation.y < -0.3);
    const before = await p.evaluate(() => {
      const sc = BABYLON.Engine.LastCreatedScene,
        head = sc.getMeshByName('Hound head');
      window.previewHead = head;
      return [head.isVisible, head.position.z, sc.activeCamera.position.z];
    });
    assert.ok(before[0] && before[1] > 18 && before[2] < 1);
    await p.waitForFunction(() => document.querySelector('#hint').textContent.startsWith('Walk through'));
    assert.equal(await p.title(), 'Babel · Puppy');
    assert.deepEqual(await p.evaluate(() => doors), [true]);
    await p.evaluate(() => {
      const c = BABYLON.Engine.LastCreatedScene.activeCamera;
      c.position.set(0.19, 1.59, 16.22);
      c.rotation.y = 0.04;
    });
    await p.waitForTimeout(200);
    assert.equal(await p.title(), 'Babel · Puppy');
    await p.keyboard.down('w');
    await p.waitForFunction(() => document.title === 'Babel · Dog');
    await p.keyboard.up('w');
    const after = await p.evaluate(() => {
      const sc = BABYLON.Engine.LastCreatedScene,
        c = sc.activeCamera;
      return [sc.getMeshByName('Hound head') === window.previewHead, ...c.position.asArray(), c.rotation.y];
    });
    assert.ok(
      after[0] &&
        Math.abs(after[1] - 0.19) < 0.04 &&
        Math.abs(after[2] - 1.59) < 0.01 &&
        after[3] < -3.5 &&
        after[4] === 0.04,
      JSON.stringify(after),
    );
    const bark = await p.evaluate(() =>
      spatial
        .filter((p) => p.refDistance === 2)
        .map((p) => [p.panningModel, p.positionX.value, p.positionZ.value]),
    );
    assert.ok(
      bark.length === 1 && bark[0][0] === 'HRTF' && bark[0][1] < -1 && bark[0][2] < -10,
      JSON.stringify(bark),
    );
    // Turn back from clear of the leaf and check the original door.
    await p.evaluate(() => {
      const sc = BABYLON.Engine.LastCreatedScene;
      window.leaf = sc.meshes.find((m) => m.name === 'Door 0' && m.position.z < 0);
      sc.activeCamera.position.set(0, 1.59, -1.3);
      sc.activeCamera.rotation.set(0.19, Math.PI, 0);
    });
    await p.waitForTimeout(5000);
    assert.ok(await p.evaluate(() => leaf.isVisible && leaf.rotation.y < -1.7));
    await p.waitForFunction(() => leaf.rotation.y > -1.4 && leaf.rotation.y < -0.3);
    const front = await p.evaluate(() => {
      const pan = spatial.at(-1);
      BABYLON.Engine.LastCreatedScene.activeCamera.rotation.set(0, 0, 0);
      return [pan.panningModel, pan.positionX.value, pan.positionZ.value];
    });
    assert.ok(front[0] === 'HRTF' && front[1] > 0 && front[2] < 0, JSON.stringify(front));
    await p.waitForFunction(
      () => spatial.at(-1).positionX.value < 0 && spatial.at(-1).positionZ.value > 0,
      null,
      { timeout: 950 },
    );
    // Step into the swing path before the latch can engage.
    await p.evaluate(() => (BABYLON.Engine.LastCreatedScene.activeCamera.position.z = -3.7));
    await p.waitForFunction(() => leaf.rotation.y < -1.72);
    assert.equal(await p.evaluate(() => spatial.length), 3);
    await p.evaluate(() => (BABYLON.Engine.LastCreatedScene.activeCamera.position.z = -1.3));
    await p.waitForFunction(() => leaf.rotation.y === 0);
    await p.waitForTimeout(100);
    assert.ok(
      await p.evaluate(
        () =>
          spatial.length === 5 && spatial.at(-1).positionX.value > 0 && spatial.at(-1).positionZ.value > 0,
      ),
    );
    await p.evaluate(() => (BABYLON.Engine.LastCreatedScene.activeCamera.rotation.y = Math.PI));
    await p.keyboard.down('w');
    await p.waitForFunction(() => leaf.rotation.y < -1.6);
    await p.waitForFunction(() => document.title === 'Babel · Puppy');
    await p.keyboard.up('w');
    assert.deepEqual(errors, []);
    console.log(
      'Door retry, hinge motion, slow loading, audio, dog visibility, delayed closing and return passed.',
    );
  } finally {
    await browser.close();
  }
})();
