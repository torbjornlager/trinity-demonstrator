'use strict';
// Web Prolog Studio examples panel and opening examples in the editor, with
// a fake fetch serving an index built from this repository's examples, as the
// static build does. Phase 4 of docs/EDITOR_UI_PLAN.md.
//   node tests/wasm/studio_examples.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '../..');
const list = folder => fs.readdirSync(path.join(root, 'examples', folder)).filter(n => !n.startsWith('.')).sort();
const index = {
  actors: list('actors').map(name => ({name, url: '/examples/actors/' + encodeURIComponent(name), kind: 'prolog'})),
  statecharts: list('statecharts').filter(n => n !== 'game.xml')
    .map(name => ({name, url: '/examples/statecharts/' + encodeURIComponent(name), kind: 'statechart'})),
  swi_wasm: []
};

function load(host, fetch) {
  const context = {console, JSON, Promise, Error, URL, TrinityHost: host, fetch, Vue: {markRaw: x => x}};
  context.window = context;
  vm.createContext(context);
  for (const file of ['web/vendor/wp-client/examples.js', 'web/vendor/wp-client/web-prolog-overlay.js', 'web/vendor/studio/js/documents.js',
    'web/vendor/studio/js/document-actions.js', 'web/vendor/studio/js/components/examples.js', 'web/vendor/studio/js/components/editor.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, {filename: file});
  }
  return context;
}
function instance(component, extra) {
  const self = Object.assign(component.data(), {$emit() {}}, extra || {});
  for (const [name, method] of Object.entries(component.methods || {})) self[name] = method.bind(self);
  for (const [name, getter] of Object.entries(component.computed || {})) {
    Object.defineProperty(self, name, {get: getter.bind(self)});
  }
  return self;
}
const ok = body => Promise.resolve({ok: true, json: async () => body, text: async () => body});

async function main() {
  // On a node: the index comes from /examples_index, and tutorials are node routes.
  let requested;
  let context = load({isStatic: false}, url => { requested = url; return ok(index); });
  let panel = instance(context.WPStudio.components.WpExamplesPanel);
  await panel.load();
  assert.equal(requested, '/examples_index');
  assert.equal(panel.loading, false);
  const [prolog, sxml] = panel.groups;
  assert.equal(prolog.title, 'Web Prolog code');
  assert.ok(prolog.examples.some(e => e.name === '01 queens.pl'));
  assert.ok(!prolog.examples.some(e => e.name === '21 model-actor.pl'), 'experimental examples stay hidden');
  assert.ok(sxml.examples.some(e => e.name === '02 spaghetti.xml'));
  assert.ok(!sxml.examples.some(e => e.name === '15 spawn-server.xml'));
  assert.deepEqual(Array.from(panel.tutorials, t => t.href), ['/actor-profile-tutorial', '/actor-api-tutorial']);
  assert.equal(panel.title(prolog.examples[0]), 'Open 01 queens.pl in the editor');
  // Only the mode's examples are listed, without their extensions.
  panel.mode = 'prolog';
  assert.deepEqual(Array.from(panel.shown, g => g.title), ['Web Prolog code']);
  panel.mode = 'statechart';
  assert.deepEqual(Array.from(panel.shown, g => g.title), ['SXML code']);
  assert.deepEqual([panel.label(prolog.examples[0]), panel.label(sxml.examples[1])], ['01 queens', '02 spaghetti']);

  // In the static build: the index file and tutorial pages come from the asset base.
  context = load({isStatic: true, asset: p => '/release/' + p}, url => { requested = url; return ok(index); });
  panel = instance(context.WPStudio.components.WpExamplesPanel);
  await panel.load();
  assert.equal(requested, '/release/examples_index.json');
  assert.deepEqual(Array.from(panel.tutorials, t => t.href), ['/release/actor-profile-tutorial.html', '/release/actor-api-tutorial.html']);

  // A failed index is reported, and Retry loads it again.
  context = load({isStatic: false}, () => Promise.resolve({ok: false, status: 404, statusText: 'Not Found'}));
  panel = instance(context.WPStudio.components.WpExamplesPanel);
  await panel.load();
  assert.equal(panel.error, 'Could not load the examples: 404 Not Found');

  // Opening an example replaces the document, after confirmation if it has changes.
  const queens = fs.readFileSync(path.join(root, 'examples/actors/01 queens.pl'), 'utf8');
  context = load({isStatic: false}, url => {
    requested = url;
    return url.endsWith('queens.pl') ? ok(queens) : Promise.resolve({ok: false, status: 500, statusText: 'Oops'});
  });
  context.localStorage = {getItem: () => null, setItem() {}};
  context.setTimeout = () => 0; context.clearTimeout = () => {};
  let answer = false;
  context.confirm = () => answer;
  const cm = {value: '', mode: null, overlays: 0,
    getValue() { return this.value; }, setValue(v) { this.value = v; }, clearHistory() {}, focus() {},
    setOption(k, v) { if (k === 'mode') this.mode = v; }, addOverlay() { this.overlays++; }, removeOverlay() { this.overlays = 0; }};
  const editor = instance(context.WPStudio.components.WpEditorPane, {editor: cm, codeColoring: 'prolog', sxmlColoring: 'xml'});
  const example = index.actors.find(e => e.name === '01 queens.pl');
  assert.equal(await editor.openExample(example), true);
  assert.equal(requested, example.url);
  assert.deepEqual([editor.name, cm.value, editor.dirty, editor.message], ['01 queens.pl', queens, false, 'Opened example 01 queens.pl']);
  assert.equal(editor.kind, 'prolog');
  editor.applyCodeColoring();
  assert.deepEqual([cm.mode, cm.overlays], [null, 1], 'Web Prolog: the predicate overlay');
  editor.mode = 'statechart';
  editor.applyCodeColoring();
  assert.deepEqual([editor.kind, editor.kindLabel, cm.mode, cm.overlays], ['statechart', 'SXML', 'xml', 0], 'SXML mode: XML mode');
  editor.mode = 'prolog';
  editor.name = 'mine.pl';
  editor.dirty = true;
  assert.equal(await editor.openExample(example), false, 'declined');
  assert.equal(editor.name, 'mine.pl');
  assert.equal(await editor.openExample({name: 'x.pl', url: '/broken'}), false);
  assert.equal(editor.message, 'Could not load x.pl: 500 Oops');

  console.log('Web Prolog Studio examples: index, curation, tutorials and opening examples check out');
}
main().catch(error => { console.error(error); process.exit(1); });
