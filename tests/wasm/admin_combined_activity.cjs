'use strict';
// Exercise the gateway UI with a synthetic owner and node snapshots.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
(async () => {
  const b = await chromium.launch({channel:'chrome'});
  try {
    const p = await b.newPage();
    p.setDefaultTimeout(5000);
    const origin = 'http://localhost:9000';
    const ids = ['n1','n2','n3','n4'];
    await p.clock.install();
    let offline = false, calls = 0;
    await p.route('**/*', async route => {
      const url = new URL(route.request().url());
      const file = url.pathname;
      if (file === '/admin') return route.fulfill({path:'web/admin.html'});
      if (/^\/vendor\/studio\/js\/admin-(access|activity).js$/.test(file))
        return route.fulfill({path:'web'+file});
      if (file === '/session') return route.fulfill({json:{account:'test',csrf:'fixture',
        nodes:ids.map(id=>({id,label:id,href:'/nodes/'+id+'/admin'}))}});
      if (file.endsWith('/admin/activity')) {
        calls++;
        const n = Number(file.split('/')[2].slice(1));
        if (offline && n===2) return route.fulfill({status:503});
        const ts = 1000+n;
        return route.fulfill({json:{as_of:1010, history:{enabled:true},
          events:[{event_type:'request',action:'call',status:'success',...(url.search ? {ts} : {}),at:new Date(ts*1000).toISOString()}]}});
      }
      return route.abort();
    });
    await p.addInitScript(()=>window.TRINITY_ADMIN_ACCESS={node:'n1',apiBase:'/nodes/n1',session:'/session'});
    await p.goto(origin+'/admin?activity=all#activity');
    await p.evaluate(()=>{
      window.activity = TrinityAdminActivity.create(async()=>({events:[]}));
      window.activity.show(true);
    });
    const actions = p.locator('#activityRows summary span:nth-child(2)');
    await p.waitForFunction(()=>document.querySelectorAll('#activityRows summary').length===4);
    assert.deepEqual(await actions.allTextContents(),['N4 · call','N3 · call','N2 · call','N1 · call']);
    const key = p.locator('#activityNodeKey span');
    const parts = p.locator('#activityBars i');
    assert.deepEqual(await key.allTextContents(), ids.map(id=>id.toUpperCase()+' · 1'));
    assert.equal(await parts.count(),4);
    await p.evaluate(()=>document.querySelector('#activityHistory').click());
    await p.waitForFunction(()=>document.querySelector('#activityTotals b')?.textContent==='4');
    const colours = await parts.evaluateAll(items=>items.map(item=>item.style.background));
    assert.equal(new Set(colours).size,4);
    assert.match(await parts.first().locator('..').getAttribute('aria-label'), /4 requests.*N1 1.*N4 1/);
    const search = value => p.locator('#activitySearch').evaluate((input,v)=>{input.value=v; input.dispatchEvent(new Event('input'));},value);
    await search('N3');
    assert.equal(await parts.count(),1);
    assert.equal(await parts.first().evaluate(item=>item.style.background),colours[2]);
    await search('');
    const interval = p.locator('#activityAutoRefresh');
    assert.equal(await interval.inputValue(),'0');
    const before = calls;
    await interval.selectOption('5',{force:true});
    await p.clock.fastForward(5100);
    await p.waitForFunction(()=>!document.querySelector('#activityRefresh').disabled);
    assert.equal(calls,before+4);
    await p.evaluate(()=>document.querySelector('#activityRows details').open=true);
    await p.clock.fastForward(100);
    await p.clock.fastForward(6000);
    assert.equal(calls,before+4);
    await p.evaluate(()=>document.querySelector('#activityRows details').open=false);
    await p.clock.fastForward(100);
    await p.clock.fastForward(5100);
    await p.waitForFunction(()=>!document.querySelector('#activityRefresh').disabled);
    assert.equal(calls,before+8);
    await p.evaluate(()=>window.activity.show(false));
    await p.clock.fastForward(6000);
    assert.equal(calls,before+8);
    await interval.selectOption('0',{force:true});
    await p.evaluate(()=>window.activity.show(true));
    await p.waitForFunction(()=>!document.querySelector('#activityRefresh').disabled);
    offline=true;
    await p.evaluate(()=>document.querySelector('#activityRefresh').click());
    await p.waitForFunction(()=>document.querySelector('#activityNote').textContent.includes('Unavailable N2'));
    assert.equal(await actions.count(),3);
    assert.deepEqual(await key.allTextContents(),['N1 · 1','N3 · 1','N4 · 1']);
    await p.locator('#activityScope').selectOption('current',{force:true});
    await p.waitForFunction(()=>!document.querySelector('#activityRows summary'));
    console.log('Combined Activity passed');
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
