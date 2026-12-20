// Run only on an isolated fixture. Issues/revokes real tokens; never records secrets.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
(async()=>{
 const origin=process.env.ADMIN_TEST_ORIGIN;assert(origin,'Set an isolated ADMIN_TEST_ORIGIN');
 const browser=await chromium.launch({channel:'chrome'});const context=await browser.newContext({viewport:{width:1440,height:1080}});
 try{
  const page=await context.newPage();page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',()=>errors.push('Page error'));
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.copyReceived=typeof value==='string' && value.length>0;}}}));
  const principal=page.locator('#token-principal'),expiry=page.locator('#token-expires'),issue=page.locator('#issueTokenButton');
  const refresh=page.locator('#refreshTokensButton'),secret=page.locator('#tokenSecretValue');
  const clean=()=>page.getByText('Tokens up to date',{exact:true}).waitFor();
  await page.route('**/admin/tokens',r=>r.fulfill({status:403,contentType:'application/json',body:'{}'}));
  await page.goto(origin+'/admin#tokens');await page.locator('#tokensFeedback:not([hidden])').waitFor();assert(await principal.isDisabled());
  await page.unroute('**/admin/tokens');await refresh.click();await clean();
  assert(await issue.isDisabled());await principal.fill('ci-preview');await expiry.fill('0');assert(await issue.isDisabled());
  await expiry.fill('-1');assert(await issue.isDisabled());await expiry.fill('60.5');await page.locator('#token-label').fill('Synthetic build client');
  await issue.click();await page.locator('#tokenSecretPanel:not([hidden])').waitFor();
  assert.equal(await secret.getAttribute('type'),'password');assert((await secret.inputValue()).length>0);
  let credential=await secret.inputValue();
  assert.equal(await page.evaluate(value=>JSON.stringify({...localStorage,...sessionStorage}).includes(value),credential),false);
  await page.locator('#copyTokenSecret').click();await page.getByText('Token copied.',{exact:true}).waitFor();assert(await page.evaluate(()=>window.copyReceived));
  await page.locator('#revealTokenSecret').click();assert.equal(await secret.getAttribute('type'),'text');
  await page.locator('#revealTokenSecret').click();assert.equal(await secret.getAttribute('type'),'password');
  await page.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw new Error('Denied');};});
  await page.locator('#copyTokenSecret').click();await page.getByText(/Copy unavailable/).waitFor();
  await refresh.click();await clean();assert((await secret.inputValue()).length>0);
  const meta=(await (await context.request.get(origin+'/admin/tokens')).json()).tokens;
  assert.equal(JSON.stringify(meta).includes(credential),false);credential='';
  const token=meta.find(t=>t.label==='Synthetic build client' && !t.revoked);assert(token);
  assert(Math.abs(token.expires_at-token.created_at-60.5)<.01,'Fractional expiry is preserved');
  page.once('dialog',d=>d.dismiss());await issue.click();assert(await page.locator('#tokenSecretPanel').isVisible());
  await page.locator('[data-tab=config]').click();assert.equal((await secret.inputValue()).length,0);
  await page.locator('[data-tab=tokens]').click();assert(await page.locator('#tokenSecretPanel').isHidden());
  await page.route('**/admin/tokens',async route=>route.request().method()==='POST'?route.fulfill({status:500,contentType:'application/json',body:'{}'}):route.continue());
  await issue.click();await page.locator('#tokensFeedback:not([hidden])').waitFor();assert.equal(await principal.inputValue(),'ci-preview');assert(await issue.isDisabled());
  await page.unroute('**/admin/tokens');await refresh.click();await clean();assert(await issue.isEnabled());
  let release,entered;const held=new Promise(resolve=>{entered=resolve;});
  await page.route('**/admin/tokens',async route=>{if(route.request().method()==='POST')await new Promise(resolve=>{release=resolve;entered();});await route.continue();});
  await issue.click();await held;assert(await principal.isDisabled());assert(await refresh.isDisabled());
  await page.locator('[data-tab=config]').click();await page.locator('[data-tab=tokens]').click();release();
  await clean();assert.equal((await secret.inputValue()).length,0);assert(await page.locator('#tokenSecretPanel').isHidden());
  await page.unroute('**/admin/tokens');
  await issue.click();await page.locator('#tokenSecretPanel:not([hidden])').waitFor();
  await page.locator('#dismissTokenSecret').click();assert.equal((await secret.inputValue()).length,0);
  await page.route('**/admin/tokens',route=>route.fulfill({status:200,contentType:'application/json',body:'{}'}));
  await issue.click();await page.locator('#tokensFeedback').filter({hasText:/unreadable/}).waitFor();assert(await issue.isDisabled());assert.equal((await secret.inputValue()).length,0);
  await page.unroute('**/admin/tokens');await refresh.click();await clean();
  await issue.click();await page.locator('#tokenSecretPanel:not([hidden])').waitFor();
  await page.route('**/admin/tokens',r=>r.fulfill({status:403,contentType:'application/json',body:'{}'}));
  await refresh.click();await page.locator('#tokensFeedback:not([hidden])').waitFor();assert.equal((await secret.inputValue()).length,0);assert(await principal.isDisabled());
  await page.unroute('**/admin/tokens');await refresh.click();await clean();
  await page.locator('#tokensSearch').fill('Synthetic build client');assert(await page.locator('[data-token-row]:visible').count()>0);
  await page.locator('#tokensSearch').fill('unmatched-fixture-name');assert(await page.getByText('No tokens match these filters.',{exact:true}).isVisible());
  await page.locator('#tokensSearch').fill('');
  const revoke=page.locator('[data-revoke-token="'+token.id+'"]');
  page.once('dialog',d=>d.dismiss());await revoke.click();assert(await revoke.isEnabled());
  await page.route('**/admin/tokens?*',route=>route.fulfill({status:500,contentType:'application/json',body:'{}'}));
  page.once('dialog',d=>d.accept());await revoke.click();await page.locator('#tokensFeedback:not([hidden])').waitFor();assert(await revoke.isEnabled());
  await page.unroute('**/admin/tokens?*');page.once('dialog',d=>d.accept());await revoke.click();await page.locator('[data-token-row="'+token.id+'"] .is-revoked').waitFor();assert(await revoke.isDisabled());
  await page.route('**/admin/tokens',route=>route.fulfill({status:500,contentType:'application/json',body:'{}'}));
  await refresh.click();await page.getByText('Token list stale',{exact:true}).waitFor();assert(await page.locator('[data-token-row]').count()>0);
  await page.unroute('**/admin/tokens');
  await context.request.post(origin+'/admin/tokens',{data:{principal:'expired-preview',capabilities:['public_read'],expires_in:.01,label:'Synthetic expired client'}});
  await page.waitForTimeout(100);await refresh.click();await clean();
  await page.locator('#tokensFilter').selectOption('expired');assert(await page.locator('[data-token-row]:visible').count()>0);
  await page.locator('#tokensFilter').selectOption('all');
  await page.locator('[data-tab=config]').click();await page.locator('[data-tab=tokens]').click();
  assert.equal((await secret.inputValue()).length,0);assert(await page.locator('#tokenSecretPanel').isHidden());
  await page.locator('#status').waitFor({state:'hidden'});
  if(process.env.ADMIN_PREVIEW_DIR)fs.mkdirSync(process.env.ADMIN_PREVIEW_DIR,{recursive:true});
  for(const theme of ['dark','light']){
   await page.locator('#adminTheme [data-theme='+theme+']').click();await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(150);
   if(process.env.ADMIN_PREVIEW_DIR)await page.screenshot({path:process.env.ADMIN_PREVIEW_DIR+'/tokens-'+theme+'.png',fullPage:true});
  }
  await page.setViewportSize({width:390,height:844});await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(150);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(process.env.ADMIN_PREVIEW_DIR)await page.screenshot({path:process.env.ADMIN_PREVIEW_DIR+'/tokens-mobile.png',fullPage:true});
  assert.deepEqual(errors,[]);console.log('Tokens: real issuance/expiry/revocation, copy/reveal/clear, no browser storage, validation, failure/denial recovery, busy controls, filters and responsive themes passed');
 }finally{
  try{const json=await (await context.request.get(origin+'/admin/tokens')).json();for(const t of json.tokens||[])if(!t.revoked)await context.request.delete(origin+'/admin/tokens?id='+encodeURIComponent(t.id));}finally{await browser.close();}
 }
})().catch(error=>{const frame=String(error.stack||'').split('\n').filter(line=>/^\s+at /.test(line)).find(line=>line.includes('admin_tokens.cjs:'));console.error('Tokens browser suite failed; secret-safe location: '+(frame||'unknown'));process.exitCode=1;});
