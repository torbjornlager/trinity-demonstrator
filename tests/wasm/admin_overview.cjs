// Isolated fixture only: exercises real maintenance changes and restores state.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
(async()=>{
 const gateway=process.env.ADMIN_GATEWAY_ORIGIN;
 const origin=gateway || process.env.ADMIN_TEST_ORIGIN;
 assert(origin,'Set an isolated ADMIN_TEST_ORIGIN or ADMIN_GATEWAY_ORIGIN');
 const browser=await chromium.launch({channel:process.env.ADMIN_BROWSER_CHANNEL || 'chrome'});
 const context=await browser.newContext({viewport:{width:1440,height:1080}});
 const api=origin+(gateway?'/nodes/n3':'');
 if(gateway)await context.addCookies([{name:'test_owner',value:'allowed',url:origin}]);
 let page;
 try {
  page=await context.newPage();page.setDefaultTimeout(12000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const ready=()=>page.getByText(/^Overview up to date/).waitFor();
  const refresh=async()=>{await page.locator('#refreshOverviewButton').click();await ready();};
  await page.goto(api+'/admin#overview');await ready();
  assert.equal(await page.locator('#overview input').count(),0,'Startup-only values are not disabled form fields');
  await page.getByText('Accepting work',{exact:true}).waitFor();
  assert(await page.locator('#maintenanceToggleButton').isEnabled());
  assert.match(await page.locator('#versionFooter').innerText(),/SWI-Prolog/);
  // Refreshing Overview must not discard an unsaved Config edit.
  await page.locator('[data-tab=config]').click();await page.getByText('Runtime config applied',{exact:true}).waitFor();
  const initial=await page.locator('#config-timeout').inputValue();await page.locator('#config-timeout').fill('1.375');
  await page.locator('[data-tab=overview]').click();await refresh();
  await page.locator('[data-tab=config]').click();assert.equal(await page.locator('#config-timeout').inputValue(),'1.375');await page.locator('#config-timeout').fill(initial);
  await page.locator('[data-tab=overview]').click();
  // Real write, confirmation cancellation and pending-write interlock.
  page.once('dialog',d=>d.dismiss());await page.locator('#maintenanceToggleButton').click();
  assert.equal((await (await context.request.get(api+'/admin/maintenance')).json()).maintenance,false);
  let release;
  await page.route('**/admin/maintenance',async r=>{if(r.request().method()==='POST')await new Promise(resolve=>{release=resolve;});await r.continue();});
  page.once('dialog',d=>d.accept());await page.locator('#maintenanceToggleButton').click();
  await page.waitForFunction(()=>document.querySelector('#maintenanceToggleButton').textContent==='Applying…');
  assert(await page.locator('#maintenanceToggleButton').isDisabled());assert(await page.locator('#refreshOverviewButton').isDisabled());
  while(!release)await page.waitForTimeout(10);
  release();await page.getByText('Draining',{exact:true}).waitFor();await page.unroute('**/admin/maintenance');
  assert.equal((await (await context.request.get(api+'/admin/maintenance')).json()).maintenance,true);
  if(!gateway)assert.equal((await context.request.get(origin+'/readyz')).status(),503);
  await page.locator('#maintenanceToggleButton').click();await page.getByText('Accepting work',{exact:true}).waitFor();
  if(!gateway)assert.equal((await context.request.get(origin+'/readyz')).status(),200);
  // An unconfirmed write must not imply a known state or allow blind retry.
  await page.route('**/admin/maintenance',async r=>r.request().method()==='POST'?r.fulfill({status:500,body:'Fixture failure'}):r.continue());
  page.once('dialog',d=>d.accept());await page.locator('#maintenanceToggleButton').click();
  await page.locator('#overviewMaintenanceError:not([hidden])').waitFor();assert(await page.locator('#maintenanceToggleButton').isDisabled());
  await page.unroute('**/admin/maintenance');await refresh();
  // Independent read failures hide stale values; other cards remain usable.
  await page.route('**/admin/posture',r=>r.fulfill({status:500,body:'Fixture failure'}));
  await page.locator('#refreshOverviewButton').click();await page.getByText('Some overview data is unavailable. Refresh to retry.',{exact:true}).waitFor();
  assert(await page.locator('#postureBody').isHidden());assert(await page.locator('#overviewLimits').isVisible());assert(await page.locator('#maintenanceToggleButton').isEnabled());
  await page.unroute('**/admin/posture');await refresh();
  await page.route('**/admin/config',r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}));
  await page.route('**/version',r=>r.fulfill({status:500,body:'Fixture failure'}));
  await page.locator('#refreshOverviewButton').click();await page.locator('#overviewLimitsError:not([hidden])').waitFor();await page.locator('#overviewBuildError:not([hidden])').waitFor();
  assert(await page.locator('#overviewLimits').isHidden());assert(await page.locator('#versionFooter').isHidden());assert(await page.locator('#postureBody').isVisible());
  await page.unroute('**/admin/config');await page.unroute('**/version');await refresh();
  await page.route('**/admin/maintenance',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({maintenance:'false'})}));
  await page.locator('#refreshOverviewButton').click();await page.locator('#overviewMaintenanceError:not([hidden])').waitFor();assert(await page.locator('#maintenanceToggleButton').isDisabled());
  await page.unroute('**/admin/maintenance');await refresh();
  await page.route('**/admin/config',async r=>{const response=await r.fetch();const data=await response.json();Object.assign(data,{max_actors:0,max_call_inferences:500000,max_actor_stack_bytes:67108864,max_interaction_log_bytes:10485760,max_interaction_log_backups:0});await r.fulfill({response,json:data});});
  await page.route('**/admin/posture',async r=>{const response=await r.fetch();const data=await response.json();data.ip_blocklist=['<img src=x onerror=alert(1)>'];await r.fulfill({response,json:data});});
  await refresh();assert.equal(await page.locator('#overviewMaxActors').innerText(),'Unlimited');assert.equal(await page.locator('#overviewMaxInferences').innerText(),'500,000');
  assert.match(await page.locator('#overviewMaxStack').innerText(),/64 MiB/);assert.match(await page.locator('#overviewLogBytes').innerText(),/10 MiB/);assert.equal(await page.locator('#overviewLogBackups').innerText(),'None');
  assert.equal(await page.locator('#postureBody img').count(),0);assert.match(await page.locator('#postureBody').innerText(),/<img src=x/);
  await page.unroute('**/admin/config');await page.unroute('**/admin/posture');await refresh();
  const modes=page.getByRole('group',{name:'Colour mode'});
  const out=process.env.ADMIN_PREVIEW_DIR;if(out)fs.mkdirSync(out,{recursive:true});
  const surfaces={};
  for(const mode of ['Dark','Light']){
   await modes.getByRole('button',{name:mode+' mode',exact:true}).click();
   surfaces[mode]=await page.locator('#overview .overview-card').first().evaluate(el=>getComputedStyle(el).backgroundColor);
   if(mode==='Dark')for(const selector of ['#overview .config-help-button','#config .config-help-button'])assert(await page.locator(selector).first().evaluate(el=>{const c=getComputedStyle(el).color.match(/\d+/g).map(Number);return c.slice(0,3).every(n=>n<45);}), 'Help glyphs have dark ink');
   if(out){await page.locator('#status').waitFor({state:'hidden'});await page.screenshot({path:out+'/overview-'+mode.toLowerCase()+'.png',fullPage:true});await page.locator('.hero').screenshot({path:out+'/admin-header-'+mode.toLowerCase()+'.png'});}
  }
  assert.notEqual(surfaces.Dark,surfaces.Light,'Overview card surfaces respond to the shared theme');
  for(const width of [1440,1024,768,390,320]){
   await page.setViewportSize({width,height:844});
   assert(await page.locator('.hero').evaluate(el=>{
    const mode=el.querySelector('.mode-switch').getBoundingClientRect();const hero=el.getBoundingClientRect();
    const controls=[...el.querySelectorAll('button,select,a.button')].filter(c=>c.getBoundingClientRect().width);
    return mode.right<=innerWidth && mode.right>=hero.right-25 && controls.every(c=>{const r=c.getBoundingClientRect();return r.left>=0 && r.right<=innerWidth+1;});
   }), 'Admin appearance sits at the right edge and controls fit at '+width);
   if(gateway)assert(await page.getByRole('combobox',{name:'Admin node'}).evaluate(el=>el.getBoundingClientRect().width<120),'Node selector stays compact');
  }
  await page.setViewportSize({width:390,height:844});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No horizontal overflow at 390px');
  await page.locator('#maintenanceToggleButton').focus();assert(await page.locator('#maintenanceToggleButton').evaluate(el=>el===document.activeElement));
  if(out){await page.screenshot({path:out+'/overview-mobile.png',fullPage:true});await page.locator('.hero').screenshot({path:out+'/admin-header-mobile.png'});}
  assert.deepEqual(errors,[]);console.log('Overview: startup values, independent refresh, maintenance cancel/write/recovery, escaped policy text, themes and mobile passed');
 } finally {
  // Obtain CSRF for gateway cleanup; never leave the isolated node draining.
  if(gateway){const session=await (await context.request.get(origin+'/session')).json();await context.request.post(api+'/admin/maintenance',{data:{enabled:false},headers:{Origin:origin,'X-CSRFToken':session.csrf}});}
  else await context.request.post(api+'/admin/maintenance',{data:{enabled:false}});
  await browser.close();
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
