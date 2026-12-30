'use strict';
// Run with Playwright available on NODE_PATH. All requests stay in the fixture.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {channel:'chrome'});
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    let ids = ['n1', 'n3', 'n4'];
    const submissions = [];
    let reply, fault;
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/discovery-hub') {
        return route.fulfill({path:path.join(__dirname, '../web/discovery-hub.html'), contentType:'text/html'});
      }
      if (url.pathname === '/discovery/nominate') {
        submissions.push(route.request().postDataJSON());
        return reply ? route.fulfill({json:reply}) : route.abort();
      }
      if (url.pathname !== '/call') return route.abort();
      const goal = url.searchParams.get('goal');
      if (fault === 'links' && goal.includes('node_link(')) return route.fulfill({json:{type:'error'}});
      let data = [];
      if (goal.includes('node_directory_row')) {
        if (fault === 'invalid') return route.fulfill({json:{type:'success',data:[{}]}});
        if (fault === 'stall') return;
        if (fault === 'offline') return route.abort();
        if (!ids.length) return route.fulfill({json:{type:'failure'}});
        data = ids.map(Id => ({Id, Status:'up', Profile:'actor', Auth:'open', LastSeen:1,
          Url:'https://' + Id + '.example', Implementation:'SWI-Prolog', Version:'', Description:''}));
      } else if (goal.includes('node_provides')) {
        data = ids.map(Id => ({Id, Predicate:'human/1'}));
      }
      return route.fulfill({json:{type:'success', data}, headers:{'Access-Control-Allow-Origin':'*'}});
    });
    await page.goto('https://n0.elfenbenstornet.se/discovery-hub#demo');
    await page.waitForSelector('#card-n3');
    assert.equal(await page.locator('#demo, #card-n8, #card-n9').count(), 0);
    assert.equal(await page.evaluate(() => links().length), 0);
    assert.equal(await page.isChecked('#ly-dev'), true);
    assert.deepEqual(await page.locator('.layers input').evaluateAll(inputs => inputs.map(input => input.id)),
      ['ly-nodes', 'ly-links', 'ly-dev']);
    assert.equal(await page.locator('#history-toggle, #history-layers, #key-teach').count(), 0);
    assert.equal(await page.isVisible('#ly-dev'), true);
    const developmentCount = await page.evaluate(() => SITES.filter(s => s.kind === 'dev' || s.kind === 'lp').length);
    assert.equal(await page.textContent('#n-dev'), String(developmentCount));
    assert.equal(await page.innerText('#key-dev'), 'Prolog or other LP-systems developed here');
    assert.equal(await page.evaluate(() => SITES.length), developmentCount);
    await page.locator('[data-jump=right]').press('Enter');
    assert.equal(await page.locator(':focus').getAttribute('id'), 'find');
    await page.locator('[data-jump=cards]').press('Enter');
    assert.equal(await page.locator(':focus').getAttribute('data-action'), 'details');
    await page.locator('[data-jump=cap]').press('Enter');
    assert.equal(await page.locator(':focus').getAttribute('id'), 'cap');
    const divider = page.locator('#divider');
    await divider.press('Home');
    assert.equal(await divider.getAttribute('aria-valuenow'), await divider.getAttribute('aria-valuemin'));
    await divider.press('End');
    assert.equal(await divider.getAttribute('aria-valuenow'), await divider.getAttribute('aria-valuemax'));
    await page.locator('#card-n3 [data-locate]').press('Enter');
    assert.equal(await page.locator(':focus').getAttribute('aria-label'), 'Close');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator(':focus').getAttribute('data-locate'), 'n3');
    await page.click('#open-addnode');
    assert.equal(await page.locator(':focus').getAttribute('id'), 'nominate-url');
    assert.match(await page.textContent('#optin-snippet'), /https:\/\/n0\.elfenbenstornet\.se/);
    for (const address of ['', 'http://localhost:3061', 'https://node.example/node_info', 'https://node.example/?token=test']) {
      await page.fill('#nominate-url', address);
      await page.click('#nominate-go');
      assert.ok(await page.innerText('#address-error'));
    }
    assert.equal(submissions.length, 0);
    const address = 'https://node.example';
    await page.fill('#nominate-url', address);
    const submit = async (response, expected) => {
      reply = response;
      await page.click('#nominate-go');
      await page.waitForFunction(text => document.querySelector('#nominate-result').textContent.includes(text), expected);
      assert.equal(await page.inputValue('#nominate-url'), address);
      assert.deepEqual(submissions.at(-1), {url:address});
    };
    await submit({answer:'not_opted_in'}, 'discovery_hubs');
    await submit({answer:'self_url_mismatch', reported:'https://other.example'}, 'https://other.example');
    await submit(null, 'Could not confirm');
    await page.selectOption('#auth', 'private');
    assert.match(await page.innerText('#goal'), /node_auth\(Id, private\)/);
    await submit({answer:'listed', id:'n3'}, 'Listed as n3');
    assert.match(await page.innerText('#show-listing'), /Clear filters/);
    await page.click('#show-listing');
    assert.equal(await page.locator(':focus').getAttribute('data-locate'), 'n3');
    assert.equal(await page.isVisible('#addnode'), false);
    await page.click('#open-addnode');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator(':focus').getAttribute('id'), 'open-addnode');
    assert.equal(await page.getAttribute('#spin', 'aria-pressed'), 'false');
    await page.uncheck('#ly-dev');
    assert.equal(await page.isVisible('#key-dev'), false);
    const search = async text => {
      await page.fill('#find', text);
      await page.press('#find', 'Enter');
    };
    await search('Skärhamn');
    assert.equal(await page.locator('[data-pick]').count(), 3);
    await page.keyboard.press('End');
    assert.equal(await page.locator(':focus').getAttribute('data-pick'), 'n4');
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.locator(':focus').getAttribute('data-pick'), 'n3');
    await page.keyboard.press('Enter');
    assert.equal(await page.getAttribute('#card-n3', 'aria-current'), 'true');
    await page.keyboard.press('Escape');
    assert.equal(await page.isVisible('#info'), false);
    assert.equal(await page.locator(':focus').getAttribute('id'), 'find');
    await search('N4');
    assert.equal(await page.getAttribute('#card-n4', 'aria-current'), 'true');
    await search('nowhere-unknown');
    assert.match(await page.innerText('#find-message'), /No match/);
    for (const name of ['SWI-Prolog', 'Picat']) {
      assert.equal(await page.isChecked('#ly-dev'), false);
      await search(name);
      assert.equal(await page.isChecked('#ly-dev'), true);
      await page.click('#home');
      assert.equal(await page.isVisible('#info'), false);
      assert.equal(await page.isVisible('#key-dev'), true);
      assert.equal(await page.inputValue('#find'), '');
      await page.uncheck('#ly-dev');
    }
    await page.click('#browse-cap');
    assert.match(await page.innerText('#cap-list'), /3 nodes/);
    await page.fill('#cap-search', 'HUM');
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.locator(':focus').getAttribute('data-choice'), 'human/1');
    await page.keyboard.press('Enter');
    assert.equal(await page.inputValue('#cap'), 'human/1');
    await page.selectOption('#auth', 'private');
    assert.match(await page.innerText('#cards'), /Remove Access/);
    await page.click('[data-remove="auth"]');
    assert.equal(await page.inputValue('#cap'), 'human/1');
    await page.evaluate(() => runOnHub());
    const answer = await page.innerText('#run-result');
    assert.match(answer, /n1, n3, n4/);
    await page.evaluate(() => tick());
    assert.equal(await page.innerText('#run-result'), answer);
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {value:{writeText: async text => { window.copied = text; }}});
    });
    await page.click('#copy-goal');
    assert.equal(await page.evaluate(() => window.copied), "node_provides(Id, 'human/1').");
    await page.click('#clear');
    assert.equal(await page.innerText('#run-result'), '');
    assert.equal(await page.innerText('#goal'), '?- node_id(Id).');
    await page.fill('#cap', 'counter');
    await page.click('#copy-goal');
    assert.equal(await page.evaluate(() => window.copied), 'node_service(Id, counter).');
    await page.click('#clear');
    await page.fill('#cap', 'human');
    await page.keyboard.press('Tab'); // Clear
    await page.keyboard.press('Tab');
    assert.equal(await page.locator(':focus').innerText(), 'human/1');
    await page.keyboard.press('Enter');
    assert.match(await page.innerText('#goal'), /node_provides.*human\/1/);
    assert.equal(await page.locator('.card').count(), 3);
    await page.fill('#cap', 'other/1');
    await search('n3');
    assert.match(await page.innerText('#find-message'), /outside/);
    await page.click('#home');
    await page.fill('#cap', 'human/1');
    const refresh = () => page.evaluate(() => tick());
    const card = page.locator('#card-n3');
    assert.equal(await page.innerText('#n-links'), '0');
    fault = 'links';
    await refresh();
    assert.ok(await page.isHidden('#ly-links'));
    assert.ok(await page.isVisible('#ly-dev'));
    assert.match(await page.innerText('#status'), /Links unavailable/);
    await card.locator('h3').click();
    for (fault of ['invalid', 'stall', 'offline']) {
      if (fault === 'stall') await page.evaluate(() => { REQUEST_MS = 100; });
      await refresh();
      assert.equal(await page.evaluate(() => MODE), 'offline');
      assert.ok(await card.isVisible());
      assert.match(await card.innerText(), /Last known up/);
      assert.match(await page.innerText('#info'), /Last known up/);
      assert.ok(await page.isVisible('#retry-details'));
      assert.ok(await page.isDisabled('#run'));
      assert.match(await page.innerText('#alert'), /last known register/);
      if (fault === 'stall') assert.match(await page.innerText('#alert'), /timed out/);
      await page.evaluate(() => { REQUEST_MS = 8000; });
      const manual = fault !== 'offline';
      fault = null;
      if (manual) await page.press('#retry-details', 'Enter');
      else await page.evaluate(() => window.dispatchEvent(new Event('online')));
      await page.waitForFunction(() => MODE === 'live' && !polling);
      assert.equal(await page.inputValue('#cap'), 'human/1');
      assert.ok(await page.isEnabled('#run'));
      assert.ok(await page.isHidden('#retry-details'));
      assert.ok(await page.isVisible('#ly-links'));
      assert.equal(await card.getAttribute('aria-current'), 'true');
      assert.doesNotMatch(await page.innerText('#info'), /Last known/);
      if (manual) assert.equal(await page.locator(':focus').getAttribute('id'), 'register-heading');
      assert.equal(await page.innerText('#alert'), '');
    }
    const details = card.locator('details');
    assert.equal(await details.evaluate(el => el.open), false);
    assert.equal(await card.locator('.match mark').innerText(), 'human/1');
    await card.locator('h3').click();
    assert.equal(await card.getAttribute('aria-current'), 'true');
    assert.equal(await page.locator('#info').isVisible(), true);
    await card.locator('summary').press('Enter');
    await refresh();
    assert.equal(await details.evaluate(el => el.open), true);
    assert.equal(await page.locator(':focus').getAttribute('data-action'), 'details');
    assert.equal(await card.locator('.chips mark').innerText(), 'human/1');
    assert.equal(await card.getAttribute('aria-current'), 'true');
    const shell = page.locator('#card-n3 [data-action=shell]');
    assert.equal(await shell.getAttribute('href'), 'https://n3.example/demonstrator');
    assert.equal(await shell.getAttribute('target'), '_blank');
    await shell.focus();
    const original = await shell.elementHandle();
    await refresh();
    await refresh();
    assert.ok(await original.evaluate(el => document.activeElement === el));
    ids = ['n1', 'n4'];
    await refresh();
    assert.equal(await page.locator(':focus').getAttribute('data-locate'), 'n4');
    assert.match(await page.innerText('#register-change'), /n3 left/);
    assert.equal(await page.locator('#info').isVisible(), false);
    ids = [];
    await refresh();
    assert.equal(await page.locator(':focus').getAttribute('id'), 'register-heading');
    assert.match(await page.innerText('#cards'), /No nodes registered/);
    fault = 'offline';
    await refresh();
    assert.equal(await page.evaluate(() => MODE), 'offline');
    assert.match(await page.innerText('#cards'), /last register was empty/);
    ids = ['n1','n3'];
    await page.goto("about:blank");
    fault = null;
    await page.goto('https://n0.elfenbenstornet.se/discovery-hub#demo=1&profileMin=actor&auth=open&capability=human%2F1&node=n3');
    await page.waitForSelector('#card-n3[aria-current=true]');
    assert.equal(await page.inputValue('#cap'), 'human/1');
    assert.equal(await page.inputValue('#auth'), 'open');
    assert.equal(await page.getAttribute('#profile [data-v=actor]', 'aria-pressed'), 'true');
    assert.match(await page.innerText('#info'), /N3/);
    assert.equal(await page.locator('#card-n8, #card-n9').count(), 0);
    console.log('Restored filters and selection, link availability, recovery, empty register, discovery registration, globe search, node picker, capability filters, query results, keyboard suggestions, action links and refresh focus pass');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
