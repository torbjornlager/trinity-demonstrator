// node multi.cjs /path/to/unpacked/trinity [output-directory] [--pilot]
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {randomBytes,createHash}=require('node:crypto');
const {spawn}=require('node:child_process');
const {createInterface}=require('node:readline');
const {setTimeout:delay}=require('node:timers/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]),out=path.resolve(process.argv[3]||'multi');
const cleanup=process.argv.includes('--idle');
const pilot=process.argv.includes('--pilot')||cleanup;
const manifest=createHash('sha256').update(fs.readFileSync(path.join(root,'manifest.json'))).digest('hex');
const goal=[
 'load_web_prolog','maybe_load_local_web_studio(local)','use_module(library(socket))',
 'resolve_config([_,_,options-Opts])','tcp_socket(S)','tcp_bind(S,ip(127,0,0,1):Port)','tcp_listen(S,128)',
 'read(keys(Keys))','append(Keys,Opts,Settings)','node:node(Port,[tcp_socket(S)|Settings])',
 'writeln(Port)','flush_output','repeat','read(sample)',
 'node_admin:process_rss_bytes(B)','statistics(threads,T)','statistics(process_cputime,C)',
 'actors:actor_admission_counts(L,R)',
 'node_runtime_state:with_node_port_context(Port,node_engine:current_cache_entries(E))',
 ...(cleanup ? [
  'node_runtime_state:with_node_port_context(Port,node_session:current_isotope_session_infos(Sessions))',
  'length(Sessions,N)', "format('[~d,~d,~6f,~d,~d,~d,~d]~n',[B,T,C,L,R,E,N])"
 ] : ["format('[~d,~d,~6f,~d,~d,~d]~n',[B,T,C,L,R,E])"]),'flush_output','fail'
].join(',');
async function interact({id,i,profile}){
 const s=webPrologStudio,terminal=s.$refs.terminal,term=terminal.term;
 const n=10000+id*100+i;
 term.clear();
 const type=i%4===3?(profile==='actor'?'message':'page'):i%4===1?'list':'arithmetic';
 const goal=type==='message'
  ? 'self(Me),spawn(send(Me,reply('+n+')),Child,[monitor(true)]),receive({reply(Result) -> true}),receive({down(Child,_,true) -> true}).'
  :type==='page'?'between('+n+','+(n+1)+',Result).'
  :type==='list'?'findall(X,between(1,100,X),_Xs),length(_Xs,N),Result is N + '+(n-100)+'.'
  :'Result is '+(n-12)+' + 12.';
 const start=performance.now();
 async function ready(value){
   while(!['query','more'].includes(s.terminalState)||!document.querySelector('#terminal').innerText.replace(/\s+/g,' ').includes('Result = '+value)){
     if(performance.now()-start>6000)throw Error(type+' answer missing, terminal '+s.terminalState+' '+document.querySelector('#terminal').innerText.slice(-230));
     await new Promise(requestAnimationFrame);
   }
 }
 s.runQuery(goal);
 await ready(n);
 const first=performance.now()-start;
 if(type==='page'){
   if(s.terminalState!=='more')throw Error('Missing continuation');
   terminal.next();
   await ready(n+1);
 }
 if(s.terminalState==='more')terminal.stop();
 while(s.terminalState!=='query'){
   if(performance.now()-start>6500)throw Error('Terminal not ready');
   await new Promise(requestAnimationFrame);
 }
 return [type,Math.round(first*10)/10,Math.round((performance.now()-start)*10)/10];
}
async function run(browser,profile,users,trial){
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'trinity-users-'));
 const child=spawn('swipl',['-q','-f','none','-l',path.join(root,'Deployment/start_node.pl'),'-g',goal,'-t','halt(1)'],{
  cwd:temp,env:{...(cleanup?{WP_IDLE_LIMIT:"12"}:{}),PATH:process.env.PATH,HOME:temp,WP_PROFILE:profile,WP_AUTH:'private',WP_LANGUAGES:'portable'},
  stdio:['pipe','pipe','inherit'],timeout:120000});
 const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
 const read=async()=>JSON.parse((await lines.next()).value);
 const keys=Array.from({length:users},()=>randomBytes(32).toString('hex'));
 const contexts=[],faults=[];
 try{
  child.stdin.write('keys(['+keys.map((key,id)=>"bearer_token(user"+id+",'"+key+"',[execute])").join(',')+']).\n');
  const origin='http://127.0.0.1:'+await read();
  const clock=()=>Math.round(performance.now());
  const sample=async()=>{child.stdin.write('sample.\n');return [clock(),...await read()];};
  const idle=await sample();
  const pages=await Promise.all(keys.map(async(key,id)=>{
   const context=await browser.newContext({extraHTTPHeaders:{Authorization:'Bearer '+key}});
   contexts.push(context);
   await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
   const page=await context.newPage();
   page.on('pageerror',()=>faults.push(id));
   page.setDefaultTimeout(18000);
   await page.addInitScript(()=>localStorage.setItem('wps.welcomeDismissed','1'));
   await page.goto(origin+'/studio');
   await page.waitForFunction(()=>window.webPrologStudio?.terminalState==='query');
   const p=await page.evaluate(()=>webPrologStudio.terminalNode.profile);
   if(p!==(profile==='isobase'?'stateless':profile))throw Error('Wrong transport '+p);
   for(let i=0;i<4;i++)await page.evaluate(interact,{id,i,profile});
   return page;
  }));
  const samples=[await sample()],start=clock();
  let active=true,elapsed;
  const monitor=(async()=>{while(active){await delay(1000);if(active)samples.push(await sample());}})();
  const rows=[];
  try{
   await Promise.all(pages.map(async(page,id)=>{
    await delay(id*400/users);
    for(let i=4;i<(pilot?8:24);i++){
     const sent=clock()-start;
     const response=await page.evaluate(interact,{id,i,profile});
     rows.push([id,sent,...response]);
     if(i!==(pilot?7:23))await delay(350+(id*47+i*113+trial*59)%301);
    }
   }));
   elapsed=clock()-start;
  }finally{active=false;await monitor;}
  samples.push(await sample());
  await Promise.all(contexts.map(c=>c.close()));contexts.length=0;
  await delay(800);
  const closed=await sample();
  if(faults.length)throw Error('Browser errors: '+faults.length);
  const report={profile,users,trial,manifest,chrome:browser.version(),elapsed,idle,samples,closed,rows};
  if(cleanup){
   report.idleSeconds=12;
   report.followup=[];
   for(let i=0;i<16;i++){
    await delay(1000);
    report.followup.push(await sample());
   }
  }
  fs.writeFileSync(path.join(out,profile+'-'+users+'-'+trial+'.json'),JSON.stringify(report)+'\n');
  console.log(profile,users,trial,rows.length,'completed');
 }finally{
  await Promise.allSettled(contexts.map(c=>c.close()));
  child.stdin.end();child.kill();
  fs.rmSync(temp,{force:true,recursive:true});
 }
}
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({channel:'chrome'});
 try{
  if(cleanup)return await run(browser,'isotope',4,0);
  for(const trial of (pilot?[0]:[1,2]))
   for(const users of (pilot?[2]:trial===1?[1,4,8]:[8,4,1]))
    for(const profile of (trial===2?['actor','isotope','isobase']:['isobase','isotope','actor'])){
     await run(browser,profile,users,trial);
    }
 }finally{await browser.close();}
})().catch(err=>{console.error(err.message);process.exitCode=1;});
