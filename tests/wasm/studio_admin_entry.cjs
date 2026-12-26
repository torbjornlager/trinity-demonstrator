// Isolated Studio header: configured Admin entry and shared header layout.
'use strict';
const fs=require('node:fs');const assert=require('node:assert/strict');const {chromium}=require('playwright');const {createServer}=require('../../tools/serve-studio.cjs');const path=require('node:path');
(async()=>{
 const server=createServer({webRoot:path.resolve('web'),target:process.env.STUDIO_NATIVE_ORIGIN||'http://127.0.0.1:53454'});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({channel:process.env.ADMIN_BROWSER_CHANNEL||'chrome'});
 try{
  const p=await b.newPage({viewport:{width:1440,height:1000}});await p.addInitScript(()=>localStorage.setItem('wps.welcomeDismissed','1'));
  await p.route(origin+'/studio*',route=>{
   if(new URL(route.request().url()).pathname!=='/studio')return route.continue();
   const html=fs.readFileSync('web/studio.html','utf8').replace('<head>','<head><script>window.WEB_PROLOG_HOST='+JSON.stringify({mode:'static',nodeUrl:origin,adminUrl:'https://n7.elfenbenstornet.se/nodes/n3/admin'})+';</script>');
   return route.fulfill({contentType:'text/html',body:html});
  });
  await p.goto(origin+'/studio');await p.locator('#studio-admin').waitFor();
  const admin=p.locator('#studio-admin');assert.equal(await admin.getAttribute('href'),'https://n7.elfenbenstornet.se/nodes/n3/admin');
  assert.equal(await admin.getAttribute('target'),'_blank');assert.match(await admin.getAttribute('rel'),/noopener/);
  assert.equal(await admin.evaluate(el=>getComputedStyle(el).textDecorationLine),'none');
  assert((await admin.boundingBox()).width>=76);
  assert(await admin.evaluate(el=>{const icon=el.querySelector('svg').getBoundingClientRect(),label=el.querySelector('.ui-button-label').getBoundingClientRect();return label.left-icon.right>=2 && label.left-icon.right<=6;}));
  const headerRight=async()=>{
   assert(await p.locator('.top-actions').evaluate(el=>{
    const mode=el.querySelector('.mode-switch').getBoundingClientRect();
    return [...el.children].filter(c=>getComputedStyle(c).display!=='none').every(c=>c===el.querySelector('.mode-switch') || c.getBoundingClientRect().right<=mode.left+1);
   }),'Appearance is the rightmost header control');
   assert(await p.locator('.topbar').evaluate(el=>el.scrollWidth<=el.clientWidth && el.getBoundingClientRect().right<=innerWidth+1),'Header fits the viewport at '+p.viewportSize().width);
  };
  for(const mode of ['#mode-prolog','#mode-sxml','#mode-hub']){await p.locator(mode).click();await headerRight();}
  await p.locator('#mode-prolog').click();
  if(!await p.locator('#tab-network').isVisible())await p.locator('#toggle-drawer').click();
  await p.locator('#tab-network').click();await p.locator('#network-summary').waitFor();
  assert.equal(await p.getByRole('link',{name:'Hub page',exact:true}).count(),0);
  const out=process.env.ADMIN_PREVIEW_DIR;if(out)fs.mkdirSync(out,{recursive:true});
  for(const width of [1440,1024,768,390,360,320]){
   await p.setViewportSize({width,height:844});await headerRight();
   const box=await admin.boundingBox();assert(box.x>=0 && box.x+box.width<=width+1,'Admin stays within the header');
   if(out && [1440,390].includes(width)){await p.screenshot({path:out+'/studio-header-'+width+'.png'});await p.locator('.topbar').screenshot({path:out+'/studio-toolbar-'+width+'.png'});}
  }
  await p.goto(origin+'/studio?node=swi-wasm');await p.locator('#node-menu').waitFor();assert.equal(await p.locator('#studio-admin').count(),0);await headerRight();
  await p.unroute(origin+'/studio*');
  await p.addInitScript(hub=>{window.WEB_PROLOG_HOST={localWebHub:hub};},origin);
  for(const suffix of ['', '?node=swi-wasm']){
   await p.goto(origin+'/studio'+suffix);
   await admin.waitFor({timeout:5000});
   assert.equal(await admin.getAttribute('href'),'/admin');
   assert.match(await admin.getAttribute('rel'),/noreferrer/);
   await headerRight();
  }
  console.log('Studio: Admin spacing/link, rightmost appearance in all modes, Network link removal, mobile and browser-node exclusion passed');
 }finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
