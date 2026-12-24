'use strict';
const {chromium} = require('playwright');
async function smoke(base) {
  const browser = await chromium.launch({channel:'chrome', args:['--enable-unsafe-swiftshader']});
  try {
    console.log(browser.version());
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => {
      if (r.status() >= 400 && r.url().startsWith(base))
        console.warn(r.status(), new URL(r.url()).pathname);
    });
    await page.addInitScript(()=>localStorage.setItem('wps.welcomeDismissed','1'));
    for (const route of ['/admin','/discovery-hub','/studio']) {
      const response = await page.goto(base+route);
      console.log(route,response.status(),await page.title());
      if (!response.ok()) throw Error(route);
    }
    await page.waitForFunction(()=>/^(Ready|More answers)/.test(document.querySelector('#terminal-state')?.textContent.trim()));
    await page.evaluate(()=>{jQuery('.wps-terminal-host').terminal().exec('X is 6*7.');});
    await page.waitForFunction(()=>/42/.test(jQuery('.wps-terminal-host').terminal().get_output()));
    console.log('Studio query passed');
    if (process.argv[3]) {
      await page.goto(process.argv[3]+'/babel/');
      await page.waitForFunction(()=>document.querySelector('#loading')?.hidden);
      console.log('Babel starting scene ready');
    }
    if (errors.length) throw Error(errors.join('\n'));
  } finally {await browser.close();}
}
smoke(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1;});
