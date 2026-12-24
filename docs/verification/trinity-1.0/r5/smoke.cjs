const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const base = 'http://localhost:36501';
(async () => {
  const version = await (await fetch(base + '/version')).json();
  assert.deepEqual(version, {git:'unknown',protocol:1,swipl:'11.0.4',web_prolog:'0.2.0'});
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const p = await browser.newPage();
    await p.addInitScript(()=>localStorage.setItem('wps.welcomeDismissed','1'));
    await p.goto(base+'/studio?node=swi-wasm');
    await p.waitForFunction(()=>/^Ready/.test(document.querySelector('#terminal-state')?.textContent.trim()),null,{timeout:12000});
    const node = await p.innerText('#node-menu');
    assert.equal(node, 'SWI-WASM');
    const n = Number(process.argv[2]);
    const query = 'current_prolog_flag(version,V), X is 6*'+n+'.';
    await p.evaluate(q=>{const t=jQuery('.wps-terminal-host').terminal(); t.clear(); t.exec(q);},query);
    await p.waitForFunction(answer=>{
      const s=jQuery('.wps-terminal-host').terminal().get_output();
      return s.includes('V = 110004') && s.includes('X = '+answer);
    },String(6*n),{timeout:8000});
    const output = await p.evaluate(()=>jQuery('.wps-terminal-host').terminal().get_output());
    console.log(JSON.stringify({version, chrome:browser.version(),node,query,output},null,2));
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
