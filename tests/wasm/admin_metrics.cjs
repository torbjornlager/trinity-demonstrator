'use strict';
// SWI_NODE_ROOT=/path/to/swi-prolog-node node tests/wasm/admin_metrics.cjs
const assert = require('node:assert/strict');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {createInterface} = require('node:readline');
const {chromium} = require('playwright');

async function main() {
  assert(process.env.ADMIN_TEST_ORIGIN || process.env.SWI_NODE_ROOT);
  const goal = [
    'use_module(prolog/web_prolog/node)', 'use_module(library(socket))',
    'tcp_socket(S)', 'tcp_bind(S,ip(127,0,0,1):Port)', 'tcp_listen(S,128)',
    'node(Port,[tcp_socket(S),profile(actor),sandbox(blacklist),auth(open)])',
    'writeln(Port)', 'flush_output', 'read(_)'].join(',');
  const child = process.env.ADMIN_TEST_ORIGIN ? null : spawn('swipl', ['-q','-f','none','-g',goal,'-t','halt'], {
    cwd: process.env.SWI_NODE_ROOT, stdio: ['pipe','pipe','inherit'],
    env: {PATH: process.env.PATH, WP_ASSET_ROOT: path.resolve(__dirname, '../..')}
  });
  let browser;
  try {
    let origin = process.env.ADMIN_TEST_ORIGIN;
    if (child) {
      const lines = createInterface({input: child.stdout})[Symbol.asyncIterator]();
      const port = Number((await lines.next()).value);
      assert(port > 0);
      origin = 'http://127.0.0.1:' + port;
    }
    browser = await chromium.launch({channel:'chrome'});
    const page = await browser.newPage({viewport:{width:1280,height:960}});
    page.setDefaultTimeout(9000);
    const errors = [];
    let requests = 0, mode = 'live';
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin || url.pathname === '/metrics') {
        errors.push('Unexpected request ' + url.pathname);
        return route.abort();
      }
      if (url.pathname !== '/admin/metrics') return route.continue();
      requests++;
      if (mode === 'live') return route.continue();
      if (mode === 'partial') return route.fulfill({body:'web_prolog_threads 12\nweb_prolog_uptime_seconds 0\n'});
      return route.fulfill({status:mode, body:''});
    });
    await page.goto(origin+'/admin');
    assert.equal(requests, 0);
    const tab = name => page.click('[data-tab="'+name+'"]');
    const cards = page.locator('#metricsGrid .metric');
    const status = page.locator('#metricsStatus');
    await tab('runtime');
    await cards.first().waitFor();
    assert.equal(await cards.count(),12);
    assert.equal(await cards.locator('svg[role=img][aria-label]').count(),12);
    assert.deepEqual(await page.locator('.metric-group-title').allTextContents(),
      ['Process resources','Traffic and sessions','Actor tracing']);
    assert.equal(await cards.locator('.metric-time').count(),12);
    await page.setViewportSize({width:390,height:844});
    assert.equal(await cards.evaluateAll(nodes => nodes.every(node => {
      const box = node.getBoundingClientRect();
      return box.left >= 0 && box.right <= innerWidth;
    })),true);
    await page.setViewportSize({width:1280,height:960});
    const traces = page.locator('[data-metric^=trace_] b');
    assert.deepEqual(await traces.allTextContents(), ['0','0','0','0']);
    await page.evaluate(() => {
      const ws = window.testSocket = new WebSocket('ws://' + location.host + '/ws');
      ws.onopen = () => ws.send(JSON.stringify({
        command:'toplevel_spawn', options:'[session(true)]', session_actor_events:true
      }));
    });
    assert.match(await page.locator('[data-metric=process_resident_bytes] b').innerText(),/MiB|—/);
    await page.waitForFunction(()=>document.querySelector('#metricsStatus').textContent.includes('2 samples'));
    assert.equal(requests,2);
    assert.ok(await page.locator('#metricsGrid path[d*="L"]').count() >= 11);
    assert.deepEqual(await traces.allTextContents(), ['1','1','0','0']);
    await page.evaluate(() => window.testSocket.close());
    await page.waitForFunction(()=>document.querySelector('#metricsStatus').textContent.includes('3 samples'));
    assert.deepEqual(await traces.allTextContents(), ['0','0','0','0']);
    if (process.env.ADMIN_SCREENSHOT) await page.locator('#metricsPanel').screenshot({path:process.env.ADMIN_SCREENSHOT});
    await page.uncheck('#metricsAuto');
    await page.waitForTimeout(5300);
    assert.equal(requests,3);
    const refresh = () => page.click('#refreshRuntimeButton');
    await page.evaluate(() => {
      const now = Date.now.bind(Date);
      Date.now = () => now() + 16 * 60000;
    });
    await refresh();
    await page.waitForFunction(()=>document.querySelector('#metricsStatus').textContent.endsWith('1 sample'));
    mode = 503;
    await refresh();
    await page.waitForFunction(()=>document.querySelector('#metricsStatus').textContent.includes('Last sample'));
    assert.equal(await cards.count(),12);
    assert.equal(await page.locator('#metricsPanel').evaluate(n=>n.classList.contains('is-stale')),true);
    mode = 'partial';
    await refresh();
    await page.waitForFunction(()=>document.querySelector('[data-metric=threads] b').textContent==='12');
    assert.equal(await page.locator('[data-metric=trace_forwarded] b').innerText(),'—');
    assert.match(await status.innerText(),/1 sample$/);
    assert.equal(await page.locator('#metricsPanel').evaluate(n=>n.classList.contains('is-stale')),false);
    mode = 403;
    await refresh();
    await page.waitForFunction(()=>document.querySelector('#metricsStatus').textContent.includes('access required'));
    assert.equal(await cards.count(),0);
    mode = 'live';
    await page.check('#metricsAuto');
    await cards.first().waitFor();
    await tab('overview');
    const count = requests;
    await page.waitForTimeout(5300);
    assert.equal(requests,count);
    assert.deepEqual(errors,[]);
    console.log('PASS local admin metrics, charts, refresh, pause, recovery and access denial');
  } finally {
    if (browser) await browser.close();
    if (child) child.kill();
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
