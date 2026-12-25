'use strict';
// Web Prolog Studio documents (web/vendor/studio/js/documents.js) and the
// editor component's document actions, with fake file system APIs and a fake
// CodeMirror. Phase 4 of docs/EDITOR_UI_PLAN.md.
//   node tests/wasm/studio_documents.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '../..');
const d = require(path.join(root, 'web/vendor/studio/js/documents.js'));

async function main() {
  // Names: SXML Studio's rule, with .pl as the default extension.
  assert.equal(d.documentName(' queens '), 'queens.pl');
  assert.equal(d.documentName('chart.xml'), 'chart.xml');
  assert.equal(d.documentName('notes', '.txt'), 'notes.txt');
  for (const bad of ['', '  ', '.', '..', 'a/b', 'a\\b', 'a:b', 'a*b', 'a?b', 'a"b', 'a<b', 'a|b', 'a\tb', null]) {
    assert.equal(d.documentName(bad), null, JSON.stringify(bad));
  }

  // Kinds follow the extension.
  assert.equal(d.kindForName('02 spaghetti.xml'), 'statechart');
  assert.equal(d.kindForName('chart.SXML'), 'statechart');
  assert.equal(d.kindForName('01 queens.pl'), 'prolog');
  assert.equal(d.kindForName('notes.txt'), 'prolog');

  // Dirty state and recovery compare text with line endings normalised.
  const doc = {name: 'q.pl', source: 'a.\nb.\n'};
  assert.equal(d.isDirty(doc, 'a.\r\nb.\r\n'), false);
  assert.equal(d.isDirty(doc, 'a.\n'), true);
  assert.deepEqual(d.recoveryRecord(doc, 'a.\nb.\n'), {name: 'q.pl', source: 'a.\nb.\n', draft: null});
  assert.deepEqual(d.recoveryRecord(doc, 'c.'), {name: 'q.pl', source: 'a.\nb.\n', draft: 'c.'});
  assert.deepEqual(d.restoreRecovery(JSON.stringify(d.recoveryRecord(doc, 'c.'))), {name: 'q.pl', source: 'a.\nb.\n', draft: 'c.'});
  for (const bad of [null, '', '{', '[]', '{"name":"a/b","source":"","draft":null}', '{"name":"a.pl","source":1,"draft":null}',
    '{"name":"a.pl","source":"","draft":2}', '{"name":"a","source":"","draft":null}']) {
    assert.equal(d.restoreRecovery(bad), null, String(bad));
  }

  // Saving: download without the API, the picker with it, a known handle without asking.
  const events = [];
  const env = (extra) => Object.assign({
    URL: {createObjectURL: () => 'blob:1', revokeObjectURL: url => events.push(['revoke', url])},
    Blob: class { constructor(parts, options) { this.text = parts.join(''); this.type = options.type; } },
    document: {createElement: () => ({click() { events.push(['download', this.download, this.href]); }})},
    setTimeout: fn => fn()
  }, extra);
  const handle = name => ({name, createWritable: async () => ({
    write: async blob => events.push(['write', name, blob.text, blob.type]),
    close: async () => events.push(['close', name]),
    abort: async () => events.push(['abort', name])
  })});

  assert.deepEqual(await d.saveFile(env({}), 'q.pl', 'x.'), {name: 'q.pl', handle: null, downloaded: true});
  assert.deepEqual(events.splice(0), [['download', 'q.pl', 'blob:1'], ['revoke', 'blob:1']]);

  const picked = handle('chosen.pl');
  let pickerOptions;
  const withPicker = env({isSecureContext: true, showSaveFilePicker: async options => { pickerOptions = options; return picked; }});
  assert.deepEqual(await d.saveFile(withPicker, 'q.pl', 'x.'), {name: 'chosen.pl', handle: picked, downloaded: false});
  assert.equal(pickerOptions.suggestedName, 'q.pl');
  assert.deepEqual(events.splice(0), [['write', 'chosen.pl', 'x.', 'text/plain;charset=utf-8'], ['close', 'chosen.pl']]);

  const known = handle('known.pl');
  const noPicker = env({isSecureContext: true, showSaveFilePicker: async () => { throw new Error('must not ask'); }});
  assert.deepEqual(await d.saveFile(noPicker, 'q.pl', 'y.', known), {name: 'known.pl', handle: known, downloaded: false});
  assert.deepEqual(events.splice(0), [['write', 'known.pl', 'y.', 'text/plain;charset=utf-8'], ['close', 'known.pl']]);

  const abort = env({isSecureContext: true, showSaveFilePicker: async () => { throw Object.assign(new Error('x'), {name: 'AbortError'}); }});
  assert.equal(await d.saveFile(abort, 'q.pl', 'x.'), null);
  const insecure = env({isSecureContext: false, showSaveFilePicker: async () => picked});
  assert.equal((await d.saveFile(insecure, 'q.pl', 'x.')).downloaded, true, 'no picker outside a secure context');
  const refused = env({isSecureContext: true, showSaveFilePicker: async () => { throw Object.assign(new Error('x'), {name: 'SecurityError'}); }});
  assert.equal((await d.saveFile(refused, 'q.pl', 'x.')).downloaded, true, 'a refused picker falls back to a download');
  events.splice(0);
  const failing = {name: 'bad.pl', createWritable: async () => ({
    write: async () => { throw new Error('disk full'); }, close: async () => {}, abort: async () => events.push(['abort'])})};
  await assert.rejects(d.saveFile(env({}), 'q.pl', 'x.', failing), /disk full/);
  assert.deepEqual(events.splice(0), [['abort']]);

  // Opening: undefined without the API (use the file input), null when cancelled.
  assert.equal(await d.pickFile({}), undefined);
  const file = {getFile: async () => ({name: 'w.pl', text: async () => 'p.\r\nq.\r\n'})};
  assert.deepEqual(await d.pickFile({isSecureContext: true, showOpenFilePicker: async () => [file]}),
    {name: 'w.pl', text: 'p.\nq.\n', handle: file});
  assert.equal(await d.pickFile({isSecureContext: true,
    showOpenFilePicker: async () => { throw Object.assign(new Error('x'), {name: 'AbortError'}); }}), null);

  // The editor component's actions, run against a fake CodeMirror.
  const storage = new Map();
  const context = {console, JSON, Promise, Error, XMLSerializer: class {},
    localStorage: {getItem: k => storage.has(k) ? storage.get(k) : null, setItem: (k, v) => storage.set(k, String(v))},
    setTimeout: fn => 0, clearTimeout() {}, confirm: () => answer, Vue: {markRaw: x => x}};
  let answer = false;
  context.window = context;
  vm.createContext(context);
  for (const file of ['js/sxml-model.js', 'js/documents.js', 'js/document-actions.js', 'js/components/editor.js', 'js/components/shared-db.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, 'web/vendor/studio', file), 'utf8'), context);
  }
  context.WPStudio.confirmAction = () => answer;
  const component = context.WPStudio.components.WpEditorPane;
  const editor = {value: 'edited.', history: 1, focused: 0,
    getValue() { return this.value; }, setValue(v) { this.value = v; }, clearHistory() { this.history = 0; }, focus() { this.focused++; }};
  const pane = Object.assign(component.data(), {editor, $refs: {}, $emit() {}});
  for (const [name, method] of Object.entries(component.methods)) pane[name] = method.bind(pane);
  pane.name = 'old.pl'; pane.source = 'saved.'; pane.dirty = true;

  assert.equal(await pane.replaceDocument('new.pl', 'n.', null), false, 'declining keeps unsaved changes');
  assert.equal(editor.value, 'edited.');
  answer = true;
  assert.equal(await pane.replaceDocument('new.pl', 'n.\r\n', null), true);
  assert.deepEqual([pane.name, pane.source, pane.dirty, editor.value, editor.history], ['new.pl', 'n.\n', false, 'n.\n', 0]);
  assert.deepEqual(JSON.parse(storage.get(d.RECOVERY_KEY)), {name: 'new.pl', source: 'n.\n', draft: null});
  editor.value = 'changed.';
  pane.changed();
  assert.equal(pane.dirty, true);
  assert.equal(pane.saveRecovery(), true);
  assert.deepEqual(JSON.parse(storage.get(d.RECOVERY_KEY)), {name: 'new.pl', source: 'n.\n', draft: 'changed.'});

  // Renaming validates the name and forgets a file handle when the name changes.
  const input = {validity: '', setCustomValidity(v) { this.validity = v; }, reportValidity() {}};
  let closed = 0;
  pane.$refs = {renameInput: input, renameDialog: {close: () => closed++}};
  pane.handle = {name: 'new.pl'};
  pane.renameValue = 'bad/name';
  pane.finishRename();
  assert.ok(input.validity && closed === 0 && pane.name === 'new.pl');
  pane.renameValue = 'queens';
  pane.finishRename();
  assert.deepEqual([pane.name, pane.handle, closed], ['queens.pl', null, 1]);
  assert.equal(JSON.parse(storage.get(d.RECOVERY_KEY)).name, 'queens.pl');

  // Two documents, one per mode: the Web Prolog document and the SXML
  // document, each with its own CodeMirror document and recovery record.
  class Doc { constructor(text) { this.text = text; } getValue() { return this.text; } }
  context.WPClient = {webPrologOverlay: {overlay: {}}};
  const starter = context.SXML.blank();
  assert.ok(starter.startsWith('<!-- Documentation\n\n-->'));
  assert.ok(starter.includes('<statechart version="0.2" initial="s0">'));
  assert.ok(starter.includes('<state id="s0">\n        <go to="s1" on="e0"/>'));
  assert.ok(starter.includes('<state id="s1"/>'));
  assert.deepEqual(starter.match(/^[?]-[^.]+[.]/gm).map(q => q.replace(/\s+/g, ' ')), [
    '?- statechart_spawn(Pid, [ src_text(<editor>) ]).',
    '?- $Pid ! e0.',
    '?- statechart_halt($Pid, Reply, 1).'
  ]);
  const cm = {doc: new Doc('p.\n'), setOption() {}, removeLineClass() {}, refresh() {},
    getValue() { return this.doc.getValue(); }, setValue(v) { this.doc.text = v; }, clearHistory() {}, focus() {},
    swapDoc(doc) { const old = this.doc; this.doc = doc; return old; }, removeOverlay() {}, addOverlay() {}};
  const emitted = [];
  const modes = Object.assign(component.data(), {editor: cm, $refs: {}, codeColoring: 'prolog', sxmlColoring: 'xml', problems: [],
    $emit: (...event) => emitted.push(event), $nextTick() {}});
  for (const [name, method] of Object.entries(component.methods)) modes[name] = method.bind(modes);
  for (const [name, getter] of Object.entries(component.computed)) Object.defineProperty(modes, name, {get: getter.bind(modes)});
  storage.clear();
  modes.name = 'family.pl'; modes.source = 'p.\n';
  modes.stash = {name: 'door.sxml', source: '<statechart/>', handle: null, doc: new Doc('<statechart/>')};
  modes.otherName = 'door.sxml';
  assert.deepEqual([modes.mode, modes.kindLabel, modes.chartName], ['prolog', 'Web Prolog', 'door.sxml']);
  assert.deepEqual({...modes.programDocument()}, {label: 'family.pl', kind: 'prolog', text: 'p.\n'});
  assert.deepEqual({...modes.chartDocument()}, {label: 'door.sxml', kind: 'statechart', text: '<statechart/>'});
  cm.setValue('p.\nq.\n');
  modes.changed();
  modes.chartsAvailable = false;
  modes.setMode('statechart');
  assert.equal(modes.mode, 'prolog');
  assert.equal(await modes.replaceDocument('test.xml', '<statechart/>', null), false);
  assert.equal(cm.getValue(), 'p.\nq.\n', 'blocked chart cannot overwrite the program');
  let selected = '';
  modes.$refs.modeProlog = {};
  modes.$refs.modeHub = {click() { selected = 'hub'; }, focus() {}};
  modes.modeKey({key: 'ArrowRight', target: modes.$refs.modeProlog, preventDefault() {}});
  assert.equal(selected, 'hub', 'keyboard navigation skips the absent chart tab');
  modes.chartsAvailable = true;
  modes.setMode('statechart');
  assert.deepEqual([modes.mode, modes.name, cm.getValue(), modes.dirty, modes.otherName, modes.otherDirty, modes.prologDirty],
    ['statechart', 'door.sxml', '<statechart/>', false, 'family.pl', true, true], 'the SXML document is shown');
  assert.deepEqual(JSON.parse(storage.get(d.RECOVERY_KEY)), {name: 'family.pl', source: 'p.\n', draft: 'p.\nq.\n'},
    'the Web Prolog document is kept as it was left');
  assert.deepEqual(emitted.pop(), ['mode-changed', 'statechart']);
  assert.deepEqual({...modes.programDocument()}, {label: 'family.pl', kind: 'prolog', text: 'p.\nq.\n'}, 'the terminal still loads the program');
  assert.equal(modes.documentOptions.recoveryKey, d.SXML_RECOVERY_KEY);
  answer = true;
  await modes.newDocument();
  assert.deepEqual([modes.name, cm.getValue()], ['untitled.xml', starter], 'a new chart');
  assert.equal(JSON.parse(storage.get(d.SXML_RECOVERY_KEY)).name, 'untitled.xml');
  assert.deepEqual(emitted.pop(), ['chart-text', starter]);
  modes.$refs = {renameInput: input, renameDialog: {close() {}}};
  modes.renameValue = 'turnstile';
  modes.finishRename();
  assert.equal(modes.name, 'turnstile.xml', 'an SXML name gets .xml');
  // A Prolog file opened in SXML mode goes to the Web Prolog tab.
  assert.equal(await modes.replaceDocument('queens.pl', 'q.', null), true);
  assert.deepEqual([modes.mode, modes.name, cm.getValue(), modes.otherName], ['prolog', 'queens.pl', 'q.', 'turnstile.xml']);
  // Declined, the tab that was shown comes back.
  cm.setValue('edited.');
  modes.changed();
  answer = false;
  assert.equal(await modes.replaceDocument('other.pl', 'o.', null), false);
  assert.equal(modes.mode, 'prolog');
  modes.setMode('statechart');
  answer = false;
  assert.equal(await modes.replaceDocument('elsewhere.pl', 'e.', null), false, 'the Web Prolog tab has unsaved changes');
  assert.deepEqual([modes.mode, modes.name], ['statechart', 'turnstile.xml']);

  // The browser node's shared database pane has the same actions, with a
  // recovery record of its own.
  const shared = context.WPStudio.components.WpSharedDb;
  const sharedEditor = {value: 'shared.', getValue() { return this.value; }, setValue(v) { this.value = v; },
    historySize() { return {undo: 0, redo: 0}; }, clearHistory() {}, focus() {}};
  const sharedPane = Object.assign(shared.data(), {editor: sharedEditor, $refs: {}, $emit() {}});
  for (const [name, method] of Object.entries(shared.methods)) sharedPane[name] = method.bind(sharedPane);
  for (const name of ['newDocument', 'openDocument', 'saveDocument', 'saveDocumentAs', 'startRename', 'finishRename']) {
    assert.equal(typeof sharedPane[name], 'function', name);
  }
  assert.equal(sharedPane.name, 'shared_db.pl');
  answer = true;
  await sharedPane.newDocument();
  assert.deepEqual([sharedPane.name, sharedEditor.value], ['untitled_shared.pl', '']);
  assert.deepEqual(JSON.parse(storage.get('wps.sharedDoc.v1')), {name: 'untitled_shared.pl', source: '', draft: null});
  assert.equal(JSON.parse(storage.get(d.RECOVERY_KEY)).name, 'queens.pl', 'the program keeps its own record');
  assert.equal(context.WPStudio.sharedDbNameForNode('N3'), 'shared_db_n3.pl');
  assert.equal(context.WPStudio.sharedDbNameForNode('localhost:3063'), 'shared_db_localhost_3063.pl');

  console.log('Web Prolog Studio documents: naming, recovery, open, save and rename check out, in both editors and both modes');
}

main().catch(error => { console.error(error); process.exit(1); });
