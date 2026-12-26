'use strict';
// SWI_NODE_ROOT=/path/to/swi-prolog-node node tests/wasm/admin_activity.cjs
const assert = require('node:assert/strict');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {createInterface} = require('node:readline');
const {chromium} = require('playwright');

async function main() {
  assert(process.env.SWI_NODE_ROOT);
  const goal = [
    'use_module(prolog/web_prolog/node)', 'use_module(library(socket))',
    'tcp_socket(S)', 'tcp_bind(S,ip(127,0,0,1):Port)', 'tcp_listen(S,128)',
    'node(Port,[tcp_socket(S),profile(actor),sandbox(blacklist),auth(open)])',
    'node_runtime_state:with_node_port_context(Port,user:(' +
      'forall(between(1,63,I),(' +
      '(I=1 -> P="Ada",T="ws",S1="error" ; P="Rene",T="http",S1="success"),' +
      'node_log:log_event(_{event_type:"request",action:"call",principal:P,transport:T,' +
      'duration_ms:I,status:S1,summary:"<b>sample</b>"})))))',
    'writeln(Port)', 'flush_output', 'read(_)'].join(',');
  const child = spawn('swipl',['-q','-f','none','-g',goal,'-t','halt'],{
    cwd:process.env.SWI_NODE_ROOT,stdio:['pipe','pipe','inherit'],
    env:{PATH:process.env.PATH,WP_ASSET_ROOT:path.resolve(__dirname,'../..')}
  });
  let browser;
  try {
    const lines = createInterface({input:child.stdout})[Symbol.asyncIterator]();
    const port = Number((await lines.next()).value);
    assert(port > 0);
    const origin = 'http://127.0.0.1:' + port;
    browser = await chromium.launch({channel:'chrome'});
    const p = await browser.newPage();
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    p.setDefaultTimeout(5000);
    const reply = await p.request.get(origin + '/admin/activity');
    assert.equal(reply.status(),200);
    assert.equal(reply.headers()['cache-control'],'no-store');
    const {events} = await reply.json();
    assert.equal(events.length,63);
    assert.equal(events[0].duration_ms,63);
    assert.equal(events.at(-1).principal,'Ada');
    await p.goto(origin+'/admin#runtime');
    await p.locator('#runtimeGrid').getByText(/WebSocket Actors/).first().waitFor();
    assert.doesNotMatch(await p.innerText('#runtimeGrid'),/Principal Activity|Recent Events/i);
    await p.click('#tab-activity');
    const rows = p.locator('#activityRows details');
    await rows.first().waitFor();
    assert.equal(await rows.count(),25);
    await p.click('#activityNext');
    assert.match(await rows.first().innerText(),/38 ms/);
    await p.click('#activityNext');
    assert.equal(await rows.count(),13);
    assert(await p.isDisabled('#activityNext'));
    await p.click('#activityPrev');
    await p.selectOption('#activitySize','10');
    assert.equal(await rows.count(),10);
    await p.selectOption('#activityType','request');
    await p.selectOption('#activityTransport','ws');
    await p.selectOption('#activityStatus','error');
    await p.fill('#activitySearch','aDA');
    assert.equal(await rows.count(),1);
    await rows.first().locator('summary').press('Enter');
    assert.match(await rows.first().locator('dl').innerText(),/<b>sample<\/b>/);
    assert.equal(await rows.first().locator('b').count(),0);
    for (const width of [1440,768,390,320]) {
      await p.setViewportSize({width,height:900});
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+width);
    }
    await p.fill('#activitySearch','missing');
    assert.match(await p.innerText('#activityRows'),/No matching/);
    await p.click('#activityClear');
    assert.equal(await rows.count(),10);
    await p.route('**/admin/activity',r=>r.fulfill({status:503,body:'Unavailable'}));
    await p.click('#activityRefresh');
    await p.getByText(/Could not load events/).waitFor();
    assert.equal(await rows.count(),0);
    await p.unroute('**/admin/activity');
    await p.click('#activityRefresh');
    await rows.first().waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS Activity snapshot, paging, filters, details, responsive layout and recovery');
  } finally {
    child.kill();
    if (browser) await browser.close();
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
