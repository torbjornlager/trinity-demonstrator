'use strict';
// Shared browser preferences (web/vendor/wp-client/preferences.js). The colour
// mode must be read and written exactly as the demonstrator does, so that the
// setting carries over between the demonstrator and Web Prolog Studio. This
// test runs the demonstrator's own functions, cut from the page, side by side
// with the module.
//   node tests/wasm/wp_client_preferences.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const file = path.join(__dirname, '../../web/vendor/wp-client/preferences.js');
const p = require(file);
const html = fs.readFileSync(path.join(__dirname, '../../web/demonstrator.html'), 'utf8');

function fakeBrowser(hostname, cookies, stored, systemDark) {
  const storage = new Map(Object.entries(stored || {}));
  const written = [];
  return {
    written,
    storage,
    env: {
      storage: {
        getItem: key => storage.has(key) ? storage.get(key) : null,
        setItem: (key, value) => storage.set(key, String(value)),
        removeItem: key => storage.delete(key)
      },
      getCookies: () => cookies,
      setCookie: text => written.push(text),
      hostname,
      systemDark: () => systemDark
    }
  };
}

// The demonstrator's theme functions, cut from the page between named markers.
const start = html.indexOf('      function readCookie(name) {');
const end = html.indexOf('      function persistPortalIntroDismissed(hidden) {');
assert.ok(start > 0 && end > start, 'theme functions found in demonstrator.html');
function demonstrator(browser) {
  const window = {
    localStorage: browser.env.storage,
    location: {hostname: browser.env.hostname}
  };
  const document = {};
  Object.defineProperty(document, 'cookie', {
    get: browser.env.getCookies,
    set: browser.env.setCookie
  });
  return Function('window', 'document', 'isLoopbackHost', 'PORTAL_THEME_COOKIE_NAME', 'portalSystemThemeMediaQuery',
    html.slice(start, end) +
    '\nreturn {storedPortalTheme, persistPortalTheme, portalIntroCookieDomains, normalizePortalTheme, resolvedPortalTheme};')(
    window, document,
    host => host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]',
    'wp_theme_mode', {matches: browser.env.systemDark()});
}

const hosts = ['localhost', '127.0.0.1', '[::1]', 'n1', 'trinity.elfenbenstornet.se', 'n7.example.org', 'a.b.c.d', ''];
const cookies = ['', 'wp_theme_mode=dark', 'x=1; wp_theme_mode=light', 'wp_theme_mode=bogus', 'wp_theme_mode=system; y=2'];
const stores = [{}, {'wb.themeMode': 'dark'}, {'wb.themeMode': 'light'}, {'wb.themeMode': 'nonsense'}];
let cases = 0;
for (const host of hosts) {
  for (const cookie of cookies) {
    for (const store of stores) {
      for (const systemDark of [true, false]) {
        const a = fakeBrowser(host, cookie, store, systemDark);
        const b = fakeBrowser(host, cookie, store, systemDark);
        const page = demonstrator(a);
        const prefs = p.create(b.env);
        assert.deepEqual(prefs.theme(), page.storedPortalTheme(), 'stored theme');
        assert.deepEqual([...b.storage], [...a.storage], 'reading copies a valid cookie to storage');
        assert.deepEqual(p.cookieDomains(host), page.portalIntroCookieDomains(host), 'cookie domains');
        for (const next of ['dark', 'light', 'system', 'bogus', undefined]) {
          assert.equal(p.normalizeTheme(next), page.normalizePortalTheme(next));
          assert.equal(p.resolvedTheme(next, systemDark), page.resolvedPortalTheme(next));
          page.persistPortalTheme(next);
          prefs.setTheme(next);
          assert.deepEqual(b.written, a.written, 'theme cookies');
          assert.deepEqual([...b.storage], [...a.storage], 'theme storage');
          cases++;
        }
      }
    }
  }
}

// Studio's own settings are normalised and kept under new keys.
const browser = fakeBrowser('localhost', '', {'wb.themeMode': 'dark'}, false);
const prefs = p.create(browser.env);
assert.deepEqual(prefs.ui(), {fontSize: 100, fontWeight: 500});
assert.deepEqual(prefs.setUi({fontSize: 120, fontWeight: 300}), {fontSize: 120, fontWeight: 300});
assert.deepEqual(prefs.setUi({fontSize: 300, fontWeight: 450}), {fontSize: 100, fontWeight: 500});
const layoutDefaults = {rightWidth: 320, sideTab: 'auto', terminalWidth: 40, chartTerminalWidth: 25,
  sourceWidth: 38, sourceHeight: 50, sharedVisible: false, sharedWidth: 30, mode: 'prolog',
  chartView: 'auto', chartSplit: 'beside'};
