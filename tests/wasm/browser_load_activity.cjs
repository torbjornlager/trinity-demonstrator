const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const origin = process.env.DISCOVERY_FIXTURE_ORIGIN;
assert.match(origin || '', /^http:\/\/127\.0\.0\.1:\d+$/);
(async()=>{
  const b = await chromium.launch({channel:'chrome'});
  try {
    const p = await b.newPage();
    p.setDefaultTimeout(12000);
    const base = origin;
    const url = base + '/studio?node=swi-wasm';
    const calls = [];
    p.on('pageerror',e=>console.log(e.message));
    p.on('request',r=>{if(r.url().endsWith('/browser-node-ready')) calls.push(r);});
    p.on('response',r=>{if (r.status()>=400) console.log(r.status(),r.url().slice(0,125));});
    await p.addInitScript(()=>localStorage.setItem('wps.welcomeDismissed','1'));
    const ready = p.waitForResponse(r=>r.url()===base+'/browser-node-ready');
    await p.goto(url);
    const report = await ready;
    assert.equal(report.status(),204);
    assert.equal(calls.length,1);
    assert.equal(calls[0].postData(),null);
    assert.equal(calls[0].headers()['x-trinity-browser'],'swi-wasm');
    const admin = await b.newPage();
    await admin.goto(origin+'/nodes/n3/admin#activity');
    await admin.locator('#tab-activity').click();
    await admin.locator('.activity-columns').filter({hasText:'SWI-WASM loaded'}).first().waitFor({timeout:8000});
    await admin.click('#activityHistory');
    await admin.locator('.activity-columns').filter({hasText:'SWI-WASM loaded'}).first().waitFor({timeout:8000});
    const history = await admin.request.get(origin + '/nodes/n3/admin/activity?source=history');
    assert.equal((await history.json()).events.filter(e=>e.action === 'SWI-WASM loaded' && e.transport === 'browser').length,1);
    const idle = () => p.waitForFunction(()=>/^Ready/.test(document.querySelector('#terminal-state')?.textContent));
    await p.route('**/browser-node-ready', r=>r.abort());
    await p.reload();
    await idle();
    assert.equal(calls.length,2, 'a failed report must not prevent startup');
    await p.addInitScript(()=>{ window.WEB_PROLOG_HOST={interactionLogging:false}; });
    await p.reload();
    await idle();
    assert.equal(calls.length,2, 'opted out');
    const before = await p.evaluate(async () => {
      const original = window.SwiWasmNode;
      window.SwiWasmNode = {create:()=>({open:()=>Promise.reject(Error('startup failed'))})};
      const h = window.TrinityHost;
      window.TrinityHost = {...h, interactionLogging:true};
      try {
        const session = WPStudio.browserNodeSession(()=>{});
        await session.open('');
      } catch (e) { return e.message; }
      finally { window.SwiWasmNode=original; window.TrinityHost=h; }
    });
    assert.equal(before, 'startup failed');
    assert.equal(calls.length,2, 'no event for a failed open');
    console.log('SWI-WASM load in Activity and History, reporting failure, opt-out and failed open passed.');
  }finally{await b.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
