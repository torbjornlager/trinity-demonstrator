'use strict';
// SWI_NODE_ROOT=/path/to/swi-prolog-node node tests/wasm/admin_history.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {createInterface} = require('node:readline');
const {chromium} = require('playwright');

async function main() {
  assert(process.env.SWI_NODE_ROOT);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'activity-'));
  let child, browser;
  async function start(port) {
    const seed = 'node_runtime_state:with_node_port_context(Port,user:(' +
      'forall(between(1,20,I),node_log:log_event(_{event_type:"request",action:"call",' +
      'principal:"Ada",city:"Göteborg",country:"SE",transport:"http",duration_ms:I,status:"success",summary:"private"})),' +
      'node_log:log_event(_{event_type:"request",principal:"Leo",duration_ms:99,status:"limited"}),' +
      'node_log:log_event(_{event_type:"admin",action:"update",status:"success"})))';
    const goal = ['use_module(prolog/web_prolog/node)','use_module(library(socket))',
      port ? 'Port='+port : 'true','tcp_socket(S)','tcp_setopt(S,reuseaddr)',
      'tcp_bind(S,ip(127,0,0,1):Port)','tcp_listen(S,128)',
      'node(Port,[tcp_socket(S),profile(actor),sandbox(blacklist),auth(open)])',
      port ? 'true' : seed,'writeln(Port)','flush_output','read(_)'].join(',');
    child = spawn('swipl',['-q','-f','none','-g',goal,'-t','halt'],{
      cwd:process.env.SWI_NODE_ROOT,stdio:['pipe','pipe','inherit'],
      env:{PATH:process.env.PATH,WP_ASSET_ROOT:path.resolve(__dirname,'../..'),WP_ACTIVITY_DIR:dir}
    });
    const lines = createInterface({input:child.stdout})[Symbol.asyncIterator]();
    const bound = Number((await lines.next()).value);
    assert(bound>0);
    return bound;
  }
  try {
    const port = await start();
    const exit = once(child,'exit');
    child.stdin.end('stop.\n');
    await exit;
    const file = path.join(dir,'activity-'+port+'.jsonl');
    const ts = Date.now()/1000-90000;
    const older = {ts,at:new Date(ts*1000).toISOString(),event_type:'request',status:'error'};
    fs.writeFileSync(file,JSON.stringify(older)+'\n'+fs.readFileSync(file,'utf8')+'{"ts":');
    await start(port);
    browser = await chromium.launch({channel:'chrome'});
    const page = await browser.newPage();
    page.setDefaultTimeout(6000);
    const origin = 'http://127.0.0.1:'+port;
    const saved = await (await page.request.get(origin+'/admin/activity?source=history')).json();
    assert.equal(saved.events.length,23);
    assert.equal(saved.skipped,1);
    assert(!JSON.stringify(saved).includes('private'));
    await page.goto(origin+'/admin#activity');
    await page.locator('#activityRows').getByText('No events retained.', {exact:true}).waitFor();
    await page.click('#activityHistory');
    await page.locator('#activityTotals b').first().waitFor();
    const totals = () => page.locator('#activityTotals b').allTextContents();
    assert.deepEqual(await totals(),['21','20','0','0','1','20 ms','1']);
    await page.selectOption('#activityRange','168');
    assert.deepEqual(await totals(),['22','20','0','1','1','20 ms','1']);
    await page.getByRole('button',{name:'Göteborg, SE · 20'}).click();
    assert.equal((await totals())[0],'20');
    await page.fill('#activitySearch','ada');
    assert.deepEqual(await totals(),['20','20','0','0','0','19 ms','0']);
    assert.equal(await page.locator('#activityBars span').count(),24);
    for (const width of [1440,768,390,320]) {
      await page.setViewportSize({width,height:900});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+width);
    }
    await page.click('#activityMemory');
    assert(await page.locator('#activityStats').isHidden());
    const call = await page.request.get(origin+'/call?goal=fail&format=json');
    assert.equal((await call.json()).type,'failure');
    await page.click('#activityClear');
    await page.click('#activityHistory');
    await page.locator('#activityTotals b').first().waitFor();
    assert.equal((await totals())[2],'1');
    console.log('PASS restart, limited metadata, damaged tail, UTC windows, filters and request-only percentiles');
  } finally {
    if (browser) await browser.close();
    if (child) child.kill();
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
