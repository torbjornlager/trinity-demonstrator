// Read-only Doctor UI checks against an isolated native or OAuth-stub gateway fixture.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');const {chromium}=require('playwright');
(async()=>{
 const gateway=process.env.ADMIN_GATEWAY_ORIGIN,origin=gateway||process.env.ADMIN_TEST_ORIGIN;assert(origin,'Set an isolated fixture origin');
 const api=origin+(gateway?'/nodes/n3':'');const browser=await chromium.launch({channel:process.env.ADMIN_BROWSER_CHANNEL||'chrome'});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:1080}});if(gateway)await context.addCookies([{name:'test_owner',value:'allowed',url:origin}]);
  const page=await context.newPage();page.setDefaultTimeout(12000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let mode='real',hold=true,release,requests=0;
  const mixed={status:'fail',checks:[{id:'tls',status:'ok',message:'Synthetic passed check.'},{id:'custom_check',status:'warn',message:'Synthetic warning; settings are unchanged.'},{id:'sandbox',status:'fail',message:'Synthetic failure for display verification.'}]};
  await page.route('**/admin/doctor',async route=>{
   assert.equal(route.request().method(),'GET');requests++;
   if(hold)await new Promise(resolve=>{release=resolve;});
   if(mode==='error')return route.fulfill({status:500,body:'Fixture failure'});
   if(mode==='denied')return route.fulfill({status:403,body:'Fixture denied'});
   if(mode==='mixed')return route.fulfill({json:mixed});
   if(mode==='passed')return route.fulfill({json:{status:'ok',checks:[{id:'maintenance',status:'ok',message:'Synthetic passed check.'}]}});
   if(mode==='empty')return route.fulfill({json:{status:'ok',checks:[]}});
   if(mode==='invalid')return route.fulfill({json:{status:'ok',checks:[{id:'sandbox',status:'fail',message:'Contradictory status must not appear green.'}]}});
   if(mode==='escaped')return route.fulfill({json:{status:'warn',checks:[{id:'<img src=x onerror=alert(1)>',status:'warn',message:'<script>window.injected=true</script>\n'+('very_long_report_value_'.repeat(30))}]}});
   return route.continue();
  });
  await page.goto(api+'/admin#doctor');await page.locator('#doctorState').getByText('Checking…',{exact:true}).waitFor();
  assert(await page.locator('#refreshDoctorButton').isDisabled());assert.match(await page.locator('#doctorHeroButton').innerText(),/Checking/);
  while(!release)await page.waitForTimeout(10);hold=false;release();
  await page.waitForFunction(()=>document.querySelector('#doctor').getAttribute('aria-busy')==='false');
  const actual=await (await context.request.get(api+'/admin/doctor')).json();assert.equal(await page.locator('#doctorChecks>li').count(),actual.checks.length);
  // Pending refresh is deduplicated when Reload All also requests Doctor.
  mode='mixed';hold=true;release=null;await page.locator('#refreshDoctorButton').click();
  await page.getByText(/^Previous results ·/).waitFor();while(!release)await page.waitForTimeout(10);const count=requests;
  await page.locator('#reloadAllButton').click();await page.waitForTimeout(100);assert.equal(requests,count);hold=false;release();
  await page.getByText('Failures found',{exact:true}).waitFor();
  assert.equal(await page.locator('#doctorFailCount').innerText(),'1');assert.equal(await page.locator('#doctorWarnCount').innerText(),'1');assert.equal(await page.locator('#doctorOkCount').innerText(),'1');
  assert.equal(await page.locator('#doctorChecks>li').first().locator('h4').innerText(),'Sandbox');assert.match(await page.locator('#doctorHeroButton').innerText(),/Failures/);
  await page.waitForFunction(()=>!document.querySelector('#reloadAllButton').disabled);
  await page.locator('[data-tab=config]').click();await page.getByText('Runtime config applied',{exact:true}).waitFor();const before=await page.locator('#config-timeout').inputValue();await page.locator('#config-timeout').fill('1.375');
  await page.locator('#doctorHeroButton').click();assert(await page.locator('#doctor.is-active').isVisible());await page.locator('#refreshDoctorButton').click();await page.getByText('Failures found',{exact:true}).waitFor();
  await page.locator('[data-tab=config]').click();assert.equal(await page.locator('#config-timeout').inputValue(),'1.375');await page.locator('#config-timeout').fill(before);await page.locator('[data-tab=doctor]').click();
  for(const failure of ['error','invalid']){
   mode=failure;await page.locator('#refreshDoctorButton').click();await page.locator('#doctorFeedback:not([hidden])').waitFor();assert.equal(await page.locator('#doctorChecks>li').count(),3);assert.match(await page.locator('#doctorResultsLabel').innerText(),/Previous/);assert.match(await page.locator('#doctorHeroButton').innerText(),/Unavailable/);assert(await page.locator('#refreshDoctorButton').isEnabled());
  }
  if(!gateway){mode='denied';await page.locator('#refreshDoctorButton').click();await page.getByText('Access denied',{exact:true}).waitFor();assert.equal(await page.locator('#doctorChecks').innerText(),'');assert(await page.locator('#doctorCounts').isHidden());}
  mode='passed';await page.locator('#refreshDoctorButton').click();await page.getByText('All checks passed',{exact:true}).waitFor();assert.equal(await page.locator('#doctorOkCount').innerText(),'1');assert.match(await page.locator('#doctorHeroButton').innerText(),/Passed/);
  mode='empty';await page.locator('#refreshDoctorButton').click();await page.getByText('No checks reported',{exact:true}).waitFor();assert(await page.locator('#doctorCounts').isHidden());assert(!/doctor-ok/.test(await page.locator('#doctorHeroButton').getAttribute('class')));
  mode='escaped';await page.locator('#refreshDoctorButton').click();await page.getByText('Warnings found',{exact:true}).waitFor();assert.equal(await page.locator('#doctorChecks img,#doctorChecks script').count(),0);assert.match(await page.locator('#doctorChecks').innerText(),/<script>/);
  await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Long report strings wrap');
  // First-load failure must say unavailable, not remain at Loading or show Passed.
  mode='error';await page.reload();await page.locator('#doctorFeedback:not([hidden])').waitFor();assert.equal(await page.locator('#doctorChecks>li').count(),0);assert.match(await page.locator('#doctorEmpty').innerText(),/No diagnostic report/);
  mode='real';await page.locator('#refreshDoctorButton').click();await page.waitForFunction(()=>document.querySelector('#doctor').getAttribute('aria-busy')==='false');assert.equal(await page.locator('#doctorChecks>li').count(),actual.checks.length);
  const out=process.env.ADMIN_PREVIEW_DIR;if(out)fs.mkdirSync(out,{recursive:true});await page.setViewportSize({width:1440,height:1080});const colors={};
  for(const theme of ['Dark','Light']){await page.getByRole('button',{name:theme+' mode',exact:true}).click();colors[theme]=await page.locator('.doctor-summary').evaluate(el=>getComputedStyle(el).backgroundColor);if(out){if(await page.locator('#status').isVisible())await page.locator('#dismissStatus').click();await page.screenshot({path:out+'/doctor-'+theme.toLowerCase()+'.png',fullPage:true});}}
  assert.notEqual(colors.Dark,colors.Light);
  for(const width of [390,320]){await page.setViewportSize({width,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No horizontal overflow at '+width);}
  await page.setViewportSize({width:390,height:844});await page.locator('#refreshDoctorButton').focus();assert(await page.locator('#refreshDoctorButton').evaluate(el=>el===document.activeElement));if(out)await page.screenshot({path:out+'/doctor-mobile.png',fullPage:true});
  const oldRequests=requests;await page.locator('#refreshDoctorButton').press('Enter');await page.waitForFunction(()=>document.querySelector('#doctor').getAttribute('aria-busy')==='false');assert.equal(requests,oldRequests+1);assert(await page.locator('#refreshDoctorButton').evaluate(el=>el===document.activeElement));
  assert.deepEqual(errors,[]);console.log('Doctor: real reports, status/counts, pending deduplication, preserved edits, stale/error/empty/denial recovery, escaped messages, themes, focus and mobile passed');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
