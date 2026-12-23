// NODE_PATH=<directory with playwright-core> node tests/babel.cjs http://127.0.0.1:18871/babel/
const { chromium, webkit } = require('playwright-core');
const assert = require('node:assert/strict');

async function run(touch) {
  const size = touch ? { width: 1024, height: 768 } : { width: 1280, height: 800 };
  const browser = await (touch ? webkit : chromium).launch(touch ? {} : { channel: 'chrome' });
  try {
    const page = await browser.newPage({
      viewport: size,
      hasTouch: touch,
      isMobile: touch,
      deviceScaleFactor: touch ? 2 : 1,
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push([r.status(), r.url()]);
    });
    page.setDefaultTimeout(8000);
    await page.goto(process.argv[2]);
    await page.locator('#loading').waitFor({ state: 'hidden', timeout: 20000 });
    const check = async (name) =>
      page.waitForFunction((title) => document.title === 'Babel · ' + title, name);
    const visit = async (x, y, room) => {
      const px = size.width / 2 + x * size.height,
        py = y * size.height;
      if (touch) await page.touchscreen.tap(px, py);
      else await page.mouse.click(px, py);
      await check(room);
      console.log(touch ? 'Touch' : 'Mouse', room);
    };
    await check('Puppy');
    await visit(0, 0.5, 'Dog');
    await visit(0.5, 0.5, 'Corgi');
    await visit(0, 0.5, 'Dog');
    await visit(0, 0.5, 'Lift');
    await visit(0, 0.59, 'Hot dog');
    await visit(0.52, 0.5, 'Lift');
    await visit(0, 0.42, 'Dog');
    await visit(0, 0.5, 'Lift');
    await visit(0, 0.42, 'Andiron');
    await visit(0, 0.39, 'Andiron');
    await page.getByText('Rubbing collected', { exact: true }).waitFor();
    await visit(0.52, 0.5, 'Lift');
    await visit(0, 0.42, 'Dog');
    await visit(-0.5, 0.5, 'Puppy');
    await page.locator('#replay').click();
    await page.locator('#replay').waitFor({ state: 'hidden' });
    await page.locator('#room').click();
    await page.getByRole('button', { name: '↑  Dog' }).click();
    await check('Dog');
    for (const name of ['Canine', 'Domestic animal']) {
      await page.locator('#room').click();
      await page.getByRole('button', { name: '↑  ' + name }).click();
      await check(name);
      await visit(0, 0.5, 'Dog');
    }
    await page.locator('#again').click();
    await page.locator('#options button').first().click();
    await check('Puppy');
    if (touch) {
      await page.setViewportSize({ width: 768, height: 1024 });
      await page.touchscreen.tap(384, 512);
      await check('Dog');
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
(async () => {
  await run(true);
  await run(false);
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
