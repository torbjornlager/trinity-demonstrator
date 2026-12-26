// Run with SWI_NODE_ROOT set to the native checkout. Loopback only.
'use strict';
const assert = require('node:assert/strict');
const {randomBytes} = require('node:crypto');
const {spawn} = require('node:child_process');
const {createInterface} = require('node:readline');
const {chromium} = require('playwright');
const {createServer} = require('../../tools/serve-studio.cjs');
const path = require('node:path');

async function check(browser,policy,profile) {
  const allowed = policy==='both' ? ['portable','swi'] : [policy];
  const goal = [
    'use_module(prolog/web_prolog/node)', 'use_module(library(socket))',
    'tcp_socket(S)', 'tcp_bind(S,ip(127,0,0,1):Port)', 'tcp_listen(S,128)',
    'read(keys(Client,Operator))',
    'node(Port,[tcp_socket(S),profile('+profile+'),auth(private),languages('+policy+'),'+
      'bearer_token(client,Client,[execute]),bearer_token(operator,Operator,[admin])])',
    'writeln(Port)', 'flush_output', 'thread_get_message(stop)'
  ].join(',');
  const child=spawn('swipl',['-q','-f','none','-g',goal,'-t','halt'],{
    cwd:process.env.SWI_NODE_ROOT,stdio:['pipe','pipe','inherit'],env:{PATH:process.env.PATH}
  });
  const key=()=>randomBytes(32).toString('hex');
  const client=key(), operator=key();
  let server;
  try {
    const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
    child.stdin.write("keys('"+client+"','"+operator+"').\n");
    const port=Number((await lines.next()).value);
    assert.ok(port>0);
    server=createServer({webRoot:process.env.STUDIO_WEB_ROOT||path.resolve('web'),target:'http://127.0.0.1:'+port});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const origin='http://127.0.0.1:'+server.address().port;
    for(const admin of [false,true]){
      const context=await browser.newContext({extraHTTPHeaders:{Authorization:'Bearer '+(admin?operator:client)}});
      await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
      const page=await context.newPage();
      page.setDefaultTimeout(7000);
      if(admin){
        await page.goto(origin+'/admin.html');
        await page.waitForFunction(()=>document.querySelector('#heroMeta')?.innerText.includes('Languages:'));
        const summary=await page.innerText('#heroMeta');
        assert.equal(summary.includes('Portable Web Prolog'),allowed.includes('portable'));
        assert.equal(summary.includes('Native SWI-Prolog'),allowed.includes('swi'));
      }else{
        const saved=policy==='swi'?'portable':'swi';
        await page.addInitScript(lang=>{
          localStorage.setItem('wps.language.v1',lang);
          localStorage.setItem('wps.welcomeDismissed','1');
        },saved);
        await page.goto(origin+'/studio');
        await page.waitForFunction(()=>window.webPrologStudio?.terminalState==='query');
        await page.evaluate(()=>webPrologStudio.selectTab('settings'));
        const menu=page.locator('#prolog-language');
        assert.deepEqual(await menu.locator('option').evaluateAll(os=>os.map(o=>o.value)),allowed);
        assert.equal(await menu.isDisabled(),allowed.length===1);
        assert.equal(await menu.inputValue(),allowed.includes(saved)?saved:allowed[0]);
        assert.equal(await page.evaluate(()=>localStorage.getItem('wps.language.v1')),saved);
        const query=policy==='portable'?'"ab" == [a,b]':'string("ab")';
        await page.evaluate(g=>webPrologStudio.runQuery(g+',Result=matched.'),query);
        await page.waitForFunction(()=>webPrologStudio.$refs.terminal.term.get_output().includes('Result = matched'));
        if(profile==='actor'){
          await page.goto(origin+'/studio?node=swi-wasm');
          await page.waitForFunction(()=>window.webPrologStudio?.terminalState==='query');
          await page.evaluate(()=>webPrologStudio.selectTab('settings'));
          assert.deepEqual(await menu.locator('option').evaluateAll(os=>os.map(o=>o.value)),['portable','swi']);
          assert.equal(await menu.inputValue(),saved);
          assert.equal(await menu.isDisabled(),false);
        }
      }
      await context.close();
    }
    console.log('PASS',profile,policy,'Studio, query, Admin');
  } finally {server?.close();child.kill();}
}
(async()=>{
  assert(process.env.SWI_NODE_ROOT);
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for(const profile of ['actor','isobase','isotope']){
      for(const policy of ['portable','swi','both']) await check(browser,policy,profile);
    }
  }
  finally {await browser.close();}
})().catch(e=>{console.error(e.message.slice(0,200),e.stack.split('\n').filter(l=>l.includes('studio_language_policy.cjs')));process.exitCode=1;});
