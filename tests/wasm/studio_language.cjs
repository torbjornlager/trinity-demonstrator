// Run against a local Studio WORKBENCH with matching native and browser runtimes.
// node tests/wasm/studio_language.cjs http://127.0.0.1:23472/studio
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const source = 'literal("ab").\nword --> "ab".\n';

async function exercise(browser, transport, mode = 'worker') {
  const page = await browser.newPage();
  const url = new URL(process.argv[2]);
  if (transport === 'browser') url.searchParams.set('node','swi-wasm');
  const ready = () => page.waitForFunction(() => window.webPrologStudio?.terminalState === 'query');
  await page.goto(url.href);
  await ready();
  await page.evaluate(source => {
    const s = webPrologStudio;
    s.welcomeOpen = false;
    s.$refs.editor.editor.setValue(source);
    s.selectTab('settings');
  },source);
  if (transport === 'isotope' || transport === 'stateless') {
    page.once('dialog', d => d.accept());
    await page.selectOption('#workbench-mode', transport);
  }
  await ready();
  const select = page.locator('#prolog-language');
  assert.equal(await select.inputValue(),'portable');
  page.once('dialog', d=>d.dismiss());
  await select.selectOption('swi');
  assert.equal(await select.inputValue(),'portable');
  const execution = page.locator('#browser-mode');
  assert.equal(await execution.inputValue(),'worker');
  if (mode === 'main') {
    page.once('dialog', d=>d.dismiss());
    await execution.selectOption('main');
    assert.equal(await execution.inputValue(),'worker');
  }
  page.on('dialog', d=>d.accept());
  if (mode === 'main') {
    await execution.selectOption('main');
    await ready();
    assert.equal(await page.evaluate(()=>webPrologStudio.terminalNode.browserMode),'main');
  }
  for (const language of ['swi','portable','swi']) {
    await select.selectOption(language);
    await ready();
    assert.equal(await page.evaluate(()=>webPrologStudio.currentProgram().text), source);
    const swi = language === 'swi';
    const brand = page.locator('.wps-identity .wps-home');
    assert.equal(await brand.getAttribute('href'),swi ? 'https://www.swi-prolog.org/' : 'https://trinity.elfenbenstornet.se/');
    assert.equal(await brand.locator('img').getAttribute('src'),swi ? '/img/swi-logo.png' : '/img/spider-agent.png');
    await brand.locator('img').evaluate(img=>img.decode());
    const ok = swi ? 'native_ok' : 'portable_ok';
    const goal = 'var(Unbound),atom_string(ab,S),string(S),literal(X),X="ab",'+(swi?'string(X),phrase(word,[97,98])':'X=[a,b],phrase(word,[a,b])')+
      ',Result='+ok+'.';
    await page.evaluate(goal=>{
      const s=webPrologStudio;
      s.$refs.terminal.term.clear();
      s.runQuery(goal);
    },goal);
    await page.waitForFunction(()=>webPrologStudio.terminalState==='query' &&
      webPrologStudio.$refs.terminal.term.get_output().includes('?-'),null,{timeout:8000});
    const output=await page.evaluate(()=>webPrologStudio.$refs.terminal.term.get_output());
    assert.match(output,new RegExp('Result = '+ok),transport+' '+language+' '+output);
    assert.ok(output.includes('S = "ab"'),output);
    assert.ok(!output.includes('Unbound ='),output);
    if (swi) {
      assert.ok(output.includes('X = "ab"'),output);
      await page.evaluate(()=>{
        const s=webPrologStudio;
        s.$refs.terminal.term.clear();
        s.runQuery('A = #{a:1,b:2}.b.');
      });
      await page.waitForFunction(()=>webPrologStudio.terminalState==='query' &&
        webPrologStudio.$refs.terminal.term.get_output().includes('A = 2.'),null,{timeout:8000});
    }
    if (swi && (transport === 'actor' || transport === 'browser')) {
      const chart = '<statechart version="0.2" initial="s"><datamodel>word_value("ab").</datamodel>' +
        '<state id="s"><go on="check(To)" if="word_value(V),string(V),string(&quot;ab&quot;)">send(To,ok)</go></state></statechart>';
      const check = `statechart_spawn(C,[src_text('${chart}'),trace(false)]),self(Me),send(C,check(Me)),receive({ok->Guard=matched},[timeout(2),on_timeout(fail)]).`;
      await page.evaluate(q => webPrologStudio.runQuery(q),check);
      await page.waitForFunction(()=>webPrologStudio.$refs.terminal.term.get_output().includes('Guard = matched'),null,{timeout:6000})
        .catch(async e=>{throw Error(await page.evaluate(()=>webPrologStudio.$refs.terminal.term.get_output()))});
    }
    console.log('PASS',transport,language,mode);
  }
  if (mode === 'main') {
    await page.evaluate(()=>{
      const s=webPrologStudio;
      s.$refs.editor.editor.setValue('fresh(ok).');
      s.runQuery('fresh(ok), \\+ current_predicate(literal/1), current_module(dom), Result=reloaded.');
    });
    await page.waitForFunction(()=>webPrologStudio.$refs.terminal.term.get_output().includes('Result = reloaded'));
    await page.reload();
    await ready();
    assert.equal(await page.evaluate(()=>webPrologStudio.terminalNode.browserMode),'main');
    await page.evaluate(()=>{webPrologStudio.welcomeOpen=false;webPrologStudio.selectTab('settings')});
    await execution.selectOption('worker');
    await ready();
    assert.equal(await page.evaluate(()=>webPrologStudio.terminalNode.browserMode),'worker');
    console.log('PASS reload, persistence and return to worker');
  }
  await page.close();
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for(const mode of ['actor','isotope','stateless','browser']) await exercise(browser,mode);
    await exercise(browser,'browser','main');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