assert.deepEqual(prefs.layout(), layoutDefaults);
browser.storage.set(p.LAYOUT_KEY, JSON.stringify({...layoutDefaults, terminalWidth: 42, chartTerminalWidth: 27, sourceWidth: 36}));
assert.deepEqual(prefs.layout(), layoutDefaults, 'adopt the wider preset when the previous widths were unchanged');
browser.storage.set(p.LAYOUT_KEY, JSON.stringify({...layoutDefaults, widthsVersion: 2, terminalWidth: 38, chartTerminalWidth: 24, sourceWidth: 39}));
assert.deepEqual(prefs.layout(), layoutDefaults, 'update the unmodified wrapping-era preset');
const manualWidths = {...layoutDefaults, terminalWidth: 42, chartTerminalWidth: 27, sourceWidth: 36};
prefs.setLayout(manualWidths);
assert.deepEqual(prefs.layout(), manualWidths, 'keep those widths if chosen again');
browser.storage.set(p.LAYOUT_KEY, JSON.stringify({chartView: 'split', chartSplit: 'below', sourceWidth: 50, sourceHeight: 50}));
assert.deepEqual(prefs.layout(), layoutDefaults);
browser.storage.set(p.LAYOUT_KEY, JSON.stringify({chartView: 'split', chartSplit: 'below', sourceWidth: 50, sourceHeight: 62}));
assert.equal(prefs.layout().chartSplit, 'below');
const layout = {rightWidth: 612.4, sideTab: 'network', terminalWidth: 40, chartTerminalWidth: 35.1,
  sourceWidth: 38.26, sourceHeight: 61, sharedVisible: false, sharedWidth: 22.25, mode: 'statechart',
  chartView: 'source', chartSplit: 'below'};
const normalized = {...layout, rightWidth: 612, sourceWidth: 38.3, sharedWidth: 22.3};
assert.deepEqual(prefs.setLayout(layout), normalized);
assert.deepEqual(prefs.layout(), normalized);
assert.deepEqual(prefs.setLayout({rightWidth: 100, sideTab: 'admin', terminalWidth: 1, chartTerminalWidth: 95,
  sourceWidth: 0, sourceHeight: 100, sharedVisible: 'yes', sharedWidth: 100, mode: 'other', chartView: 'other', chartSplit: 'left'}),
  layoutDefaults);
browser.storage.set(p.LAYOUT_KEY, JSON.stringify({examplesVisible: true, rightWidth: 480, sideTab: 'terminal', mode: 'statechart', chartView: 'terminal'}));
assert.deepEqual(prefs.layout(), {...layoutDefaults, rightWidth: 480, mode: 'statechart', chartView: 'diagram'});
browser.storage.set(p.UI_KEY, '{not json');
assert.deepEqual(prefs.ui(), {fontSize: 100, fontWeight: 500});
assert.equal(prefs.welcomeDismissed(), false);
prefs.setWelcomeDismissed(true);
assert.equal(prefs.welcomeDismissed(), true);
prefs.setUi({fontSize: 110, fontWeight: 600});
// Legacy Runner selections use the default tab for the current mode.
browser.storage.set(p.LAYOUT_KEY, JSON.stringify({sideTab: 'runner'}));
assert.equal(prefs.layout().sideTab, 'auto');
// In SXML mode the Inspector is a side panel tab too.
browser.storage.set(p.LAYOUT_KEY, JSON.stringify({sideTab: 'inspector', mode: 'statechart'}));
assert.equal(prefs.layout().sideTab, 'auto');

// Obsolete dialog preferences are ignored and cleared on reset.
browser.storage.set('wps.terminal.v1', JSON.stringify({inputDialog: true}));

// The diagram's spacing (0 to 100 in steps of 5, else 50) and its advanced layout settings.
assert.deepEqual(prefs.diagram(), {horizontalSpacing: 50, verticalSpacing: 50, layout: {}});
assert.deepEqual(prefs.setDiagram({horizontalSpacing: 80, verticalSpacing: 0, layout: {effort: '20'}}),
  {horizontalSpacing: 80, verticalSpacing: 0, layout: {effort: '20'}});
assert.deepEqual(JSON.parse(browser.storage.get(p.DIAGRAM_KEY)), {horizontalSpacing: 80, verticalSpacing: 0, layout: {effort: '20'}});
assert.deepEqual(prefs.setDiagram({horizontalSpacing: 81, verticalSpacing: 120, layout: ['x']}),
  {horizontalSpacing: 50, verticalSpacing: 50, layout: {}});
