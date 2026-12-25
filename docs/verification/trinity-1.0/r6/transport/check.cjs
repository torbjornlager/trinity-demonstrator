'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]);
const read=f=>fs.readFileSync(path.join(root,f),'utf8');

// Take just the actual Prolog codec definitions from each pinned browser bridge.
function bridge(file){
  const js=read(file);
  const from=js.indexOf('"wire_text(Term, Text) :-');
  const to=js.indexOf(',"remote_answer_message(Text, Msg) :-',from);
  assert(from>0&&to>from);
  const lines=JSON.parse('['+js.slice(from,to)+']');
  const start=lines.findIndex(l=>l.startsWith('wire_text(Term, Text) :-'));
  const end=lines.findIndex((l,i)=>i>start&&l.startsWith('wire_read(Text, Term) :-'));
  assert(start>=0&&end>start);
  const a=lines.findIndex((l,i)=>i>start&&l.startsWith('language_read(Text, Term) :-'));
  assert(a>start&&a<end);
  return [':- module(probe,[encode_sample/2,verify_sample/2]).',
    ":- use_module('/samples.pl').",...lines.slice(start,a+1),lines[end],
    'encode_sample(Id,T):-sample(Id,V),wire_text(V,T).',
    'legacy_ok(Id):-sample(Id,V), \\+ (sub_term(S,V),string(S)).',
    "check_source(chars):-term_string(V,'\"ab\"',[module(user)]),V==[a,b].",
    "check_source(string):-term_string(V,'\"ab\"',[module(user)]),string(V).",
    'verify_sample(Id,T):-sample(Id,V),wire_read(T,R),V =@= R.'].join('\n');
}
async function run(){
 const server=spawn('swipl',['-q','-f','none','-p','library='+root+'/native/prolog','-s','server.pl'],
   {cwd:__dirname,stdio:['pipe','pipe','inherit']});
 let browser;
 try{
  const ln=require('node:readline').createInterface({input:server.stdout});
  const {port,ids}=JSON.parse((await ln[Symbol.asyncIterator]().next()).value);
  assert.equal(ids.length,17);
  browser=await chromium.launch({channel:'chrome'});
  const results={chrome:browser.version(),ids,bridges:{}};
  for(const [name,file] of Object.entries({worker:'web/swi_wasm_actor_worker.js',main:'web/vendor/swi-wasm-node.js'})){
    const page=await browser.newPage();
    await page.goto('http://127.0.0.1:'+port+'/test');
    await page.addScriptTag({path:path.join(root,'web/swipl-bundle.js')});
    results.bridges[name]=await page.evaluate(async({code,fixtures,ids})=>{
      const engine=await SWIPL({arguments:['-q']});
      const test=(q,b={})=>{
        const r=engine.prolog.query(q,b).once();
        if(!r?.success)throw Error(q+' '+JSON.stringify(r));return r;
      };
      engine.FS.writeFile('/samples.pl',fixtures);
      engine.FS.writeFile('/probe.pl',code);
      test("use_module('/probe.pl')");
      const rows={};
      const exchange=(ws,d)=>new Promise((resolve,reject)=>{
        const id=setTimeout(()=>reject(Error('timeout '+JSON.stringify(d))),5000);
        ws.onmessage=e=>{clearTimeout(id); resolve(JSON.parse(e.data));};
        ws.send(JSON.stringify(d));
      });
      for(const offer of [null,'unknown','swi_text_1']){
        const ws=new WebSocket('ws://'+location.host+'/values');
        await new Promise((ok,bad)=>{ws.onopen=ok;ws.onerror=bad;});
        const hello=await exchange(ws,{command:'transport_hello',version:1,...(offer?{term_codec:offer}:{})});
        const codec=offer==='swi_text_1'&&hello.term_codec===offer?offer:'legacy';
        if(codec!==(offer==='swi_text_1'?offer:'legacy'))throw Error('wrong selection');
        const mismatch=await exchange(ws,{term_codec:'different',id:'plain',term:'a'});
        if(mismatch.error!=='codec_mismatch') throw Error('mismatched frame accepted');
        for(const mode of ['chars','string']){
          test('set_prolog_flag(user:double_quotes,'+mode+')');
          test('probe:check_source('+mode+')');
          if(codec==='legacy')test('\\+ probe:legacy_ok(nested),probe:legacy_ok(plain)');
          const selected=codec==='legacy'?['plain']:ids;
          for(const id of selected){
            const term=test('encode_sample('+id+',T)').T.v;
            const r=await exchange(ws,{id,term_codec:codec,term});
            if(r.term_codec!==codec||r.id!==id)throw Error(JSON.stringify(r));
            test('verify_sample('+id+',In)',{In:r.term});
            if(id==='mixed')rows.example=r.term;
          }
          rows[(offer||'absent')+'_'+mode]=selected.length;
        }
        ws.close();
      }
      return rows;
    },{code:bridge(file),fixtures:fs.readFileSync(path.join(__dirname,'samples.pl'),'utf8'),ids});
    await page.close();
  }
  console.log(JSON.stringify(results,null,2));
 }finally{
  server.stdin.end('stop\n');
  if(browser) await browser.close();
 }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
