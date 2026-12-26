'use strict';
// Local SWI-WASM Studio with two revisions of each example.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');
const {createServer} = require('../../tools/serve-studio.cjs');

async function main() {
  const server = createServer({webRoot:path.resolve(__dirname,'../../web'), target:'http://127.0.0.1:1'});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const p = await browser.newPage();
    p.setDefaultTimeout(7000);
    const errors = [];
    p.on('pageerror', e=>errors.push(e.message));
    const url = 'http://127.0.0.1:'+server.address().port+'/studio?node=swi-wasm';
    const name = '26 distributed-ping-pong.pl';
    const chart = '01 pause-and-resume.xml';
    const key = 'wps.recovery.v1';
    const source = () => p.evaluate(()=>webPrologStudio.$refs.editor.getText());
    const recovery = () => p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
    const put = data=>p.evaluate(d=>sessionStorage.setItem('testSeed',JSON.stringify(d)),data);
    const wait = text=>p.waitForFunction(t=>webPrologStudio.$refs.editor.getText()===t,text);
    let response = 'v1.';
    await p.addInitScript(k=>{
      localStorage.setItem('wps.welcomeDismissed','1');
      const seed = sessionStorage.getItem('testSeed');
      if (seed) {
        localStorage.setItem(k,seed);
        sessionStorage.removeItem('testSeed');
      }
    },key);
    await p.route('**/examples_index',r=>r.fulfill({json:{
      actors:[{name,url:'/program.pl',kind:'prolog'}],
      statecharts:[{name:chart,url:'/chart.xml',kind:'statechart'}]
    }}));
    await p.route('**/chart.xml',r=>r.fulfill({contentType:'text/xml',body:'<statechart version="0.2" initial="a"><state id="a"/></statechart>'}));
    await p.route('**/program.pl',r=>{
      return typeof response==='function' ? response(r) : r.fulfill({contentType:'application/x-perl',body:response});
    });
    await p.goto(url+'#26');
    await wait('v1.');
    assert.equal((await recovery()).bundled,true);
    response = 'v2.';
    await p.reload();
    await wait('v2.');
    assert.equal((await recovery()).source,'v2.');
    await p.evaluate(()=>localStorage.setItem('wps.sxmlRecovery.v1', JSON.stringify({
      name:'01 pause-and-resume.xml',source:'<old/>',draft:null,bundled:true})));
    await p.reload();
    await p.click('#mode-sxml');
    await wait('<statechart version="0.2" initial="a"><state id="a"/></statechart>');
    await p.click('#mode-prolog');
    await wait('v2.');
    // Seed on the next visit, after pagehide has saved the previous tab.
    async function restore(data) {
      await put(data);
      await p.reload();
      await p.waitForFunction(()=>window.webPrologStudio?.menuIndex);
    }
    for (const data of [{name,source:'v1.',draft:'mine.',bundled:true},
                        {name,source:'mine.',draft:null,bundled:false},
                        {name,source:'mine.',draft:null}]) {
      await restore(data);
      await p.waitForTimeout(150);
      assert.equal(await source(),'mine.');
    }
    // A failed fetch must not replace the recovered document with an
    // error page or prevent the next visit from trying again.
    for (const fail of [r=>r.abort(), r=>r.fulfill({contentType:'text/html',body:'<html>Offline</html>'})]) {
      response = fail;
      const request = p.waitForRequest('**/program.pl');
      await restore({name,source:'v1.',draft:null,bundled:true});
      await (await request).response();
      assert.equal(await source(),'v1.');
      assert.equal((await recovery()).source,'v1.');
    }
    response = 'v3.';
    await p.reload();
    await wait('v3.');
    response=async r=>{
      await p.evaluate(()=>webPrologStudio.$refs.editor.editor.setValue('typed.'));
      await r.fulfill({contentType:'text/plain',body:'v3.'});
    };
    await restore({name,source:'v1.',draft:null,bundled:true});
    await wait('typed.');
    await p.waitForTimeout(500);
    assert.equal((await recovery()).draft,'typed.');
    assert.deepEqual(errors,[]);
    console.log('PASS example refresh, statecharts, drafts, saved files and mid-fetch edits');
  } finally {await browser.close();server.close();server.closeAllConnections();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
