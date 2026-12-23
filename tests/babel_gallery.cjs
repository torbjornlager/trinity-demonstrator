const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 624 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      window.impacts = 0;
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        window.impacts++;
        return start.apply(this, args);
      };
    });
    await page.goto(process.argv[2] || 'http://127.0.0.1:18871/babel/gallery/?tour');
    await page.locator('#loading').waitFor({ state: 'hidden' });
    await page.keyboard.down('w');
    await page.waitForFunction(() => window.impacts >= 2);
    await page.keyboard.up('w');
    await page.locator('#sound').click();
    const count = await page.evaluate(() => window.impacts);
    // Fast-forward the actual movement loop with fixed 50ms updates between rendered frames.
    const visits = await page.evaluate(() => {
      const scene = BABYLON.Engine.LastCreatedScene,
        engine = scene.getEngine();
      const render = scene.render,
        delta = engine.getDeltaTime;
      const frame = engine.activeRenderLoops[0],
        p = scene.activeCamera.position;
      const visits = [];
      function walk(code, axis, until) {
        const key = (type) => window.dispatchEvent(new KeyboardEvent(type, { code }));
        key('keydown');
        for (let i = 0; i < 1600 && Math.abs(p[axis] - until) > 0.06; i++) frame();
        key('keyup');
        if (Math.abs(p[axis] - until) > 0.06) throw Error('Blocked at ' + p);
        visits.push([document.title.split(' · ')[1], +p.y.toFixed(2)]);
      }
      try {
        scene.render = () => {};
        engine.getDeltaTime = () => 50;
        for (let i = 1; i <= 15; i++) walk('KeyW', 'z', 14 * i);
        for (let i = 14; i >= 1; i--) walk('KeyS', 'z', 14 * i);
        walk('KeyA', 'x', -14);
        walk('KeyS', 'z', 13);
      } finally {
        scene.render = render;
        engine.getDeltaTime = delta;
      }
      return visits;
    });
    console.log(visits);
    const names = [
      'Puppy',
      'Dog',
      'Domestic animal',
      'Animal',
      'Organism',
      'Living thing',
      'Whole',
      'Object',
      'Physical entity',
      'Entity',
      'Abstraction',
      'Communication',
      'Expressive style',
      'Music genre',
      'Popular music',
      'Jazz',
    ];
    for (let i = 0; i < 29; i++) {
      const n = 15 - Math.abs(14 - i);
      assert.deepEqual(visits[i], [names[n], +(1.59 + Math.min(n, 18 - n) * 1.92).toFixed(2)]);
    }
    assert.equal(await page.evaluate(() => window.impacts), count);
    await page.mouse.click(480, 240);
    await page.getByText('Rubbing collected', { exact: true }).waitFor({ timeout: 4000 });
    await page.evaluate(() => {
      const scene = BABYLON.Engine.LastCreatedScene,
        engine = scene.getEngine();
      const render = scene.render,
        delta = engine.getDeltaTime;
      try {
        scene.render = () => {};
        engine.getDeltaTime = () => 50;
        for (const [code, frames] of [
          ['KeyW', 10],
          ['KeyD', 140],
          ['KeyS', 130],
        ]) {
          window.dispatchEvent(new KeyboardEvent('keydown', { code }));
          for (let n = 0; n < frames; n++) engine.activeRenderLoops[0]();
          window.dispatchEvent(new KeyboardEvent('keyup', { code }));
        }
      } finally {
        scene.render = render;
        engine.getDeltaTime = delta;
      }
    });
    await page.getByText('Riddle solved', { exact: true }).waitFor({ timeout: 4000 });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();