prefs.setDiagram({horizontalSpacing: 20});
prefs.resetStudio();
assert.equal(browser.storage.has(p.DIAGRAM_KEY), false, 'Reset all settings forgets the diagram\'s settings');
assert.equal(browser.storage.has('wps.terminal.v1'), false);
assert.equal(prefs.welcomeDismissed(), false);
assert.deepEqual(prefs.ui(), {fontSize: 100, fontWeight: 500});
assert.equal(prefs.theme(), 'dark', 'resetting Studio leaves the shared colour mode alone');

// Code colouring uses the demonstrator's key and values; in Studio it is on until turned off.
const colouring = fakeBrowser('localhost', '', {}, false);
const colouringPrefs = p.create(colouring.env);
assert.equal(colouringPrefs.codeColoring(), 'prolog');
assert.equal(colouringPrefs.setCodeColoring('prolog'), 'prolog');
assert.equal(colouring.storage.get('wb.webPrologCodeColoring'), 'prolog');
assert.equal(colouringPrefs.setCodeColoring('none'), 'none');
assert.equal(colouring.storage.get('wb.webPrologCodeColoring'), 'none');
assert.equal(colouringPrefs.setCodeColoring('xml'), 'prolog');
colouring.storage.set('wb.webPrologCodeColoring', 'prolog');
colouringPrefs.resetStudio();
assert.equal(colouringPrefs.codeColoring(), 'prolog', 'resetting Studio leaves shared code colouring alone');
const normalizeCodeColoringValue = Function('return (' +
  html.match(/^          normalizeCodeColoringValue: (function\(kind, value\) \{[\s\S]*?^          \})/m)[1] + ')')();
// A value either page wrote reads the same in both; anything else is on in Studio.
for (const value of ['prolog', 'none']) {
  assert.equal(p.normalizeCodeColoring(value), normalizeCodeColoringValue('prolog', value), 'code colouring ' + value);
}
for (const value of ['xml', 'none']) {
  assert.equal(p.normalizeSxmlColoring(value), normalizeCodeColoringValue('statechart', value), 'SXML colouring ' + value);
}
for (const value of [null, '', 'Prolog']) {
  assert.deepEqual([p.normalizeCodeColoring(value), p.normalizeSxmlColoring(value)], ['prolog', 'xml'], 'colouring on by default: ' + value);
}
assert.equal(colouringPrefs.sxmlColoring(), 'xml');
assert.equal(colouringPrefs.setSxmlColoring('none'), 'none');
assert.equal(colouringPrefs.setSxmlColoring('xml'), 'xml');
assert.equal(colouring.storage.get('wb.sxmlCodeColoring'), 'xml');

// The logger's visible kinds use the demonstrator's keys, written as its persistLoggerFilters does.
assert.deepEqual(colouringPrefs.storedLogKinds(), {stored: null, version: null});
colouringPrefs.setLogKinds(['info', 'transport']);
assert.deepEqual(colouringPrefs.storedLogKinds(), {stored: '["info","transport"]', version: '2'});
assert.ok(html.includes('window.localStorage.setItem("wb.visibleLogKinds", JSON.stringify(this.visibleLogKinds));') &&
  html.includes('window.localStorage.setItem("wb.visibleLogKindsVersion", "2");'), 'the demonstrator writes the same keys');
colouringPrefs.resetStudio();
assert.equal(colouring.storage.get(p.LOG_KINDS_KEY), '["info","transport"]', 'resetting Studio leaves the shared filters alone');

// apply() sets the demonstrator's attributes and the Studio stylesheets' hooks.
const props = {};
const classes = new Set();
const doc = {
  documentElement: {setAttribute: (k, v) => { props['@' + k] = v; }, style: {setProperty: (k, v) => { props[k] = v; }}},
  body: {classList: {toggle: (c, on) => on ? classes.add(c) : classes.delete(c)}, style: {}}
};
p.apply(doc, 'light', {fontSize: 120, fontWeight: 600});
assert.equal(props['@data-theme'], 'light');
assert.equal(doc.documentElement.style.colorScheme, 'light');
assert.equal(props['--ui-font-scale'], '1.2');
assert.equal(props['--ui-font-weight'], '600');
assert.ok(classes.has('light'));
p.apply(doc, 'dark');
assert.ok(!classes.has('light'));
assert.equal(props['--ui-font-scale'], '1');

// In a browser the module registers on the WPClient global without replacing it.
const window = {WPClient: {other: true}};
vm.runInNewContext(fs.readFileSync(file, 'utf8'), {window});
assert.equal(window.WPClient.other, true);
assert.equal(typeof window.WPClient.preferences.create, 'function');

console.log('wp-client preferences: all checks passed (' + cases + ' theme cases match the demonstrator)');

assert.equal(p.editorView('auto', 1366), 'diagram');
assert.equal(p.editorView('auto', 1600), 'split');
assert.equal(p.editorView('split', 1024), 'split');
