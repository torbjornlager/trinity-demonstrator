// Run against a local Studio WORKBENCH using a fresh browser context.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(7000);
    const ready = () => page.waitForFunction(() => window.webPrologStudio?.terminalState === 'query');
    const settings = () => page.evaluate(() => webPrologStudio.selectTab('settings'));
    const welcome = page.locator('#welcome-edit');
    const reload = async () => { await page.reload(); await ready(); };
    await page.goto(process.argv[2]);
    await ready();
    await welcome.click();
    await reload();
    assert.equal(await welcome.isVisible(), false);
    await settings();
    await page.check('#welcome-startup');
    await reload();
    await welcome.click();
    await reload();
    await welcome.click();
    await settings();
    await page.uncheck('#welcome-startup');
    await page.click('#show-welcome');
    await welcome.click();

    const originalWidth = await page.evaluate(()=>parseFloat(webPrologStudio.$refs.editor.$refs.row.parentElement.style.getPropertyValue('--code-width')));
    await page.fill('#code-size','19');
    await page.waitForFunction(old=>{
      const row=webPrologStudio.$refs.editor.$refs.row;
      return parseFloat(row.parentElement.style.getPropertyValue('--code-width')) > old;
    },originalWidth);
    await page.selectOption('#code-weight','600');
    await page.fill('#ui-font-size','110');
    await page.uncheck('#editor-lineNumbers');
    await page.check('#editor-wrap');
    await page.check('#editor-guide');
    await page.fill('#editor-column','72');
    await page.fill('#editor-tabWidth','3');
    await page.keyboard.press('Tab');
    await reload();
    assert.equal(await welcome.isVisible(),false);
    await settings();
    await page.evaluate(()=>{webPrologStudio.sharedVisible=true;});
    await page.evaluate(()=>webPrologStudio.runQuery('X = hello.'));
    await page.waitForFunction(()=>webPrologStudio.terminalState==='query' && document.querySelector('.wps-logger-message'));
    assert.equal(await page.locator('.wps-logger-message').first().evaluate(e=>getComputedStyle(e).fontSize),'19px');
    for (const mode of ['statechart','prolog']) {
      await page.evaluate(mode=>webPrologStudio.$refs.editor.setMode(mode),mode);
      const snapshot = await page.evaluate(()=>{
        const s=webPrologStudio;
        const metrics=q=>{
          if(!document.querySelector(q)) throw Error('Missing '+q+' in '+s.$refs.editor.mode); const style=getComputedStyle(document.querySelector(q));
          return [style.fontSize,style.fontWeight];
        };
        return {
          fonts:['.CodeMirror-line','.cmd span'].map(metrics),
          editors:[s.$refs.editor.editor,s.$refs.sharedDb.editor].map(cm=>{
            const w=cm.getWrapperElement();
            return ['lineNumbers','lineWrapping','tabSize','indentUnit'].map(k=>cm.getOption(k))
              .concat(w.classList.contains('wps-guide'),w.style.getPropertyValue('--wps-column'));
          })
        };
      });
      for(const font of snapshot.fonts) assert.deepEqual(font,['19px','600']);
      for(const editor of snapshot.editors) assert.deepEqual(editor,[false,true,3,3,true,'72ch']);
    }
    await settings();
    await page.evaluate(()=>webPrologStudio.$refs.editor.editor.setCursor({line:1,ch:0}));
    assert.ok(await page.evaluate(()=>{
      const cm=webPrologStudio.$refs.editor.editor;
      return cm.lineInfo(cm.getCursor().line).bgClass.includes('wps-current-line');
    }));
    assert.equal(await page.isChecked('#editor-activeLine'),false);
    await page.check('#editor-activeLine');
    await page.uncheck('#editor-activeLine');
    assert.equal(await page.locator('.CodeMirror.wps-active').count(),0);
    await page.evaluate(()=>{
      const e=webPrologStudio.$refs.editor;
      e.editor.setValue('unsaved.');
      window.replacement=e.replaceDocument('replacement.pl','replacement.',null);
    });
    await page.click('#confirm-cancel');
    assert.equal(await page.evaluate(()=>window.replacement),false);
    await page.uncheck('#editor-confirmReplace');
    assert.equal(await page.evaluate(()=>webPrologStudio.$refs.editor.replaceDocument('replacement.pl','replacement.',null)),true);
    await page.click('#ui-font-reset');
    assert.equal(await page.inputValue('#code-size'),'12');
    assert.equal(await page.inputValue('#ui-font-size'),'100');
    assert.equal(await page.isChecked('#editor-guide'),true);
    await page.click('#preferences-reset');
    const prefs=await page.evaluate(()=>webPrologStudio.editorPrefs);
    assert.deepEqual(prefs,{codeSize:12,codeWeight:500,lineNumbers:true,activeLine:false,wrap:false,
      tabWidth:4,guide:false,column:65,confirmReplace:true});
    assert.deepEqual(errors,[]);
    console.log('PASS welcome, typography, editor modes, shared DB, persistence, replacement and resets');
  } finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exitCode=1; });
