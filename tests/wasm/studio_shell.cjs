'use strict';
// Web Prolog Studio page shell (web/studio.html, phase 3 of
// docs/EDITOR_UI_PLAN.md): its assets exist, the copied SXML Studio
// stylesheets match their provenance record, every component registers, and
// every template compiles with the page's own Vue build.
//   node tests/wasm/studio_shell.cjs
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '../..');
const html = fs.readFileSync(path.join(root, 'web/studio.html'), 'utf8');

// Every local stylesheet, script and image the page names is in the repository.
const assets = [...html.matchAll(/(?:href|src|brand-src)="(\/[^"]*)"/g)].map(m => m[1]);
assert.ok(assets.length > 15, 'the page names its assets');
for (const asset of assets) {
  const stem = asset.split(/[?#]/)[0];
  if (stem === '/favicon.ico' || stem === '/demonstrator') continue;
  const file = stem.startsWith('/vendor/') || stem === '/swi_wasm_actor_worker.js' ? path.join(root, 'web', stem)
    : stem.startsWith('/img/') ? path.join(root, stem) : null;
  assert.ok(file, 'unexpected asset path ' + asset);
  assert.ok(fs.existsSync(file), 'missing asset ' + asset);
}
// The browser runtime comes from the tracked links into the pinned package, never a copy.
for (const link of ['web/swi_wasm_actor_worker.js', 'web/vendor/swi-wasm-node.js']) {
  assert.ok(fs.lstatSync(path.join(root, link)).isSymbolicLink(), link + ' is the tracked runtime link');
}
assert.ok(!/swipl-bundle/.test(html), 'the engine is loaded by the runtime, not the page');

// Copied stylesheets are unchanged; Studio's own layout is in wp-studio.css.
const cssDir = path.join(root, 'web/vendor/studio/css');
const provenance = JSON.parse(fs.readFileSync(path.join(cssDir, 'PROVENANCE.json'), 'utf8'));
assert.match(provenance.commit, /^[0-9a-f]{40}$/);
const listed = provenance.files.map(entry => entry.file).sort();
for (const entry of provenance.files) {
  const digest = crypto.createHash('sha256').update(fs.readFileSync(path.join(cssDir, entry.file))).digest('hex');
  assert.equal(digest, entry.sha256, entry.file + ' differs from its SXML Studio copy');
  assert.ok(html.includes('href="/vendor/studio/css/' + entry.file + '"'), entry.file + ' is loaded');
}
for (const entry of provenance.scripts) {
  if ('source_sha256' in entry) {
    assert.match(entry.source_sha256, /^[0-9a-f]{64}$/);
    assert.notEqual(entry.source_sha256, entry.sha256, entry.file + ' is marked as adapted');
    assert.ok(entry.note?.trim(), entry.file + ' explains the local adaptation');
  }
  const digest = crypto.createHash('sha256').update(fs.readFileSync(path.join(cssDir, entry.file))).digest('hex');
  assert.equal(digest, entry.sha256, entry.file + ' differs from its recorded script digest');
  assert.ok(html.includes('src="/vendor/studio/js/' + path.basename(entry.file) + '"'), entry.file + ' is loaded');
}
const cssFiles = fs.readdirSync(cssDir).filter(name => name.endsWith('.css')).sort();
const adminStyles = [
  'admin-shell.css', 'admin-runtime.css', 'admin-activity.css', 'admin-config.css',
  'admin-principals.css', 'admin-tokens.css', 'admin-overview.css', 'admin-doctor.css'
];
assert.deepEqual(cssFiles, [
  ...listed, 'wp-studio.css', 'studio-theme.css', 'admin-access-ended.css', 'admin-discovery.css', ...adminStyles
].sort(), 'only provenance copies and owned Studio/Admin styles');
assert.ok(html.includes('href="/vendor/studio/css/studio-theme.css"'), 'Studio loads the shared palette');
const admin = fs.readFileSync(path.join(root, 'web/admin.html'), 'utf8');
for (const name of ['studio-theme.css', ...adminStyles]) {
  assert.ok(admin.includes('href="/vendor/studio/css/' + name + '"'), 'Admin loads ' + name);
}
const discoveryAdmin = fs.readFileSync(path.join(root, 'web/admin-discovery.html'), 'utf8');
for (const name of ['studio-theme.css', 'admin-shell.css', 'admin-discovery.css']) {
  assert.ok(discoveryAdmin.includes('href="/vendor/studio/css/' + name + '"'), 'Discovery Hub Admin loads ' + name);
}
assert.ok(html.indexOf('wp-studio.css') > Math.max(...listed.map(name => html.indexOf(name))),
  'wp-studio.css comes after the copies');

// Scripts load after what they use.
const order = name => {
  const src = assets.find(asset => asset.split(/[?#]/)[0] === '/vendor/' + name);
  const index = html.indexOf('src="' + src + '"');
  assert.ok(index > 0, name + ' is loaded');
  return index;
};
assert.ok(order('vue.global.prod.js') < order('studio/js/components/icons.js'));
assert.ok(order('codemirror.min.js') < order('codemirror-placeholder.min.js'));
assert.ok(order('codemirror.min.js') < order('codemirror-xml.min.js'));
assert.ok(order('codemirror-xml.min.js') < order('studio/js/components/editor.js'));
for (const dependency of ['studio/js/elk.bundled.js', 'studio/js/sxml-model.js', 'studio/js/diagram-image.js']) {
  assert.ok(order(dependency) < order('studio/js/components/diagram.js'), dependency + ' before the diagram');
}
assert.ok(order('studio/js/elk.bundled.js') < order('studio/js/sxml-diagram.js') &&
  order('studio/js/sxml-model.js') < order('studio/js/sxml-diagram.js'), 'ELK and the model before the diagram module');
for (const dependency of ['studio/js/sxml-model.js', 'studio/js/editor-format.js']) {
  assert.ok(order(dependency) < order('studio/js/components/editor.js'), dependency + ' before the editor');
}
assert.ok(order('wp-client/examples.js') < order('studio/js/components/examples.js'), 'the catalogue before the panel');
assert.ok(html.indexOf('src="/swi_wasm_actor_worker.js"') > 0 &&
  html.indexOf('src="/swi_wasm_actor_worker.js"') < order('swi-wasm-node.js'), 'the promise registry before the runtime');
assert.ok(order('swi-wasm-node.js') < order('wp-client/output-format.js'), 'the runtime before the module made from it');
assert.ok(order('jquery.min.js') < order('jquery.terminal.min.js'));
for (const dependency of ['jquery.terminal.min.js', 'swi-wasm-node.js', 'wp-client/query-text.js', 'wp-client/pid-format.js',
  'wp-client/output-format.js', 'studio/js/toplevel.js']) {
  assert.ok(order(dependency) < order('studio/js/components/terminal.js'), dependency + ' before the terminal');
}
assert.ok(order('swi-wasm-node.js') < order('wp-client/node-info.js') && order('wp-client/examples.js') < order('wp-client/node-info.js'),
  'node-info.js is made from the runtime helpers and the examples');
for (const dependency of ['wp-client/node-info.js', 'wp-client/actor-session.js', 'wp-client/http-request.js', 'wp-client/isotope-session.js', 'wp-client/isobase-session.js']) {
  assert.ok(order(dependency) < order('studio/js/components/terminal.js'), dependency + ' before the terminal');
}
assert.ok(order('studio/js/node.js') > 0, 'the node choice is loaded');
for (const dependency of ['wp-client/log-format.js', 'wp-client/pid-format.js', 'wp-client/output-format.js',
  'studio/js/toplevel.js', 'studio/js/log-store.js']) {
  assert.ok(order(dependency) < order('studio/js/components/logger.js'), dependency + ' before the logger');
}
assert.ok(order('wp-client/log-format.js') < order('studio/js/log-store.js'), 'the log kinds before the store');
for (const dependency of ['codemirror.min.js', 'wp-client/web-prolog-overlay.js', 'studio/js/editor-search.js', 'studio/js/documents.js',
  'studio/js/document-actions.js']) {
  assert.ok(order(dependency) < order('studio/js/components/editor.js'), dependency + ' before the editor');
}
assert.ok(order('studio/js/documents.js') < order('studio/js/document-actions.js'), 'the documents before their actions');
for (const dependency of ['studio/js/editor-search.js', 'studio/js/pane-search.js', 'studio/js/document-actions.js']) {
  assert.ok(order(dependency) < order('studio/js/components/shared-db.js'), dependency + ' before the shared database pane');
}
assert.ok(html.indexOf('href="/vendor/codemirror.min.css"') < html.indexOf('href="/vendor/studio/css/studio.css"'),
  "CodeMirror's stylesheet comes before Studio's, which restyles it");
assert.ok(html.indexOf('href="/vendor/jquery.terminal.min.css"') < html.indexOf('href="/vendor/studio/css/wp-studio.css"'),
  "jquery.terminal's stylesheet comes before Studio's, which restyles it");

// Inline scripts parse.
const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
assert.equal(inline.length, 2);
inline.forEach(code => new vm.Script(code));

// Components load with the page's Vue build and register on WPStudio.
// SXML Studio's model and diagram need a few DOM classes when they load.
const canvas = {getContext: () => ({font: '', measureText: text => ({width: String(text).length * 6})})};
// Vue uses a scratch div to decode template text and attributes containing &.
function scratchDiv() {
  return {set innerHTML(html) {
    const attr = html.match(/^<div foo="(.*)">$/s);
    const value = (attr ? attr[1] : html).replaceAll('&quot;', '"')
      .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
    this.textContent = value;
    this.children = [{getAttribute: () => value}];
  }};
}
const context = {console, URL, XMLSerializer: class {}, DOMParser: class {},
  document: {createElement: tag => tag === 'div' ? scratchDiv() : canvas}};
context.window = context;
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root, 'web/vendor/vue.global.prod.js'), 'utf8') + ';window.Vue = Vue;', context);
const studioScripts = [...html.matchAll(/<script src="(\/vendor\/studio\/js\/[^"]+)"><\/script>/g)].map(m => m[1]);
assert.ok(studioScripts.filter(script => script.includes('/components/')).length >= 9);
for (const script of studioScripts) {
  vm.runInContext(fs.readFileSync(path.join(root, 'web', script.split(/[?#]/)[0]), 'utf8'), context, {filename: script});
}
const components = context.WPStudio.components;
const kebab = name => name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
const registered = new Set(Object.keys(components).map(kebab));

// Every template compiles without errors and only uses registered wp-* components.
const rootTemplate = html.match(/<script type="text\/x-template" id="studio-template">([\s\S]*?)<\/script>/)[1];
const templates = [['studio-template', rootTemplate]].concat(
  Object.entries(components).filter(([, c]) => c.template).map(([name, c]) => [name, c.template]));
// The production compiler does not report unclosed tags, so check nesting too.
const voidTags = new Set(['img', 'input', 'hr', 'br', 'meta', 'link', 'source', 'col', 'wbr']);
function checkNesting(name, template) {
  const open = [];
  for (const m of template.matchAll(/<(\/?)([a-zA-Z][\w-]*)\b[^>]*?(\/?)>/g)) {
    const tag = m[2].toLowerCase();
    if (voidTags.has(tag) || m[3]) continue;
    if (!m[1]) open.push(tag);
    else assert.equal(open.pop(), tag, name + ': </' + tag + '> closes the wrong element');
  }
  assert.deepEqual(open, [], name + ': unclosed elements');
}
assert.throws(() => checkNesting('probe', '<div><span></div>'));
for (const [name, template] of templates) {
  const errors = [];
  context.Vue.compile(template, {onError: error => errors.push(error.message)});
  assert.deepEqual(errors, [], name + ' template compiles');
  checkNesting(name, template);
  for (const tag of template.matchAll(/<(wp-[a-z-]+)/g)) {
    assert.ok(registered.has(tag[1]), name + ' uses unregistered <' + tag[1] + '>');
  }
}
// Every emitted event a component declares is handled where the root uses it.
for (const [name, component] of Object.entries(components)) {
  const tag = '<' + kebab(name);
  if (!rootTemplate.includes(tag) || !component.emits) continue;
  const use = rootTemplate.slice(rootTemplate.indexOf(tag), rootTemplate.indexOf('>', rootTemplate.indexOf(tag)));
  for (const event of component.emits) assert.ok(use.includes('@' + event + '='), name + ' handles ' + event);
}

// The icon component renders Studio's SVG markup for a known and an unknown name.
const h = (tag, props, children) => ({tag, props, children});
const realH = context.Vue.h;
context.Vue.h = h;
const icon = components.WpIcon.render.call({name: 'flow-down'});
assert.equal(icon.tag, 'svg');
assert.equal(icon.props.class, 'ui-icon');
assert.equal(icon.children.length, 2, 'flow icons carry an arrowhead');
assert.equal(components.WpIcon.render.call({name: 'nonexistent'}).children[0].props.d,
  context.WPStudio.iconPaths.state, 'unknown names fall back to the state icon');
context.Vue.h = realH;

// Side panel tabs, settings and the welcome dialog keep SXML Studio's ids, which its CSS targets.
for (const id of ['tab-settings', 'settings', 'right-divider', 'side-panel']) {
  assert.ok(rootTemplate.includes('id="' + id + '"'), '#' + id + ' in the page');
}
assert.ok(components.WpWelcome.template.includes('id="studio-welcome"'));
assert.ok(components.WpSettings.template.includes('id="ui-font-size"'));

console.log('Web Prolog Studio shell: assets, provenance, components and templates check out');
