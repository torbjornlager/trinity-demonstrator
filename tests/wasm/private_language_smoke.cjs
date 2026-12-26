'use strict';
// Fresh private native processes and a mutually authenticated ACTOR pair. No deployed endpoints or credentials.
// SWI_WASM_ROOT=/path/to/swi-wasm-node SWI_NODE_ROOT=/path/to/swi-prolog-node node tests/wasm/private_language_smoke.cjs
const assert = require('node:assert/strict');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {randomBytes} = require('node:crypto');
const {createInterface} = require('node:readline');
const {setTimeout: delay} = require('node:timers/promises');
const {chromium} = require('playwright');
const {createServer} = require('../../tools/serve-studio.cjs');

const goal = [
  'use_module(prolog/web_prolog/node)', 'use_module(library(socket))',
  'tcp_socket(S)', 'tcp_bind(S,ip(127,0,0,1):Port)', 'tcp_listen(S,128)',
  'writeln(Port)', 'flush_output', 'read(config(Peer,In,Out,Client,Origins))',
  'node(Port,[tcp_socket(S),profile(actor),sandbox(blacklist),auth(private),timeout(10),max_inflight_calls(3),max_actors(32),max_call_inferences(1000000),actor_trace_peer(Peer),ws_allowed_origins(Origins),' +
    'bearer_token(studio,Client,[execute]),bearer_token(Peer,In,[execute,internal_transport]),peer_transport_tokens([Peer-Out])])',
  'writeln(ready)', 'flush_output',
  // Private fixture control on stdin only. Return counts, never keys.
  'repeat', 'read(stats)',
  'findall(1,(node_session_events:member_of(_,_,_);node_session_events:self_spawn(_,_,_,_);node_session_events:home(_,_,_);' +
    'node_session_events:forwarded(_,_);node_session_events:remote_child(_,_,_)),Rows)',
  'length(Rows,N)', 'writeln(N)', 'flush_output', 'fail'
].join(',');

async function start(cleanup,profile='actor') {
  const child = spawn('swipl', ['-q','-f','none','-g',goal.replace('profile(actor)','profile('+profile+')'),'-t','halt'], {
    cwd: process.env.SWI_NODE_ROOT, stdio: ['pipe','pipe','inherit'], env: {PATH: process.env.PATH}
  });
  cleanup.push(() => child.kill());
  const lines = createInterface({input: child.stdout})[Symbol.asyncIterator]();
  const read = async () => (await lines.next()).value;
  const port = Number(await read());
  assert(Number.isInteger(port) && port > 0);
  const server = createServer({webRoot: process.env.STUDIO_WEB_ROOT || path.join(__dirname, '../../web'), target: 'http://127.0.0.1:' + port});
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  cleanup.push(() => server.close());
  return {
    url: 'http://localhost:' + port, origin: 'http://127.0.0.1:' + server.address().port,
    async configure(peer, inbound, outbound, client) {
      child.stdin.write("config('" + peer.url + "','" + inbound + "','" + outbound + "','" + client + "',['" + this.origin + "','" + peer.origin + "']).\n");
      assert.equal(await read(), 'ready');
    },
    async rows() { child.stdin.write('stats.\n'); return Number(await read()); }
  };
}

async function until(test, label) {
  for (let i = 0; i < 150; i++) {
    if (await test()) return;
    await delay(50);
  }
  throw Error('Timed out waiting for ' + label);
}
async function tab(context, home, peer, marker, errors) {
  const page = await context.newPage(), frames = [];
  page.setDefaultTimeout(6000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('websocket', ws => ws.on('framereceived', f => frames.push(JSON.parse(f.payload))));
  await page.goto(home.origin + '/studio');
  await page.waitForFunction(() => /Ready/.test(document.querySelector('#terminal-state')?.textContent));
  await page.click('#tab-network');
  assert.equal(await page.getAttribute('#network-seq-actors','aria-pressed'),'true');
  async function query(text) {
    const start = frames.length;
    await page.evaluate(g => { jQuery('.wps-terminal-host').terminal().exec(g); }, text + '.');
    await until(() => {
      const reply = frames.slice(start).find(e => ['success','failure','error','timeout'].includes(e.type));
      if (!reply) return false;
      assert.equal(reply.type, 'success');
      return true;
    }, marker + ' answer');
  }
  return {page, home, peer, marker, frames, query, events: () => frames.filter(f => f.type === 'actor_event')};
}

async function main() {
  const cleanup = [], errors = [];
  try {
    const [a,b] = await Promise.all([start(cleanup),start(cleanup)]);
    const key = () => randomBytes(32).toString('hex');
    const x=key(),y=key(),client=key();
    await Promise.all([a.configure(b,x,y,client), b.configure(a,y,x,client)]);
    const httpNodes=[];
    for(const profile of ['isobase','isotope']){
      const home=await start(cleanup,profile);
      await home.configure(a,key(),key(),client);
      httpNodes.push({home,profile});
    }
    const origins=[a.origin,b.origin,...httpNodes.map(t=>t.home.origin)];
    const browser = await chromium.launch({channel:'chrome'});
    cleanup.push(()=>browser.close());
    for(const language of ['portable','swi']){
      const context=await browser.newContext({extraHTTPHeaders:{Authorization:'Bearer '+client}});
      await context.route('**/*',r=>origins.includes(new URL(r.request().url()).origin)?r.continue():r.abort());
      await context.addInitScript(lang=>{
        localStorage.setItem('wps.welcomeDismissed','1');
        localStorage.setItem('wps.language.v1',lang);
      },language);
      const goal = language==='portable' ? '"ab" == [a,b]' : 'string("ab")';
      for(const [home,peer] of [[a,b],[b,a]]) {
        const t=await tab(context,home,peer,language,errors);
        await t.query(goal);
        await t.query("self(Me),spawn(send(Me,hello),Child,[node('"+peer.url+"'),monitor(true)]),receive({hello -> true}),receive({down(Child,_,true) -> true})");
        console.log(language,home===a?'A to B':'B to A','local query and distributed reply passed');
        await t.page.close();
      }
      for(const {origin,mode} of [
        ...httpNodes.map(({home,profile})=>({origin:home.origin,mode:profile})),
        {origin:a.origin,mode:'worker'}, {origin:a.origin,mode:'main'}]){
        const wasm=mode==='worker'||mode==='main';
        const page=await context.newPage();
        page.setDefaultTimeout(10000);
        if(wasm) await page.addInitScript(m=>localStorage.setItem('wps.browserMode.v1',m),mode);
        await page.goto(origin+'/studio'+(wasm?'?node=swi-wasm':''));
        await page.waitForFunction(()=>window.webPrologStudio?.terminalState==='query');
        assert.equal(await page.evaluate(()=>{const n=webPrologStudio.terminalNode;return n.browser?n.browserMode:n.profile}),mode==='isobase'?'stateless':mode);
        await page.evaluate(g=>webPrologStudio.runQuery(g+',Result=matched.'),goal);
        await page.waitForFunction(()=>webPrologStudio.$refs.terminal.term.get_output().includes('Result = matched'));
        console.log(language,mode,wasm?'browser-local query passed':'private HTTP query passed');
        await page.close();
      }
      await context.close();
      await until(async()=>await a.rows()===0 && await b.rows()===0,'trace cleanup');
    }
    assert.equal(errors.length,0);
  } finally {for(const stop of cleanup.reverse()) await stop();}
}
main().catch(e=>{console.error(e.message.slice(0,170));process.exitCode=1;});
