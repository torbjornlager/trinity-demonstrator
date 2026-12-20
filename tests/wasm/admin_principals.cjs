// Use an isolated Admin fixture: this suite replaces its principal policy.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {chromium} = require('playwright');
(async () => {
  const origin = process.env.ADMIN_TEST_ORIGIN;
  assert(origin, 'Set ADMIN_TEST_ORIGIN to an isolated fixture');
  const browser = await chromium.launch({channel:'chrome'});
  const context = await browser.newContext({viewport:{width:1440,height:1080}});
  const initialResponse = await context.request.get(origin+'/admin/principals');
  assert(initialResponse.ok());
  const original = (await initialResponse.json()).principals;
  try {
    const page = await context.newPage();
    const errors=[]; let posts=0;
    page.on('pageerror',error=>errors.push(error.message));
    page.on('request',request=>{if(request.url().endsWith('/admin/principals') && request.method()==='POST') posts++;});
    page.setDefaultTimeout(10000);
    const editor=page.locator('#principalsText'), save=page.locator('#savePrincipalsButton');
    const reload=page.locator('#refreshPrincipalsButton'), reset=page.locator('#reloadPrincipalsButton');
    const format=page.locator('#prettyPrincipalsButton');
    const clean=()=>page.getByText('Policy up to date',{exact:true}).waitFor();
    await page.route('**/admin/principals',route=>route.fulfill({status:403,contentType:'application/json',body:JSON.stringify({message:'Fixture access denied'})}));
    await page.goto(origin+'/admin#principals');
    await page.locator('#principalsFeedback:not([hidden])').waitFor();
    assert(await editor.isDisabled()); assert(await save.isDisabled());
    await page.unroute('**/admin/principals'); await reload.click(); await clean();
    assert.equal(await editor.getAttribute('aria-describedby'),'principalsEditorHint principalsValidation');
    assert.equal(await editor.evaluate(el=>el.labels[0].textContent.trim()),'Principal policy JSON');
    const invalid=['', '[', '{}', 'null', '[null]', '[{"id":"","capabilities":[]}]', '[{"id":"alice"}]',
      '[{"id":"alice","capabilities":"execute"}]','[{"id":"alice","capabilities":["introspect"]}]',
      '[{"id":"alice","capabilities":["internal_transport"]}]','[{"id":"alice","capabilities":[],"profile":"actor"}]'];
    const beforeInvalid=posts;
    for(const text of invalid) {
      await editor.fill(text);
      assert(await save.isDisabled(),text);
      assert.equal(await editor.getAttribute('aria-invalid'),'true',text);
      assert(await page.locator('#principalsValidation').isVisible());
    }
    assert.equal(posts,beforeInvalid);
    const first=[{id:'alice',capabilities:['EXECUTE','execute']}];
    await editor.fill(JSON.stringify(first)); assert(await save.isEnabled());
    await save.click(); await clean();
    assert.deepEqual(JSON.parse(await editor.inputValue()),[{id:'alice',capabilities:['execute','public_read']}]);
    assert.equal((await (await context.request.get(origin+'/admin/principals')).json()).principals[0].id,'alice');
    await editor.fill('[]'); assert(await save.isEnabled());
    await save.click(); await clean(); assert.deepEqual(JSON.parse(await editor.inputValue()),[]);
    await editor.fill(JSON.stringify(first)); await save.click(); await clean();
    const baseline=await editor.inputValue();
    await editor.fill(JSON.stringify([{id:'alice',capabilities:['execute','public_read']}]));
    assert(await save.isDisabled(),'Object key order does not change policy values');
    await editor.fill(JSON.stringify(JSON.parse(baseline))); assert(await save.isDisabled());
    assert(await reset.isEnabled()); await format.click(); assert.equal(await editor.inputValue(),baseline);
    const next=[{id:'alice',capabilities:['execute']},{id:'maintainer',capabilities:['admin']}];
    const draft=JSON.stringify(next,null,2);
    await editor.fill(draft);
    page.once('dialog',dialog=>dialog.dismiss()); await reset.click(); assert.equal(await editor.inputValue(),draft);
    page.once('dialog',dialog=>dialog.accept()); await reset.click(); assert.equal(await editor.inputValue(),baseline);
    await editor.fill(draft);
    page.once('dialog',dialog=>dialog.dismiss()); await reload.click(); assert.equal(await editor.inputValue(),draft);
    await page.route('**/admin/principals',async route=>{
      if(route.request().method()==='POST') return route.fulfill({status:500,contentType:'application/json',body:JSON.stringify({message:'Fixture save failed'})});
      await route.continue();
    });
    await save.click(); await page.locator('#principalsFeedback:not([hidden])').waitFor();
    assert.equal(await editor.inputValue(),draft); assert(await save.isEnabled());
    await page.unroute('**/admin/principals');
    await page.route('**/admin/principals',route=>route.fulfill({status:403,contentType:'application/json',body:JSON.stringify({message:'Fixture reload denied'})}));
    page.once('dialog',dialog=>dialog.accept()); await reload.click();
    await page.getByText('Fixture reload denied',{exact:true}).first().waitFor();
    assert.equal(await editor.inputValue(),draft); assert(await editor.isEnabled());
    await page.unroute('**/admin/principals');
    let release, routeHeld;
    const held = new Promise(resolve=>{routeHeld=resolve;});
    await page.route('**/admin/principals',async route=>{
      if(route.request().method()==='POST') await new Promise(resolve=>{release=resolve;routeHeld();});
      await route.continue();
    });
    await save.click();
    await page.waitForFunction(()=>document.querySelector('#principalsText').disabled);
    assert(await reload.isDisabled()); assert(await reset.isDisabled()); assert(await format.isDisabled());
    assert(await page.locator('#reloadAllButton').isDisabled());
    await held; assert.equal(typeof release,'function'); release(); await clean();
    await page.unroute('**/admin/principals');
    const normalized=await editor.inputValue();
    await editor.fill(JSON.stringify(first));
    await page.route('**/admin/principals',route=>route.fulfill({status:200,contentType:'application/json',body:'{}'}));
    await save.click(); await page.locator('#principalsFeedback').filter({hasText:/node returned an unreadable policy/}).waitFor();
    assert.equal(await editor.inputValue(),JSON.stringify(first));
    await page.unroute('**/admin/principals');
    page.once('dialog',dialog=>dialog.accept()); await reload.click(); await clean();
    assert.equal(await editor.inputValue(),normalized);
    await page.locator('[data-tab=config]').click();
    const timeout=page.locator('#config-timeout'), initialTimeout=await timeout.inputValue();
    await timeout.fill('2.125');
    await page.locator('[data-tab=principals]').click(); await editor.fill('[');
    let dialogText=''; page.once('dialog',dialog=>{dialogText=dialog.message();return dialog.dismiss();});
    await page.locator('#reloadAllButton').click();
    assert.match(dialogText,/Config and Principals/); assert.equal(await editor.inputValue(),'[');
    assert.equal(await timeout.inputValue(),'2.125');
    page.once('dialog',dialog=>dialog.accept()); await reset.click();
    await page.locator('[data-tab=config]').click(); await timeout.fill(initialTimeout);
    await page.locator('[data-tab=principals]').click();
    await editor.focus();
    const caret=await editor.evaluate(el=>el.selectionStart);
    await editor.press('ArrowLeft');
    assert.equal(await editor.evaluate(el=>el.selectionStart),caret-1);
    assert.match(await page.locator('#principalsPosition').innerText(),/Line \d+, column \d+/);
    await page.reload(); await clean(); await page.locator('#status').waitFor({state:'hidden'});
    if(process.env.ADMIN_PREVIEW_DIR) fs.mkdirSync(process.env.ADMIN_PREVIEW_DIR,{recursive:true});
    for(const theme of ['dark','light']) {
      await page.locator('#adminTheme [data-theme='+theme+']').click();
      await page.evaluate(()=>scrollTo(0,0)); await page.waitForTimeout(150);
      if(process.env.ADMIN_PREVIEW_DIR) await page.screenshot({path:process.env.ADMIN_PREVIEW_DIR+'/principals-'+theme+'.png',fullPage:true});
    }
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(()=>scrollTo(0,0)); await page.waitForTimeout(150);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert(await editor.evaluate(el=>el.getBoundingClientRect().right<=innerWidth));
    if(process.env.ADMIN_PREVIEW_DIR) await page.screenshot({path:process.env.ADMIN_PREVIEW_DIR+'/principals-mobile.png',fullPage:true});
    assert.deepEqual(errors,[]);
    console.log('Principals: load/denial recovery, schema validation, real save/normalization, formatting/reset, failure preservation, busy controls, combined reload protection, themes and mobile passed');
  } finally {
    try {
      const restored=await context.request.post(origin+'/admin/principals',{data:{principals:original}});
      assert(restored.ok(),'Restore original fixture policy');
    } finally { await browser.close(); }
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
