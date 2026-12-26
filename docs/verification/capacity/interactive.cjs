// Pass the unpacked production trinity/ directory. Requires Chrome and Playwright.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {randomBytes, createHash} = require('node:crypto');
const {spawn} = require('node:child_process');
const {createInterface} = require('node:readline');
const {setTimeout: delay} = require('node:timers/promises');
const {chromium} = require('playwright');
const root = path.resolve(process.argv[2]);
const goal = [
  'load_web_prolog','maybe_load_local_web_studio(local)','use_module(library(socket))','resolve_config([_,_,options-Opts])',
  'tcp_socket(S)','tcp_bind(S,ip(127,0,0,1):Port)','tcp_listen(S,128)','read(key(K))',
  'node:node(Port,[tcp_socket(S),bearer_token(sample,K,[execute])|Opts])',
  'writeln(Port)','flush_output','repeat','read(sample)',
  'node_admin:process_rss_bytes(B)','statistics(threads,T)',
  "format('[~d,~d]~n',[B,T])",'flush_output','fail'
].join(',');

async function measure(browser,profile){
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'trinity-capacity-'));
  const child=spawn('swipl',['-q','-f','none','-l',path.join(root,'Deployment/start_node.pl'),'-g',goal,'-t','halt(1)'],{
    cwd:tmp, env:{HOME:tmp,PATH:process.env.PATH,WP_PROFILE:profile,WP_AUTH:'private',WP_LANGUAGES:'portable'},
    stdio:['pipe','pipe','inherit'],timeout:90000
  });
  const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
  const read=async()=>JSON.parse((await lines.next()).value);
  const key=randomBytes(32).toString('hex');
  const context=await browser.newContext({extraHTTPHeaders:{Authorization:'Bearer '+key}});
  try {
    child.stdin.write("key('"+key+"').\n");
    const origin='http://127.0.0.1:'+await read();
    await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    const page=await context.newPage();
    page.setDefaultTimeout(10000);
    await page.addInitScript(()=>localStorage.setItem('wps.welcomeDismissed','1'));
    const response=await page.goto(origin+'/studio');
    if(!response.ok())throw Error('Studio status '+response.status());
    await page.waitForFunction(()=>window.webPrologStudio?.terminalState==='query');
    const active=await page.evaluate(()=>webPrologStudio.terminalNode.profile);
    if(active!==(profile==='isobase'?'stateless':profile))throw Error('Unexpected transport '+active);
    const samples=[];
    for(let i=0;i<33;i++){
      const ms=await page.evaluate(async i=>{
        const studio=webPrologStudio, term=studio.$refs.terminal.term;
        term.clear();
        const t=performance.now();
        studio.runQuery('Result is 1000 + '+i+'.');
        while(studio.terminalState!=='query'||!term.get_output().includes('Result = '+(1000+i))){
          if(performance.now()-t>5000)throw Error('No matching result');
          await new Promise(requestAnimationFrame);
        }
        return Math.round((performance.now()-t)*10)/10;
      },i);
      child.stdin.write('sample.\n');
      const [rss,threads]=await read();
      if(i>=3)samples.push({ms,rss,threads});
      await delay(500);
    }
    console.error(profile,'completed',samples.length);
    return samples;
  }finally{
    await context.close();
    if(child.exitCode===null && !child.signalCode)child.kill();
    fs.rmSync(tmp,{recursive:true,force:true});
  }
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {
    const report={platform:os.platform(),arch:os.arch(),chrome:browser.version(),
      manifest:createHash('sha256').update(fs.readFileSync(path.join(root,'manifest.json'))).digest('hex')};
    for(const profile of ['isobase','isotope','actor'])report[profile]=await measure(browser,profile);
    console.log(JSON.stringify(report,null,2));
  }finally{await browser.close();}
})().catch(err=>{console.error(err.message);process.exitCode=1;});
