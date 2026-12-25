const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path');
const language=process.argv[4]||'portable';
const root=path.resolve(process.argv[2]);
const pack=JSON.parse(fs.readFileSync(process.argv[3]));
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try {
 for(const mode of ['worker','main']){
  const page=await browser.newPage();
  await page.route('**/*',route=>{
    const name=new URL(route.request().url()).pathname;
    if(name==='/') return route.fulfill({contentType:'text/html; charset=utf-8',body:'<script src="/web/swi_wasm_actor_worker.js"></script><script src="/web/vendor/swi-wasm-node.js"></script>'});
    const p=path.resolve(root,'.'+name);
    if(!p.startsWith(root+path.sep)||!fs.existsSync(p)) return route.fulfill({status:404});
    return route.fulfill({path:p,contentType:p.endsWith('.js')?'text/javascript; charset=utf-8':'text/plain'});
  });
  await page.goto('http://localhost/');
  await page.evaluate(async({mode,source,language})=>{
    window.n=SwiWasmNode.create({mode,language,workerUrl:location.origin+'/web/swi_wasm_actor_worker.js',engineUrl:location.origin+'/web/swipl-bundle.js',prologBaseUrl:location.origin+'/wasm/',sharedDatabaseUrl:null});
    await n.open({source});
  },{mode,language,source:pack.source});
  for(const c of pack.cases){
    const r=await page.evaluate(async goal=>await n.query('once(('+goal+')),R6Check=passed',{limit:1}),c.goal);
    console.log(JSON.stringify({mode,id:c.id,type:r.type,details:r.type==='error'?String(r.details||r.data||r.message).slice(0,160):undefined}));
  }
  await page.close();
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
