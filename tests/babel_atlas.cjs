// With Playwright and Chrome installed, pass a local or public atlas URL.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://127.0.0.1:8894/babel/atlas/';
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    const p = await b.newPage({ viewport: { width: 1180, height: 820 }, hasTouch: true });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    p.setDefaultTimeout(15000);
    await p.goto(url);
    const el = (s) => p.locator(s);
    await el('.level').first().waitFor();
    assert.equal(await el('.level').count(), 19);
    for (let i = 0; i < 19; i++) {
      await el('.level').nth(i).click();
      assert.equal(new URL(p.url()).searchParams.get('level'), String(i));
      await p.evaluate(() => new Promise(requestAnimationFrame));
    }
    await el('#tower').click();
    await el('#map').tap({ position: { x: 433, y: 380 } });
    assert(new URL(p.url()).searchParams.has('level'));
    await el('#home').tap();
    assert.match(await el('#detail').innerText(), /Domestic animal/);
    assert.match(await el('#detail').innerText(), /◇\s+Pup/);
    await el('#detail').getByText('Dog', { exact: true }).click();
    assert.equal(new URL(p.url()).searchParams.get('room'), '102084071');
    await el('#back').click();
    assert.equal(new URL(p.url()).searchParams.get('room'), '101322604');
    await el('#detail .row').filter({ hasText: '✧' }).first().click();
    assert.match(await el('#detail').innerText(), /inexperienced/);
    await el('#forward')
      .isDisabled()
      .then((v) => assert(v));
    await el('#query').fill('bass');
    assert((await el('#results button').count()) >= 8);
    await el('#query').fill('100001740');
    await el('#query').press('Enter');
    assert.equal(await el('h2').textContent(), 'Entity');
    await p.reload();
    await el('h2').waitFor();
    assert.equal(await el('h2').textContent(), 'Entity');
    await p.setViewportSize({ width: 820, height: 1180 });
    await el('#home').tap();
    await el('#fit').tap();
    const a = await el('#map').boundingBox();
    const pos = { x: a.x + a.width / 2, y: a.y + a.height / 2 };
    const session = await p.context().newCDPSession(p);
    const pinch = (type, k) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: k
          ? [
              { x: pos.x - k, y: pos.y },
              { x: pos.x + k, y: pos.y },
            ]
          : [],
      });
    const before = await el('#map').screenshot();
    await pinch('touchStart', 22);
    for (let k = 30; k <= 100; k += 10) await pinch('touchMove', k);
    await pinch('touchEnd', 0);
    assert(!before.equals(await el('#map').screenshot()));
    await el('#tower').tap();
    await p.setViewportSize({ width: 390, height: 844 });
    await el('#home').tap();
    await el('#expand').tap();
    assert.equal(await el('h2').textContent(), 'Puppy');
    await el('#query').fill('dog');
    await el('#results button').first().tap();
    assert.deepEqual(errors, []);
    console.log(
      '19 floors, touch, pinch, search, stairs, secondary links, ambiguity, history and deep link passed',
    );
  } finally {
    await b.close();
  }
})();
