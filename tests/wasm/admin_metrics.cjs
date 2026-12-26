'use strict';
// SWI_NODE_ROOT=/path/to/swi-prolog-node node tests/wasm/admin_metrics.cjs
const assert = require('node:assert/strict');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {createInterface} = require('node:readline');
const {chromium} = require('playwright');

async function checkHistoryAndTheme(browser, origin) {
  const page = await browser.newPage({viewport:{width:1440,height:1100}});
  const faults = [];
  page.on('pageerror', error => faults.push(error.message));
  const start = Date.UTC(2026,11,20,12);
  await page.addInitScript(time => { window.testNow=time; Date.now=()=>window.testNow; }, start);
  let fixture = {threads:8, uptime:1000, requests:100, memory:32*1048576};
  let requests = 0;
  await page.route('**/admin/metrics', route => {
    requests++;
    const values = {actors_live:7,actors_reserved:1,limit_max_actors:10,
      cache_entries:12,limit_cache_entries:10,log_bytes:1048576,limit_log_bytes:0,
      threads:fixture.threads,uptime_seconds:fixture.uptime,requests_total:fixture.requests,
      errors_total:2,active_sessions:1,active_ws_connections:2,active_ws_actors:1,recent_errors:0,
      trace_subscriptions:2,trace_actor_memberships:3,trace_forwarded:1,trace_remote_children:0};
    if (fixture.memory !== undefined) values.process_resident_bytes=fixture.memory;
    return route.fulfill({body:Object.entries(values).map(([k,v])=>'web_prolog_'+k+' '+v).join('\n')+'\n'});
  });
  await page.goto(origin+'/admin#runtime');
  const cards=page.locator('#metricsGrid .metric');
  await cards.first().waitFor();
  await page.uncheck('#metricsAuto');
  const sample=async (minutes, values) => {
    fixture={...fixture,...values};
    await page.evaluate(time=>window.testNow=time,start+minutes*60000);
    await page.click('#refreshRuntimeButton');
    await page.waitForFunction(n=>document.querySelector('[data-metric=threads] b').textContent===String(n),fixture.threads);
  };
  const meters=page.locator('#resourceUsage .runtime-usage');
  assert.match(await meters.nth(0).innerText(),/8 \/ 10[\s\S]*80% used · 7 live · 1 pending/);
  assert.match(await meters.nth(1).innerText(),/120% used/);
  assert.equal(await meters.nth(1).locator('.usage-track div').evaluate(el=>el.style.width),'100%');
  assert.match(await meters.nth(2).innerText(),/1 MiB · Rotation off/);
  await sample(2,{threads:10,requests:160,memory:35*1048576,uptime:1120});
  await sample(3,{threads:12,requests:190,memory:34*1048576,uptime:1180});
  assert.match(await page.locator('#metricsStatus').innerText(),/3 samples$/);
  assert.match(await page.locator('[data-metric=requests_total] .metric-context').innerText(),/\+90 in view/);
  assert.equal(await page.locator('[data-metric=requests_total] .metric-kind').innerText(),'Counter');
  const calls=requests;
  await page.selectOption('#metricsWindow','1');
  assert.match(await page.locator('#metricsStatus').innerText(),/2 samples$/);
  assert.match(await page.locator('[data-metric=requests_total] .metric-context').innerText(),/\+30 in view/);
  assert.equal(requests,calls,'Changing the view must not fetch or refresh operator lists');
  const chart=page.locator('[data-metric=threads] .metric-chart');
  await chart.focus();await chart.press('Home');
  assert.equal(await chart.getAttribute('aria-valuenow'),'0');
  assert.match(await chart.getAttribute('aria-valuetext'),/: 10$/);
  await chart.press('ArrowRight');
  assert.equal(await chart.getAttribute('aria-valuenow'),'1');
  assert.match(await chart.getAttribute('aria-valuetext'),/: 12$/);
  const memory=page.locator('[data-metric=process_resident_bytes] .metric-chart');
  await memory.hover({position:{x:4,y:20}});
  assert.match(await page.locator('[data-metric=process_resident_bytes] .metric-reading').innerText(),/35\.0 MiB/);
  await sample(3.1,{threads:14,requests:200,memory:undefined,uptime:1186});
  assert.equal(await page.locator('[data-metric=process_resident_bytes] b').innerText(),'—');
  await sample(3.2,{threads:1,requests:0,memory:30*1048576,uptime:1});
  assert.match(await page.locator('#metricsStatus').innerText(),/Node restarted; history reset.*1 sample$/);
  await sample(3.1,{threads:2,uptime:2});
  assert.match(await page.locator('#metricsStatus').innerText(),/Clock changed; history reset.*1 sample$/);
  await page.click('#metricsClear');
  assert.equal(await cards.count(),0);
  assert.equal(await page.locator('#metricsClear').isDisabled(),true);
  assert.match(await page.locator('#metricsStatus').innerText(),/Paused.*No samples yet/);
  await page.click('#refreshRuntimeButton');await cards.first().waitFor();
  assert.match(await page.locator('#metricsStatus').innerText(),/1 sample$/);

  await sample(3.3,{threads:6,requests:25,memory:33*1048576,uptime:7});
  await sample(3.4,{threads:9,requests:60,memory:31*1048576,uptime:13});
  assert.equal(await page.locator('[data-metric=threads] svg circle').count(),3,'Isolated samples on each side of a polling gap remain visible');

  // Compare rendered Admin tokens with Studio's actual stylesheet stack.
  const reference=await browser.newPage();
  await reference.route(origin+'/theme-reference', route => route.fulfill({contentType:'text/html',body:
    '<!doctype html><html><head>'+['studio-fonts','studio','chart','sxml-studio','studio-chrome','studio-theme','wp-studio']
      .map(name=>'<link rel="stylesheet" href="/vendor/studio/css/'+name+'.css">').join('')+'</head><body></body></html>'}));
  await reference.goto(origin+'/theme-reference');
  const tokens=()=>{
    const style=getComputedStyle(document.body);
    return ['--bg','--panel','--raised','--fg','--muted','--line','--accent'].map(key=>style.getPropertyValue(key).trim());
  };
  for(const theme of ['dark','light']) {
    await page.locator('#adminTheme [data-theme='+theme+']').click();
    await reference.evaluate(value=>document.body.classList.toggle('light',value==='light'),theme);
    assert.deepEqual(await page.evaluate(tokens),await reference.evaluate(tokens),theme+' Studio palette');
    await page.setViewportSize({width:390,height:844});
    assert.equal(await cards.evaluateAll(nodes=>nodes.every(node=>node.getBoundingClientRect().right<=innerWidth)),true);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await page.evaluate(()=>scrollTo(0,0));
    await page.waitForTimeout(150);
    if(process.env.ADMIN_PREVIEW_DIR) await page.screenshot({path:path.join(process.env.ADMIN_PREVIEW_DIR,'admin-runtime-mobile-'+theme+'.png')});
    await page.setViewportSize({width:1440,height:1100});
    await page.evaluate(()=>scrollTo(0,0));
    await page.waitForTimeout(150);
    if(process.env.ADMIN_PREVIEW_DIR) {
      await page.screenshot({path:path.join(process.env.ADMIN_PREVIEW_DIR,'admin-runtime-'+theme+'.png')});
      await page.locator('#metricsPanel').screenshot({path:path.join(process.env.ADMIN_PREVIEW_DIR,'metrics-'+theme+'.png')});
    }
  }
  await page.locator('#adminTheme [data-theme=dark]').click();
  await page.reload();await cards.first().waitFor();
  assert.equal(await page.locator('#adminTheme [data-theme=dark]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  await page.locator('#adminTheme [data-theme=system]').click();
  await page.emulateMedia({colorScheme:'light'});
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='light');
  await page.emulateMedia({colorScheme:'dark'});
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
  assert.deepEqual(faults,[]);
  await reference.close();await page.close();
  console.log('PASS history windows, counter deltas, sample inspection, missing values, restart, clear and Studio theme parity');
}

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
    await page.route('**/admin/runtime', route => route.fulfill({json:{sessions:[{pid:'fixture-session',owner:'fixture',profile:'isotope',ready:true,active_seconds:30}],
      limit_usage:{isotope_sessions:[{principal:'fixture',resources:2,reservations:1,limit:8}]},
      rate_limits:{window_seconds:45,call_requests:[{principal:'fixture',count:12,limit:60}]}
    }}));
    await page.goto(origin+'/admin');
    assert.equal(requests, 0);
    const tab = name => page.click('[data-tab="'+name+'"]');
    const cards = page.locator('#metricsGrid .metric');
    const status = page.locator('#metricsStatus');
    await tab('runtime');
    await cards.first().waitFor();
    const actorSlots=page.locator('#resourceUsage .runtime-usage').first();
    if(child) {
      assert.match(await actorSlots.innerText(),/Unlimited/);
      assert.match(await page.locator('#resourceUsage').innerText(),/0 \/ 100/);
    }
    const before=child?parseInt(await actorSlots.locator('b').innerText(),10):0;
    const use=page.locator('#runtimeGrid .runtime-usage');
    assert.match(await use.nth(0).innerText(),/3 \/ 8[\s\S]*2 active · 1 pending/);
    assert.match(await use.nth(1).innerText(),/12 \/ 60[\s\S]*20% used/);
    assert.match(await page.locator('#runtimeGrid').innerText(),/45s rate window/);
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
    if(child) assert.ok(parseInt(await actorSlots.locator('b').innerText(),10)>before);
    const focusedChart = page.locator('[data-metric=threads] .metric-chart');
    await focusedChart.focus();await focusedChart.press('Home');
    await page.evaluate(()=>{window.savedChart=document.activeElement;window.savedSessionButton=document.querySelector('[data-pid=fixture-session]');});
    await page.evaluate(() => window.testSocket.close());
    await page.waitForFunction(()=>document.querySelector('#metricsStatus').textContent.includes('3 samples'));
    assert.deepEqual(await traces.allTextContents(), ['0','0','0','0']);
    assert.equal(await page.evaluate(()=>document.activeElement===window.savedChart),true,'Sampling must preserve chart focus');
    assert.equal(await focusedChart.getAttribute('data-sample-index'),'0');
    assert.equal(await page.evaluate(()=>!!window.savedSessionButton && window.savedSessionButton.isConnected && window.savedSessionButton===document.querySelector('[data-pid=fixture-session]')),true,'Sampling must preserve operator action buttons');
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
    assert(await page.locator('#resourceUsage').isHidden());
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
    await checkHistoryAndTheme(browser,origin);
  } finally {
    if (browser) await browser.close();
    if (child) child.kill();
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
