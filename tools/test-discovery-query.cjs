/* Exercise the page's actual query builder and round-trip names through SWI. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {spawnSync} = require('node:child_process');

const html = fs.readFileSync(path.join(__dirname, '../web/discovery-hub.html'), 'utf8');
const start = html.indexOf('function prologAtom(');
const end = html.indexOf('function applyFilters(', start);
assert.ok(start >= 0 && end > start);
const context = vm.createContext({});
vm.runInContext(html.slice(start, end), context);

assert.equal(context.buildGoal({}), 'node_id(Id)');
assert.equal(context.buildGoal({profileMin:'actor', auth:'open', tier:'curated', capability:'myService_2'}),
  "node_profile_at_least(Id, actor),\n   node_auth(Id, open),\n   node_tier(Id, curated),\n   node_service(Id, myService_2)");
assert.equal(context.buildGoal({capability:'human/1'}), "node_provides(Id, 'human/1')");

for (const capability of ['counter', 'myService_2', 'Counter', '_name', '42', 'two words', 'my-service', "owner's-service",
                          'path\\service', 'human/1', "owner's/2", 'line\nbreak', 'räksmörgås😀']) {
  const goal = context.buildGoal({capability});
  assert.ok(goal.startsWith(capability.includes('/') ? 'node_provides(' : 'node_service('));
  const result = spawnSync(process.env.SWIPL || 'swipl', ['-f','none','-q',
    '-g', "use_module(library(http/json)),read_term(user_input,Term,[variable_names(Vars)])," +
          "Vars=['Id'=_],arg(2,Term,Atom),atom(Atom),atom_string(Atom,Text)," +
          "json_write_dict(current_output,_{value:Text}),halt"],
    {input:goal + '.\n', encoding:'utf8', timeout:5000});
  assert.equal(result.status, 0, result.stderr || String(result.error));
  assert.equal(JSON.parse(result.stdout).value, capability);
}
console.log('Discovery query names round-trip as Prolog atoms');


// Exercise the real page's fetch/merge/render flow: one directory query
// carrying the node-reported fields, then at most three concurrent
// capability queries, with a warning when those cannot be fetched.
async function checkCards(unavailable = false, offline = false) {
  const nodes = {
    n0: ['SWI-Prolog', '10.1.19', '', 'relation'],
    n5: ['Trealla Prolog', '', 'Trealla <port>.', 'actor'],
    n6: ['GNU Prolog', '1.6.0', 'GNU Prolog port of the ISOBASE profile.', 'isobase'],
    n9: ['', '', '', 'isotope']
  };
  const elements = new Map();
  let inflight = 0, maximum = 0, directoryQueries = 0;
  // The page's globe and map are stubbed: only the register's data flow is under test.
  const page = vm.createContext({AbortController, setTimeout, clearTimeout, URLSearchParams, HUB: '', location: {origin:'https://hub.example'},
    locOf: () => ({lat: 0, lng: 0, place: 'Somewhere'}),
    rebuildPlaces() {}, updateGlobe() {},
    document: {getElementById(id) {
      if (!elements.has(id)) elements.set(id, {innerHTML:'', textContent:'', className:''});
      return elements.get(id);
    }},
    fetch: async url => {
      maximum = Math.max(maximum, ++inflight);
      await new Promise(resolve => setImmediate(resolve));
      inflight--;
      const goal = new URLSearchParams(url.split('?')[1]).get('goal');
      let data = [];
      if (goal.includes('node_directory_row')) {
        if (offline) throw new Error("offline");
        directoryQueries++;
        assert.match(goal, /Implementation,Version,Description\)/);
        data = Object.entries(nodes).map(([Id, [impl, ver, desc, Profile]]) =>
          ({Id, Status:Id === 'n6' ? 'down' : 'up', Profile, Auth:'open',
            Url:"'https://" + Id + ".example'", LastSeen:0,
            Implementation:"'" + impl + "'", Version:'"' + ver + '"',
            Description:'"' + desc + '"'}));
      } else if (goal.includes("node_provides(Id, 'human/1')")) {
        data = [{Id: 'n5'}];
      } else if (goal.includes("node_provides(Id, 'absent/1')")) {
        data = [];
      } else if (unavailable) {
        return {ok:true, json:async () => ({type:'error', data:'unavailable'})};
      } else if (goal.includes('node_provides(Id,Predicate)')) {
        data = [{Id:'n5', Predicate:"'human/1'"}];
      }
      return {ok:true, json:async () => ({type:'success', data})};
    }});
  const scriptStart = html.indexOf('var POLL_MS');
  const scriptEnd = html.indexOf('// ---------------------------------------------------------------- add your node', scriptStart);
  assert.ok(scriptStart >= 0 && scriptEnd > scriptStart);
  vm.runInContext(html.slice(scriptStart, scriptEnd), page);
  // This VM has no DOM tree. Browser tests cover keyed card updates and focus.
  page.updateCards = html => { page.document.getElementById('cards').innerHTML = html; };
  const el = id => elements.get(id);
  await page.tick();
  if (offline) {
    assert.equal(page.MODE, 'snapshot');
    assert.equal(page.RAW.length, page.SNAPSHOT.length);
    assert.match(el('status').textContent, /last known/);
    assert.doesNotMatch(el('cards').innerHTML, /card-n[89]/);
    assert.equal(page.links().length, 0);
    page.runOnHub();
    assert.doesNotMatch(el('run-result').innerHTML, /n8|n9/);
    offline = false;
    await page.tick();
    assert.equal(page.MODE, 'live');
    assert.match(el('status').textContent, /4 nodes shown, 3 up/);
    assert.equal(page.RAW.length, 4);
    page.RAW.push({id:'n3', status:'up'}, {id:'n8', status:'up'});
    assert.equal(page.links().length, 0, 'real nodes must not acquire simulated links');
    page.HUB_LINKS = [{from:'n8', to:'n3', kind:'actor'}, {from:'n9', to:'n3', kind:'call'}];
    assert.deepEqual(Array.from(page.links(), l => l.key), ['link:n8>n3', 'link:n9>n3']);
    return;
  }
  assert.ok(page.lastFetch, 'directory polling did not finish');
  assert.equal(directoryQueries, 1);
  assert.ok(maximum <= 3, 'public query concurrency exceeded: ' + maximum);
  const alert = elements.get('alert').innerHTML;
  if (unavailable) {
    assert.match(alert, /incomplete/i);
    page.FILTERS.capability = 'human/1';
    page.render();
    assert.match(el('catalogue').textContent, /Predicate list unavailable/);
    assert.doesNotMatch(el('cards').innerHTML, /No nodes match/);
    assert.match(el('status').textContent, /Matches unknown/);
    await page.runOnHub();
    await page.tick();
    assert.equal(page.shown().length, 1);
    assert.match(el('cards').innerHTML, /card-n5/);
    page.FILTERS.capability = 'absent/1';
    page.render();
    assert.equal(page.confirmed, null);
    await page.runOnHub();
    assert.match(el('cards').innerHTML, /No nodes match/);
    page.FILTERS.capability = 'counter';
    page.render();
    assert.match(el('catalogue').textContent, /Service list unavailable/);
    page.FILTERS.capability = 'human/1';
    unavailable = false;
    await page.tick();
    assert.equal(el('catalogue').textContent, '');
    assert.equal(page.shown().length, 1);
    return;
  }
  assert.equal(alert, '');
  const card = id => page.nodeCard(page.RAW.find(r => r.id === id));
  assert.match(card('n0'), /Show on globe/);
  assert.match(card('n0'), /Shared DB ↗/);
  assert.match(card('n0'), /Open Shell ↗/);
  assert.doesNotMatch(card('n6'), /href=/);
  page.FILTERS.capability = 'human';
  page.render();
  assert.match(el('suggestions').innerHTML, /human\/1/);
  page.FILTERS.profileMin = 'relation';
  page.FILTERS.auth = 'private';
  page.render();
  assert.equal(el('suggestions').innerHTML, '');
  page.FILTERS.auth = '';
  page.RAW[0].services = ['human'];
  page.render();
  assert.equal(el('suggestions').innerHTML, '');
  assert.ok(card('n0').includes('>SWI-Prolog 10.1.19</div>'));
  assert.ok(card('n0').includes('/call (advertised relations only)'));
  assert.ok(card('n5').includes('>Trealla Prolog</div>'));
  assert.ok(card('n5').includes('Trealla &lt;port&gt;.'));
  assert.ok(card('n6').includes('GNU Prolog port of the ISOBASE profile.'));
  assert.ok(!card('n9').includes('class="impl"'), 'no empty engine line');
  assert.ok(!card('n0').includes('registry</span>'), 'no hub-invented badges');
}
(async () => {
  await checkCards();
  await checkCards(true);
  await checkCards(false, true);
  console.log('Discovery cards show only node-reported fields; query bounds pass');
})().catch(error => { console.error(error); process.exitCode = 1; });
