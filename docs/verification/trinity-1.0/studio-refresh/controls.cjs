'use strict';
const assert = require('node:assert/strict');
const {launch, ready, run} = require('../r4/flow.cjs');
const base = process.argv[3] || 'http://localhost:36501';

(async () => {
  const b = await launch(process.argv[2]);
  const errors = [];
  try {
    const p = await b.newPage({viewport:{width:1500,height:840}});
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => localStorage.setItem('wps.welcomeDismissed','1'));
    await p.goto(base+'/studio?node=swi-wasm');
    await ready(p);
    const columns = () => p.evaluate(() => {
      const cm = document.querySelector('.source-pane .CodeMirror').CodeMirror;
      return Math.floor((cm.getScrollInfo().clientWidth-cm.getGutterElement().offsetWidth-8)/cm.defaultCharWidth());
    });
    const checkColumns = async n => {
      const measured = await columns();
      console.log('columns', measured);
      assert(Math.abs(measured-n)<=1);
    };
    await checkColumns(70);
    await p.goto(base+'/studio?node=swi-wasm#sxml-01');
    await p.waitForSelector('#chart .final-dot');
    await ready(p);
    const resize = async width => {
      await p.setViewportSize({width,height:840});
      await p.waitForTimeout(350);
    };
    const position = () => p.evaluate(() => {
      const {k,tx,ty} = webPrologStudio.$refs.diagram.diagram;
      return [k,tx,ty];
    });
    for (const width of [1024,1280,1800,1500]) {
      await resize(width);
      await p.waitForFunction(() => {
        const d = webPrologStudio.$refs.diagram.diagram, r = d.host.getBoundingClientRect();
        return d.tx>=0 && d.ty>=0 && d.tx+d.geo.width*d.k<=r.width+1 && d.ty+d.geo.height*d.k<=r.height+1;
      },null,{timeout:5000});
    }
    await checkColumns(65);
    const group = p.locator('.wps-answers');
    const before = (await group.boundingBox()).width;
    assert.equal(await group.locator('button:visible').count(),4);
    assert(await p.locator('.wps-maintenance').isHidden());
    await p.click('#zoom-in');
    const manual = await position();
    await resize(1800);
    assert.deepEqual(await position(),manual);
    assert.equal((await group.boundingBox()).width,before);
    assert(await p.locator('.wps-maintenance').isVisible());
    await p.click('#fit');
    const fitted = await position();
    await resize(1500);
    assert.notDeepEqual(await position(),fitted);
    console.log('fit, manual zoom and toolbar passed');
    for (const action of ['halt','final','s1','save','edit']) {
      await run(p,'statechart_spawn(Pid, [src_text(<editor>)]).');
      const halt = p.getByRole('button',{name:'Halt chart',exact:true});
      await halt.waitFor();
      assert.match(await halt.getAttribute('title'),/^Halt chart .+/);
      assert.equal(await p.locator('.chart-toolbar button:has-text("Halt")').count(),0);
      assert.equal(await p.locator('.wps-diagram-layout>button:visible:disabled').count(),4);
      if (action==='halt') await halt.click();
      else {
        await run(p,'$Pid ! stop.');
        await p.waitForSelector('.k-final.active');
      }
      await ready(p);
      await p.waitForFunction(()=>!webPrologStudio.$refs.diagram.run);
      assert(await p.isEnabled('#direction'));
      assert.equal(await p.getAttribute('#terminal-abort','aria-label'),'Abort');
      if (action==='save') await p.evaluate(()=>{
        window.showSaveFilePicker=async()=>{throw new DOMException('cancel','AbortError')};
        webPrologStudio.$refs.editor.saveDocument();
      });
      if (action==='edit') await p.evaluate(()=>webPrologStudio.$refs.editor.editor.replaceRange(' ',{line:0,ch:0}));
      if (action==='final' || action==='s1')
        await p.click('#chart g.state[data-state="'+action+'"] '+(action==='final'?'.final-dot':'.state-fill'));
      await p.waitForSelector('.k-final.active',{state:'detached'});
      console.log(action,'passed');
    }
    assert.deepEqual(errors,[]);
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
