/* Web Prolog Studio editor pane: CodeMirror in the page, holding a Web
   Prolog document and an SXML document, one per mode, chosen by the mode
   tabs at the start of the tab strip; each has its own CodeMirror document
   (so its own undo history) and recovery record. With document
   actions (New, Open, Save, Save as, rename, and recovery of the document
   after a reload, from document-actions.js), an Open submenu, search,
   code colouring and a persistent terminal. XML and Chart are editors
   for the same document. Either can fill the editing area.
   The page keeps the view, the arrangement and the sizes; SXML Studio's
   stylesheets lay them out from body[data-view] and body[data-layout]. The
   node's shared database has its own editor to the left of all that, in the
   "shared" slot, with its own divider, and its own part of the tab strip
   (#shared-tab, which that editor fills); the Shared DB button shows and
   hides it.
   Undo and Redo in the toolbar act on the document shown. In SXML mode
   the diagram edits the SXML document through applyChartEdit (each edit
   one undoable change, so Undo and Redo take back edits made either way;
   the diagram's Ctrl or Command + Z come here as chartHistory), marks its
   selection in the gutter (markChartRange) and hears where the cursor is
   (chart-cursor). An inline chart opens as a document of its own
   (openNested), shown as "↳ title.xml" with a way back to its parent; its
   edits are written back into the parent's <spawn> as SXML Studio writes
   them, and Save, Open, New and rename act on the parent, going back to it
   first. */
(function(root) {
  'use strict';
  var docs = root.WPStudio && root.WPStudio.documents;
  var actions = root.WPStudio && root.WPStudio.documentActions;
  // Each mode's document: its recovery record, names and new text.
  var MODES = {
    prolog: {recoveryKey: docs && docs.RECOVERY_KEY, defaultName: docs && docs.DEFAULT_NAME, extension: '.pl',
      placeholder: 'Write Web Prolog here.'},
    statechart: {recoveryKey: docs && docs.SXML_RECOVERY_KEY, defaultName: docs && docs.SXML_DEFAULT_NAME, extension: '.xml',
      placeholder: 'Write an SXML statechart here.',
      newText: newStatechart}
  };

  function newStatechart() {
    return `<!-- Documentation

-->

<statechart version="0.2" initial="s0">
    <state id="s0">
        <go to="s1" on="e0"/>
    </state>
    <state id="s1"/>
</statechart>


<!-- <examples>

?- statechart_spawn(Pid, [
       src_text(<editor>)
   ]).

?- $Pid ! e0.

?- statechart_halt($Pid, Reply, 1).

-->
`;
  }

  function otherMode(mode) { return mode === 'statechart' ? 'prolog' : 'statechart'; }

  // The spawn elements of inline charts, in document order.
  function chartSpawns(doc) {
    return Array.prototype.slice.call(doc.querySelectorAll('spawn')).filter(function(e) { return e.getAttribute('type') === 'statechart'; });
  }

  // A CodeMirror document's text changed to `text` with one edit: only the
  // part between the common start and end is replaced, so the cursor and
  // the marks elsewhere stay where they are.
  function replaceText(doc, text, origin) {
    var old = doc.getValue();
    var start = 0;
    var end = 0;
    if (old === text) return false;
    while (start < old.length && start < text.length && old[start] === text[start]) start++;
    while (end < old.length - start && end < text.length - start && old[old.length - 1 - end] === text[text.length - 1 - end]) end++;
    doc.replaceRange(text.slice(start, text.length - end), doc.posFromIndex(start), doc.posFromIndex(old.length - end), origin || undefined);
    return true;
  }

  // A nested chart's text put into its <spawn> in the parent's text, as
  // SXML Studio's writeBack; null when the parent no longer has it.
  function nestedInto(parentText, index, text) {
    var parsed = root.SXML.parse(parentText);
    var el = parsed.doc ? chartSpawns(parsed.doc)[index] : null;
    var snap;
    var place;
    if (!el) return null;
    if (root.SXML.dedent(el.textContent) === root.SXML.dedent(text)) return parentText;
    snap = root.SXML.snapshot(parentText, parsed.doc);
    place = snap && snap.map.get(el);
    root.SXML.setNested(parsed.doc, el, text, place ? place.indent : '        ');
    return root.SXML.serialize(parsed.doc, {snapshot: snap,
      spaceSlash: (parentText.match(/" \/>/g) || []).length > (parentText.match(/"\/>/g) || []).length});
  }

  // A mode's document as kept from the last visit, or a new one.
  function storedDocument(mode, storage) {
    var options = MODES[mode];
    var recovered = docs.restoreRecovery(storage('getItem', options.recoveryKey));
    var text;
    if (!recovered) {
      text = options.newText ? options.newText() : '';
      return {name: options.defaultName, source: text, text: text, draft: false, fresh: true};
    }
    return {name: recovered.name, source: recovered.source, bundled: recovered.bundled,
      text: recovered.draft === null ? recovered.source : recovered.draft, draft: recovered.draft !== null};
  }

  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.components.WpEditorPane = {
    name: 'WpEditorPane',
    props: {
      editorPrefs: Object,
      hubOpen: Boolean,
      chartsAvailable: {type: Boolean, default: true},
      codeColoring: {type: String, required: true},
      // The examples Open example offers in each mode: {prolog: [...], statechart: [...]}.
      examples: {type: Object, default: function() { return {prolog: [], statechart: []}; }},
      sxmlColoring: {type: String, required: true},
      // What the shown document holds, for the status line: "4 predicates · 12 clauses".
      stats: {type: String, default: ''},
      // The mode at the start: 'prolog' or 'statechart'; then the mode tabs choose.
      initialMode: {type: String, default: 'prolog'},
      beforeChartChange: Function,
      // Source diagnostics for the current document: [{severity, message, line, key, fatal}].
      problems: {type: Array, default: function() { return []; }},
      // 'source', 'split' or 'diagram'.
      view: {type: String, default: 'split'},
      // 'beside' or 'below'.
      split: {type: String, default: 'beside'},
      // The editor's share of the pane, in per cent, side by side and stacked.
      terminalWidth: {type: Number, default: 40},
      sourceWidth: {type: Number, default: 38},
      sourceHeight: {type: Number, default: 50},
      // The shared database pane: shown, and its share of the pane in per cent.
      sharedVisible: {type: Boolean, default: true},
      sharedWidth: {type: Number, default: 30}
    },
    // mode-changed: 'prolog' or 'statechart'. chart-text: the SXML document's
    // text, soon after it changes. show-problem: a problem was chosen.
    // chart-cursor: the cursor's offset in the SXML document. program-text:
    // the Web Prolog document's {name, text}, soon after a change, for the Queries menu.
    emits: ['chart-edit-attempt', 'show-hub', 'document-changed', 'set-view', 'set-split', 'resize-source', 'toggle-shared', 'resize-shared',
      'mode-changed', 'chart-text', 'chart-name', 'show-problem', 'chart-cursor', 'program-text', 'open-example', 'resize-terminal', 'retry-examples'],
    data: function() {
      var mode = MODES[this.initialMode] ? this.initialMode : 'prolog';
      return Object.assign(actions.data(MODES[mode]), {
        mode: mode,
        // The other mode's name and dirty mark, for its tab.
        otherName: '',
        otherDirty: false,
        // The parents of the nested chart shown, outermost first: [{title}].
        nestedPath: [],
        // What the document shown can undo and redo.
        history: {undo: 0, redo: 0},
        message: '',
        cursor: {line: 1, ch: 1},
        editor: null,
        search: null,
        // The Split menu's position while it is open.
        splitMenuStyle: null,
        // The Open menu's and its Open example submenu's, as SXML Studio's.
        openMenuStyle: null,
        exampleMenuStyle: null,
        tools: [
          {group: 'Document actions', items: [
            {id: 'new', icon: 'file-new', label: 'New document', action: 'newDocument'},
            {id: 'open', icon: 'folder', label: 'Open', action: 'toggleOpenMenu', menu: 'open-menu'},
            // Studio keeps no documents of its own: Save writes a file on this
            // computer (a download where the browser cannot pick one).
            {id: 'save', icon: 'download', label: 'Save to file', action: 'saveDocument',
              title: 'Save to file or download a copy (Ctrl or Command + S)'},
            {id: 'save-as', icon: 'copy', label: 'Save to file as…', title: 'Save to file as… (Ctrl or Command + Shift + S)', action: 'saveDocumentAs'}]}
        ],
        undoTitle: 'Undo edit (Ctrl or Command + Z)',
        redoTitle: 'Redo edit (Ctrl or Command + Shift + Z)'
      });
    },
    computed: {
      kind: function() { return this.mode; },
      chartMode: function() { return this.mode === 'statechart'; },
      prologDirty: function() { return this.chartMode ? this.otherDirty : this.dirty; },
      chartDirty: function() { return this.chartMode ? this.dirty : this.otherDirty; },
      paneLabel: function() { return 'Chart'; },
      // The SXML document's name, whichever mode is shown: a nested chart's
      // own name while it is open.
      chartName: function() { return this.chartMode ? this.shownName : this.otherName; },
      nested: function() { return this.nestedPath.length > 0; },
      shownName: function() { return this.nested ? '↳ ' + this.nestedPath[this.nestedPath.length - 1].title + '.xml' : this.name; },
      backTitle: function() {
        var path = this.nestedPath;
        return path.length ? 'Back to ' + (path.length > 1 ? '↳ ' + path[path.length - 2].title + '.xml' : this.name) : '';
      },
      problemsShown: function() { return this.problems.length > 0; },
      kindLabel: function() { return this.kind === 'statechart' ? 'SXML' : 'Web Prolog'; },
      // The kind, what the document holds (stats, from the page) and where the cursor is.
      footText: function() {
        return this.message || [this.kindLabel, this.stats, 'Line ' + this.cursor.line + ', column ' + this.cursor.ch]
          .filter(Boolean).join(' · ');
      },
      beside: function() { return this.split !== 'below'; },
      splitIcon: function() { return this.beside ? 'split' : 'splitrows'; },
      splitMenuOpen: function() { return !!this.splitMenuStyle; },
      exampleMenuOpen: function() { return !!this.openMenuStyle && !!this.exampleMenuStyle; },
      sharedShare: function() { return Math.round(this.sharedWidth); },
      terminalBasis: function() {
        // Preserve user splits. The old default was 40% for the terminal.
        if (this.chartMode || this.sharedVisible || this.terminalWidth !== 40) return this.terminalWidth + '%';
        return 'clamp(20%, calc(100% - var(--code-width, 60%) - 5px), 70%)';
      },
      sourceShare: function() { return Math.round(this.beside ? this.sourceWidth : this.sourceHeight); },
      dividerLabel: function() {
        var pane = this.paneLabel.toLowerCase();
        return this.beside ? 'Resize editor and ' + pane : 'Resize editor above ' + pane;
      }
    },
    watch: {
      examples: function() { this.refreshExample(); },
      mode: function() { this.refreshExample(); },
      codeColoring: function() { this.applyCodeColoring(); },
      editorPrefs: function(value) { root.WPStudio.documentActions.configureEditor(this.editor, value); },
      sxmlColoring: function() { this.applyCodeColoring(); },
      kind: function() { this.applyCodeColoring(); },
      name: function(name) {
        this.$emit('document-changed', name);
        if (!this.chartMode && this.editor) this.emitProgramText(true);
      },
      chartName: function(name) { this.$emit('chart-name', name); },
      view: function() { this.refreshSoon(); },
      split: function() { this.refreshSoon(); },
      sharedVisible: function() { this.refreshSoon(); },
      problems: function() { this.markErrorLine(); this.refreshSoon(); }
    },
    mounted: function() {
      var self = this;
      var storage = function(method, key, value) { return self.storage(method, key, value); };
      var prolog = storedDocument('prolog', storage);
      var chart = storedDocument('statechart', storage);
      var migrated = false;
      var active;
      var other;
      var shortcuts = {
        'Ctrl-F': function() { self.search.open(); }, 'Cmd-F': function() { self.search.open(); },
        'Ctrl-H': function() { self.search.open(true); }, 'Cmd-Alt-F': function() { self.search.open(true); },
        'Ctrl-S': function() { self.saveDocument(); }, 'Cmd-S': function() { self.saveDocument(); },
        'Shift-Ctrl-S': function() { self.saveDocumentAs(); }, 'Shift-Cmd-S': function() { self.saveDocumentAs(); }
      };
      // Before SXML mode, an SXML document was kept as the one document.
      if (docs.kindForName(prolog.name) === 'statechart' && this.storage('getItem', MODES.statechart.recoveryKey) === null) {
        chart = prolog;
        prolog = storedDocument('prolog', function() { return null; });
        migrated = true;
      }
      active = this.mode === 'statechart' ? chart : prolog;
      other = this.mode === 'statechart' ? prolog : chart;
      this.name = active.name;
      this.source = active.source;
      this.bundled = active.bundled;
      this.checkRecovery = {prolog: !prolog.fresh && !prolog.draft, statechart: !chart.fresh && !chart.draft};
      // The other mode's document, while this one is shown.
      this.stash = root.Vue.markRaw({name: other.name, source: other.source, bundled: other.bundled, handle: null,
        doc: root.CodeMirror.Doc(other.text, null)});
      this.otherName = other.name;
      this.pendingRecovery = other.draft;
      // No Web Prolog document was kept from an earlier visit: the page may open an example.
      this.freshProgram = !!prolog.fresh && !migrated;
      this.otherDirty = docs.isDirty({name: other.name, source: other.source}, other.text);
      this.editor = root.Vue.markRaw(root.CodeMirror(this.$refs.host, {
        value: root.CodeMirror.Doc(active.text, null),
        mode: null,
        screenReaderLabel: this.mode === 'statechart' ? 'Statechart XML source' : 'Prolog source',
        cursorBlinkRate: 0, // editorAccess controls the caret.
        lineNumbers: true,
        lineWrapping: false,
        indentUnit: 4,
        placeholder: MODES[this.mode].placeholder,
        extraKeys: shortcuts
      }));
      this.stopBlink = root.WPStudio.paneSearch.editorAccess(this.editor, 'Source editor');
      root.WPStudio.documentActions.configureEditor(this.editor, this.editorPrefs);
      this.stopLine = root.WPStudio.documentActions.trackLine(this.editor);
      this.search = root.Vue.markRaw(root.SXMLSearch.attach(this.editor));
      this.applyCodeColoring();
      this.editor.on('beforeChange', function() {
        if (self.chartMode) self.$emit('chart-edit-attempt');
      });
      this.editor.on('changes', function() { self.changed(); });
      this.editor.on('cursorActivity', function() {
        var at = self.editor.getCursor();
        self.cursor = {line: at.line + 1, ch: at.ch + 1};
        self.message = '';
        if (self.chartMode && self.editor.hasFocus()) self.$emit('chart-cursor', self.editor.indexFromPos(at));
      });
      // The parent documents of the nested chart shown: [{doc, index}], outermost first.
      this.nest = [];
      this.selectionLines = [];
      this.dirty = docs.isDirty(this.document(), active.text);
      if (migrated) {
        this.saveStash();
        if (this.mode === 'statechart') this.saveRecovery();
        else this.storage('setItem', MODES.prolog.recoveryKey, JSON.stringify(docs.recoveryRecord(this.document(), active.text)));
      }
      this.refreshExample();
      if (active.draft) this.say('Recovered unsaved changes to ' + this.name);
      this.$emit('chart-text', chart.text);
      this.$emit('chart-name', this.chartName);
      this.$emit('program-text', {name: prolog.name, text: prolog.text});
      this.emitHistory();
      this.onPageHide = function() { self.saveRecovery(); };
      this.onBeforeUnload = function(event) {
        if (!self.saveRecovery() && self.dirty) { event.preventDefault(); event.returnValue = ''; }
      };
      root.addEventListener('pagehide', this.onPageHide);
      root.addEventListener('beforeunload', this.onBeforeUnload);
      // The Split menu closes on a click elsewhere, as SXML Studio's popovers.
      this.onDocumentPointer = function(event) {
        var menu = self.$refs.splitMenu;
        var inside = function(ref) { return self.$refs[ref] && self.$refs[ref].contains(event.target); };
        if (self.openMenuStyle && !inside('openMenu') && !inside('exampleMenu') && !self.openButton().contains(event.target)) self.closeOpenMenu();
        if (!self.splitMenuStyle || (menu && menu.contains(event.target)) || self.$refs.splitButton.contains(event.target)) return;
        self.closeSplitMenu();
      };
      root.document.addEventListener('pointerdown', this.onDocumentPointer);
      // Include the line numbers, two 4px text insets and any scrollbar.
      this.measureCodeWidth = function() {
        var cm = self.editor, pane = self.$refs.sourcePane;
        if (!pane.clientWidth) return;
        var chrome = pane.clientWidth - cm.getScrollInfo().clientWidth + cm.getGutterElement().offsetWidth + 8;
        var width = Math.ceil(cm.defaultCharWidth() * (self.chartMode ? 65 : 70) + chrome);
        // A width change also resizes the observed pane. Write outside
        // ResizeObserver delivery so WebKit can finish the current layout.
        root.cancelAnimationFrame(self.widthFrame);
        self.widthFrame = root.requestAnimationFrame(function() {
          var style = self.$refs.row.parentElement.style;
          if (style.getPropertyValue('--code-width') !== width + 'px') style.setProperty('--code-width', width + 'px');
        });
      };
      this.widthObserver = new ResizeObserver(this.measureCodeWidth);
      this.widthObserver.observe(this.$refs.row);
      this.widthObserver.observe(this.$refs.sourcePane);
      this.widthObserver.observe(this.editor.getGutterElement());
      root.setTimeout(function() { self.editor.refresh(); }, 0);
    },
    beforeUnmount: function() {
      this.widthObserver.disconnect();
      root.cancelAnimationFrame(this.widthFrame);
      this.stopBlink();
      this.stopLine();
      root.removeEventListener('pagehide', this.onPageHide);
      root.removeEventListener('beforeunload', this.onBeforeUnload);
      root.document.removeEventListener('pointerdown', this.onDocumentPointer);
      root.clearTimeout(this.recoveryTimer);
      root.clearTimeout(this.chartTimer);
      root.clearTimeout(this.programTimer);
    },
    methods: Object.assign({}, actions.methods, {
      // The shown document's text.
      getText: function() { return this.editor.getValue(); },
      // The Web Prolog document, which the terminal loads, and the SXML
      // document, which src_text(<editor>) sends, whichever mode is shown.
      modeDocument: function(mode) {
        if (!this.editor) return null;
        if (mode === this.mode) return {label: this.shownName, kind: mode, text: this.editor.getValue()};
        return {label: this.stash.name, kind: mode, text: this.stash.doc.getValue()};
      },
      programDocument: function() { return this.modeDocument('prolog'); },
      chartDocument: function() { return this.modeDocument('statechart'); },
      // Shows the other mode's document; the page follows with the panes.
      setMode: function(mode) {
        var shown;
        if (mode === 'statechart' && this.chartsAvailable === false) return;
        if (!MODES[mode] || mode === this.mode || !this.editor) return;
        this.closeSplitMenu();
        this.closeOpenMenu();
        this.closeNested(true);
        this.markChartRange(null);
        root.clearTimeout(this.recoveryTimer);
        // The marked line belongs to the document being put away.
        if (this.errorLine) this.editor.removeLineClass(this.errorLine, 'background', 'err-line');
        this.errorLine = null;
        this.saveRecovery();
        shown = {name: this.name, source: this.source, bundled: this.bundled, handle: this.handle,
          doc: this.editor.swapDoc(this.stash.doc)};
        this.name = this.stash.name;
        this.source = this.stash.source;
      this.bundled = this.stash.bundled;
        this.handle = this.stash.handle;
        this.stash = root.Vue.markRaw(shown);
        this.otherName = shown.name;
        this.otherDirty = this.dirty;
        this.mode = mode;
        this.documentOptions = MODES[mode];
        this.dirty = docs.isDirty(this.document(), this.editor.getValue());
        this.editor.setOption('screenReaderLabel', mode === 'statechart' ? 'Statechart XML source' : 'Prolog source');
        this.editor.setOption('placeholder', MODES[mode].placeholder);
        this.applyCodeColoring();
        this.markErrorLine();
        this.message = this.pendingRecovery ? 'Recovered unsaved changes to ' + this.name : '';
        this.pendingRecovery = false;
        this.$emit('mode-changed', mode);
        this.emitHistory();
        this.refreshSoon();
      },
      // The other mode's recovery record, as setMode last left it.
      saveStash: function() {
        var stash = this.stash;
        var key = MODES[otherMode(this.mode)].recoveryKey;
        this.storage('setItem', key, JSON.stringify(docs.recoveryRecord({name: stash.name, source: stash.source, bundled: stash.bundled}, stash.doc.getValue())));
      },
      // A document goes to the mode of its kind: an SXML file to the SXML
      // tab, anything else to the Web Prolog tab.
      replaceDocument: async function(name, text, handle, creating, bundled) {
        var previous = this.mode;
        var replaced;
        var target = docs.kindForName(name);
        if (target === 'statechart' && this.chartsAvailable === false) {
          this.say('Choose an ACTOR node or SWI-WASM to open a statechart.');
          return false;
        }
        this.setMode(target);
        replaced = await actions.methods.replaceDocument.call(this, name, text, handle, creating, bundled);
        if (!replaced) this.setMode(previous);
        else if (this.chartMode) this.emitChartText(true);
        else this.emitProgramText(true);
        this.emitHistory();
        return replaced;
      },
      // Leave the current chart only after the user accepts replacement.
      beforeReplace: async function() {
        if (this.chartMode && this.beforeChartChange) await this.beforeChartChange();
        this.closeNested(true);
      },
      // Save and rename act on the nested chart’s parent.
      saveDocument: function() { if (this.chartMode) this.$emit('chart-edit-attempt'); this.closeNested(true); return actions.methods.saveDocument.call(this); },
      saveDocumentAs: function() { if (this.chartMode) this.$emit('chart-edit-attempt'); this.closeNested(true); return actions.methods.saveDocumentAs.call(this); },
      startRename: function() { this.closeNested(true); return actions.methods.startRename.call(this); },
      // The recovery record and the dirty mark are the parent's while a nested chart is shown.
      topText: function() { return this.nest && this.nest.length ? this.nest[0].doc.getValue() : this.editor.getValue(); },
      markChanged: function() {
        var self = this;
        this.dirty = docs.isDirty(this.document(), this.topText());
        root.clearTimeout(this.recoveryTimer);
        this.recoveryTimer = root.setTimeout(function() { self.saveRecovery(); }, 400);
      },
      saveRecovery: function() {
        if (this.nest && this.nest.length) this.writeBack();
        try {
          root.localStorage.setItem(this.documentOptions.recoveryKey, JSON.stringify(docs.recoveryRecord({...this.document(), bundled: this.bundled}, this.topText())));
          return true;
        } catch (error) {
          this.say('Automatic recovery unavailable · Save your document before leaving');
          return false;
        }
      },
      // An inline chart of the SXML document shown, as a document of its own.
      openNested: async function(nested) {
        if (!this.chartMode || !this.editor) return;
        await this.beforeChartChange();
        this.writeBack();
        this.markChartRange(null);
        if (this.errorLine) this.editor.removeLineClass(this.errorLine, 'background', 'err-line');
        this.errorLine = null;
        this.nest.push({doc: this.editor.swapDoc(root.CodeMirror.Doc(nested.text, this.editor.getOption('mode'))), index: nested.index});
        this.nestedPath = this.nestedPath.concat([{title: nested.title}]);
        this.say('Opened the nested chart ' + nested.title + ' · its edits go into ' + this.name);
        this.emitChartText(true);
        this.emitHistory();
        this.refreshSoon();
        this.focus();
      },
      // Back to the parent of the nested chart shown; all the way with `all`.
      backToParent: async function() {
        await this.beforeChartChange();
        this.closeNested(false);
      },
      closeNested: function(all) {
        var frame;
        if (!this.nest || !this.nest.length) return;
        this.writeBack();
        this.markChartRange(null);
        if (this.errorLine) this.editor.removeLineClass(this.errorLine, 'background', 'err-line');
        this.errorLine = null;
        do {
          frame = this.nest.pop();
          this.editor.swapDoc(frame.doc);
          this.nestedPath = this.nestedPath.slice(0, -1);
        } while (all && this.nest.length);
        this.dirty = docs.isDirty(this.document(), this.topText());
        this.emitChartText(true);
        this.emitHistory();
        this.refreshSoon();
      },
      // The nested chart's text, into its parent, and so on outwards.
      writeBack: function() {
        var text;
        var i;
        var next;
        root.clearTimeout(this.writeBackTimer);
        this.writeBackTimer = null;
        if (!this.nest || !this.nest.length) return true;
        text = this.editor.getValue();
        for (i = this.nest.length - 1; i >= 0; i--) {
          next = nestedInto(this.nest[i].doc.getValue(), this.nest[i].index, text);
          if (next === null) {
            this.say('The parent no longer has this nested chart · changes stay in this document only');
            return false;
          }
          replaceText(this.nest[i].doc, next, '*nested');
          text = next;
        }
        return true;
      },
      // An edit made in the diagram or the Inspector: one undoable change.
      applyChartEdit: function(text, origin) {
        var doc = this.chartMode ? this.editor.getDoc() : this.stash.doc;
        var scroll = this.editor.getScrollInfo();
        if (!replaceText(doc, text, origin)) return;
        if (this.chartMode) this.editor.scrollTo(scroll.left, scroll.top);
        else this.saveStash();
      },
      // Undo and Redo, of the document shown (each document has its own
      // history): from the toolbar, or from the diagram's keys.
      undoRedo: function(command) {
        if (['undo', 'redo'].indexOf(command) < 0 || !this.editor.historySize()[command]) return;
        this.editor[command]();
      },
      chartHistory: function(command) {
        if (this.chartMode) this.undoRedo(command);
      },
      emitHistory: function() {
        if (this.editor && this.editor.historySize) this.history = this.editor.historySize();
      },
      // The diagram's selection, marked in the gutter as SXML Studio marks
      // it, and scrolled to when asked and none of it is in view.
      markChartRange: function(range) {
        var editor = this.editor;
        var self = this;
        var length;
        var from;
        var to;
        var last;
        var view;
        var top;
        var bottom;
        if (!editor || (!range && !(this.selectionLines || []).length)) return;
        editor.operation(function() {
          self.selectionLines.forEach(function(line) { editor.removeLineClass(line, 'gutter', 'source-selection-gutter'); });
          self.selectionLines = [];
          if (!range || !self.chartMode) return;
          length = editor.getValue().length;
          from = editor.posFromIndex(Math.min(range.start, length));
          to = editor.posFromIndex(Math.min(range.end, length));
          last = to.line > from.line && to.ch === 0 ? to.line - 1 : to.line;
          for (var line = from.line; line <= last; line++) self.selectionLines.push(editor.addLineClass(line, 'gutter', 'source-selection-gutter'));
        });
        if (!range || !range.scroll || !this.chartMode || editor.hasFocus()) return;
        view = editor.getScrollInfo();
        if (!view.clientHeight) return;
        top = editor.charCoords(from, 'local').top;
        bottom = editor.charCoords({line: last, ch: 0}, 'local').bottom;
        if (bottom <= view.top || top >= view.top + view.clientHeight) editor.scrollTo(null, Math.max(0, top - Math.min(60, view.clientHeight / 4)));
      },
      emitChartText: function(now) {
        var self = this;
        root.clearTimeout(this.chartTimer);
        this.chartTimer = null;
        if (now) { this.writeBack(); this.$emit('chart-text', this.editor.getValue()); return; }
        this.chartTimer = root.setTimeout(function() { self.emitChartText(true); }, 250);
      },
      emitProgramText: function(now) {
        var self = this;
        root.clearTimeout(this.programTimer);
        if (now) { this.$emit('program-text', {name: this.name, text: this.editor.getValue()}); return; }
        this.programTimer = root.setTimeout(function() { self.emitProgramText(true); }, 300);
      },
      // An edit not yet passed on goes now: before src_text(<editor>) sends
      // the chart, so that the diagram knows the states it will report.
      flushChartText: function() {
        if (this.chartTimer) this.emitChartText(true);
      },
      // As SXML Studio's Format XML: only well-formed source, as one undoable edit.
      formatSource: function() {
        var source = this.editor.getValue();
        var parsed = root.SXML.parse(source);
        var formatted;
        var cursor;
        var scroll;
        if (parsed.error) { this.say('Cannot format: fix the XML syntax first'); return; }
        try {
          formatted = root.SXMLFormat.format(source, parsed.doc, root.SXML.locate(source, parsed.doc),
            this.editor.getOption('indentUnit'));
        } catch (error) {
          this.say('Could not format XML: ' + error.message);
          return;
        }
        if (formatted === source) { this.say('XML is already formatted'); return; }
        cursor = this.editor.getCursor();
        scroll = this.editor.getScrollInfo();
        this.editor.replaceRange(formatted, {line: 0, ch: 0}, this.editor.posFromIndex(source.length), '*source-format');
        this.editor.setCursor(cursor);
        this.editor.scrollTo(scroll.left, scroll.top);
        this.editor.focus();
        this.say('Formatted XML');
      },
      // Mark the first fatal error in the current document.
      markErrorLine: function() {
        var fatal = this.problems.filter(function(p) { return p.fatal && p.line; })[0];
        if (!this.editor) return;
        if (this.errorLine) this.editor.removeLineClass(this.errorLine, 'background', 'err-line');
        this.errorLine = fatal ? this.editor.getLineHandle(fatal.line - 1) : null;
        if (this.errorLine) this.editor.addLineClass(this.errorLine, 'background', 'err-line');
      },
      // Arrow keys move between the mode tabs, as between the side panel's.
      selectTab: function(mode) {
        if (this.hubOpen !== (mode === 'hub')) this.$emit('show-hub', mode === 'hub');
        if (mode !== 'hub') this.setMode(mode);
      },
      modeKey: function(event) {
        var tabs = [this.$refs.modeProlog, this.$refs.modeChart, this.$refs.modeHub].filter(Boolean);
        var index = tabs.indexOf(event.target);
        if (event.key === 'Home') index = 0;
        else if (event.key === 'End') index = tabs.length - 1;
        else if (event.key === 'ArrowLeft') index = (index + tabs.length - 1) % tabs.length;
        else if (event.key === 'ArrowRight') index = (index + 1) % tabs.length;
        else return;
        event.preventDefault();
        tabs[index].click();
        tabs[index].focus();
      },
      showProblem: function(problem) {
        if (problem.line) {
          this.editor.setCursor(problem.line - 1, 0);
          this.editor.focus();
        }
        this.$emit('show-problem', problem);
      },
      focus: function() { this.editor.focus(); },
      refresh: function() {
        if (!this.editor) return;
        this.editor.refresh();
        if (this.measureCodeWidth) this.measureCodeWidth();
      },
      refreshSoon: function() {
        var self = this;
        this.$nextTick(function() { self.refresh(); });
      },
      setView: function(view) { this.closeSplitMenu(); this.$emit('set-view', view); },
      // Split switches to the split view at once, in its last arrangement;
      // in the split view it opens SXML Studio's menu of the two arrangements.
      splitClicked: function() {
        if (this.view !== 'split' && !this.splitMenuStyle) { this.setView('split'); return; }
        this.openSplitMenu();
      },
      openSplitMenu: function() {
        var self = this;
        var rect;
        if (this.splitMenuStyle) { this.closeSplitMenu(); return; }
        this.closeOpenMenu();
        rect = this.$refs.splitButton.getBoundingClientRect();
        this.splitMenuStyle = {left: Math.max(8, Math.min(rect.left, root.innerWidth - 198)) + 'px', top: (rect.bottom + 6) + 'px'};
        this.$nextTick(function() {
          var menu = self.$refs.splitMenu;
          var item = menu && (menu.querySelector('[aria-checked="true"]') || menu.querySelector('button'));
          if (item) item.focus();
        });
      },
      closeSplitMenu: function() { this.splitMenuStyle = null; },
      chooseSplit: function(split) {
        this.closeSplitMenu();
        this.$emit('set-split', split);
        this.$emit('set-view', 'split');
      },
      splitMenuKey: function(event) {
        var items;
        var at;
        // Not on to the document, where the terminal would take the keys.
        event.stopPropagation();
        if (event.key === 'Escape') {
          event.preventDefault();
          this.closeSplitMenu();
          this.$refs.splitButton.focus();
          return;
        }
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
        event.preventDefault();
        items = Array.prototype.slice.call(this.$refs.splitMenu.querySelectorAll('button'));
        at = items.indexOf(root.document.activeElement);
        items[(at + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
      },
      // Terminal width is independent of the divider between XML and Chart.
      setTerminalSize: function(pixels) {
        var total = this.$refs.row.clientWidth;
        if (!total) return;
        var available = total - this.$refs.sharedPane.offsetWidth;
        var width = Math.min(available - Math.min(300, available * 0.5), Math.max(230, pixels));
        this.$emit('resize-terminal', Math.max(20, Math.min(70, Math.round(width / total * 1000) / 10)));
        this.refreshSoon();
      },
      startTerminalResize: function(event) {
        if (event.button !== 0) return;
        event.preventDefault();
        var self = this, divider = event.currentTarget;
        var start = event.clientX, size = this.$refs.terminalPane.clientWidth;
        function move(e) { self.setTerminalSize(size + start - e.clientX); }
        function end() {
          divider.removeEventListener('pointermove', move);
          divider.removeEventListener('lostpointercapture', end);
        }
        divider.setPointerCapture(event.pointerId);
        divider.addEventListener('pointermove', move);
        divider.addEventListener('lostpointercapture', end);
      },
      resizeTerminalByKey: function(event) {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        this.setTerminalSize(this.$refs.terminalPane.clientWidth + (event.key === 'ArrowLeft' ? 20 : -20));
      },
      // The divider between XML and Chart, with SXML Studio's limits:
      // neither side is squeezed below a minimum, kept as a share of the pane.
      sourcePixels: function() {
        var pane = this.$refs.sourcePane;
        return this.beside ? pane.clientWidth : pane.clientHeight;
      },
      setSourceSize: function(pixels) {
        var content = this.$refs.content;
        var total = this.beside ? content.clientWidth : content.clientHeight;
        var minimum;
        var chart;
        if (!total) return;
        minimum = Math.min(this.beside ? 160 : 80, total * 0.3);
        chart = Math.min(this.beside ? 240 : 140, total * 0.5);
        pixels = Math.max(minimum, Math.min(total - chart - 5, pixels));
        this.$emit('resize-source', {split: this.split, percent: Math.round(pixels / total * 1000) / 10});
        this.refreshSoon();
      },
      startSourceResize: function(event) {
        var self = this;
        var divider = event.currentTarget;
        var at = function(e) { return self.beside ? e.clientX : e.clientY; };
        var start = at(event);
        var size = this.sourcePixels();
        function move(e) { self.setSourceSize(size + at(e) - start); }
        function end() {
          divider.removeEventListener('pointermove', move);
          divider.removeEventListener('pointerup', end);
          divider.removeEventListener('pointercancel', end);
        }
        if (event.button !== 0) return;
        event.preventDefault();
        divider.setPointerCapture(event.pointerId);
        divider.addEventListener('pointermove', move);
        divider.addEventListener('pointerup', end);
        divider.addEventListener('pointercancel', end);
      },
      resizeSourceByKey: function(event) {
        var keys = this.beside ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
        var step = keys.indexOf(event.key);
        if (step < 0) return;
        event.preventDefault();
        this.setSourceSize(this.sourcePixels() + (step ? 20 : -20));
      },
      // The divider right of the shared database: at least 160px for it,
      // and enough room for both the editor and Terminal.
      setSharedSize: function(pixels) {
        var total = this.$refs.row.clientWidth;
        if (!total) return;
        pixels = Math.max(Math.min(160, total * 0.2), Math.min(Math.max(total * 0.3, total - 545), pixels));
        this.$emit('resize-shared', Math.round(pixels / total * 1000) / 10);
        this.refreshSoon();
      },
      startSharedResize: function(event) {
        var self = this;
        var divider = event.currentTarget;
        var start = event.clientX;
        var size = this.$refs.sharedPane.clientWidth;
        function move(e) { self.setSharedSize(size + e.clientX - start); }
        function end() {
          divider.removeEventListener('pointermove', move);
          divider.removeEventListener('pointerup', end);
          divider.removeEventListener('pointercancel', end);
        }
        if (event.button !== 0) return;
        event.preventDefault();
        divider.setPointerCapture(event.pointerId);
        divider.addEventListener('pointermove', move);
        divider.addEventListener('pointerup', end);
        divider.addEventListener('pointercancel', end);
      },
      resizeSharedByKey: function(event) {
        var step = ['ArrowLeft', 'ArrowRight'].indexOf(event.key);
        if (step < 0) return;
        event.preventDefault();
        this.setSharedSize(this.$refs.sharedPane.clientWidth + (step ? 20 : -20));
      },
      say: function(text) { this.message = text; },
      run: function(action) { this[action](); },
      // Open: a menu of Open document and Open example, whose submenu lists the mode's examples.
      openButton: function() { return root.document.getElementById('open'); },
      modeExamples: function() { return this.examples[this.mode] || []; },
      exampleLabel: function(example) { return root.WPClient.examples.exampleLabel(example.name); },
      toggleOpenMenu: function() {
        var self = this;
        var rect = this.openButton().getBoundingClientRect();
        if (this.openMenuStyle) { this.closeOpenMenu(); return; }
        if (!this.modeExamples().length) this.$emit('retry-examples');
        this.closeSplitMenu();
        this.openMenuStyle = {left: Math.max(8, Math.min(rect.left, root.innerWidth - 198)) + 'px', top: (rect.bottom + 6) + 'px'};
        this.$nextTick(function() {
          var first = self.$refs.openMenu && self.$refs.openMenu.querySelector('button');
          if (first) first.focus();
        });
      },
      closeOpenMenu: function(focus) {
        this.openMenuStyle = null;
        this.exampleMenuStyle = null;
        if (focus) this.openButton().focus();
      },
      showExampleMenu: function(focus) {
        var self = this;
        if (!this.modeExamples().length) return;
        if (!this.exampleMenuStyle) this.exampleMenuStyle = {left: '0px', top: '0px', visibility: 'hidden'};
        this.$nextTick(function() {
          var menu = self.$refs.exampleMenu, parent = self.$refs.openMenu;
          var button, outer, size, left;
          if (!menu || !parent) return;
          button = parent.querySelector('#open-example').getBoundingClientRect();
          outer = parent.getBoundingClientRect();
          size = menu.getBoundingClientRect();
          left = outer.right + size.width <= root.innerWidth - 8 ? outer.right - 1 : outer.left - size.width + 1;
          self.exampleMenuStyle = {left: Math.max(8, Math.min(left, root.innerWidth - size.width - 8)) + 'px',
            top: Math.max(8, Math.min(button.top, root.innerHeight - size.height - 8)) + 'px'};
          // Once placed: a hidden menu takes no focus.
          if (focus) self.$nextTick(function() { if (self.$refs.exampleMenu) self.$refs.exampleMenu.querySelector('button').focus(); });
        });
      },
      openDocumentFromMenu: function() {
        this.closeOpenMenu(true);
        this.openDocument();
      },
      chooseExample: function(example) {
        this.closeOpenMenu(true);
        this.$emit('open-example', example);
      },
      menuKeys: function(event, items) {
        var index = items.indexOf(root.document.activeElement);
        var next;
        if (['ArrowDown', 'ArrowUp', 'Home', 'End'].indexOf(event.key) < 0) return false;
        event.preventDefault();
        next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
          : (index + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length;
        items[next].focus();
        return true;
      },
      openMenuKey: function(event) {
        event.stopPropagation();
        if (event.key === 'Tab') { this.closeOpenMenu(true); return; }
        if (event.key === 'ArrowRight' && root.document.activeElement && root.document.activeElement.id === 'open-example') {
          event.preventDefault(); this.showExampleMenu(true); return;
        }
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); this.closeOpenMenu(true); return; }
        if (this.menuKeys(event, Array.prototype.slice.call(this.$refs.openMenu.querySelectorAll('button:not([disabled])')))) this.exampleMenuStyle = null;
      },
      exampleMenuKey: function(event) {
        event.stopPropagation();
        if (event.key === 'Tab') { this.closeOpenMenu(true); return; }
        if (event.key === 'Escape' || event.key === 'ArrowLeft') {
          event.preventDefault();
          this.exampleMenuStyle = null;
          this.$refs.openMenu.querySelector('#open-example').focus();
          return;
        }
        this.menuKeys(event, Array.prototype.slice.call(this.$refs.exampleMenu.querySelectorAll('button')));
      },
      mouseOver: function(event, show) {
        if (event.pointerType !== 'mouse') return;
        if (show) this.showExampleMenu(false);
        else this.exampleMenuStyle = null;
      },
      // As the demonstrator's editor frame: XML mode for SXML with XML
      // colouring, the predicate overlay for Web Prolog with Built-in.
      applyCodeColoring: function() {
        var overlay = root.WPClient.webPrologOverlay.overlay;
        var statechart = this.kind === 'statechart';
        this.editor.removeOverlay(overlay);
        this.editor.setOption('mode', statechart && this.sxmlColoring === 'xml' ? 'xml' : null);
        if (!statechart && this.codeColoring === 'prolog') this.editor.addOverlay(overlay);
      },
      changed: function() {
        if (this.chartMode) {
          this.markChartRange(null);
          this.emitChartText(false);
        } else {
          this.emitProgramText(false);
        }
        this.emitHistory();
        this.markChanged();
      },
      // Check each restored editor once, when its menu is available.
      async refreshExample() {
        const mode = this.mode;
        if (!this.checkRecovery?.[mode] || this.bundled === false || this.dirty || this.handle) return;
        const example = this.examples[mode].find(item => item.name === this.name);
        if (!example || this.nest.length) return;
        this.checkRecovery[mode] = false;
        const doc = this.editor.getDoc(), source = this.source;
        const generation = doc.changeGeneration();
        const key = this.documentOptions.recoveryKey;
        const saved = this.storage('getItem', key);
        try {
          const response = await root.fetch(example.url, {cache: 'no-store', headers: {Accept: 'text/plain'}});
          if (response.status !== 200 || response.redirected) return;
          const type = response.headers.get('content-type')?.split(';')[0];
          if (!['text/plain', 'text/xml', 'application/xml', 'application/x-perl',
                'application/x-prolog', 'application/octet-stream'].includes(type)) return;
          const text = docs.normalizeText(await response.text());
          if (!text.trim()) return;
          // Before provenance was recorded, only example 26 changed since
          // 1.0. Recognise that exact release copy, never just a filename.
          if (this.bundled !== true && text !== source) {
            if (example.name !== '26 distributed-ping-pong.pl') return;
            const digest = await root.crypto.subtle.digest('SHA-256', new TextEncoder().encode(source));
            const hex = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
            if (hex !== '69f2e42e7d4a3ccba86842eeb2c199de5e6feb2080989de1abe330c0a11d1a84') return;
          }
          if (this.mode !== mode || this.name !== example.name || this.source !== source ||
              this.bundled === false || this.handle || this.dirty || this.nest.length ||
              this.editor.getDoc() !== doc || !doc.isClean(generation) || doc.getValue() !== source ||
              this.storage('getItem', key) !== saved) return;
          if (this.bundled && text === source) return;
          this.bundled = true;
          if (text !== source) {
            this.source = text;
            doc.setValue(text);
            doc.clearHistory();
            if (this.chartMode) this.emitChartText(true);
            else this.emitProgramText(true);
            this.say('Updated example ' + this.name);
          }
          this.saveRecovery();
        } catch (_) {
          // Offline or unavailable. The recovered document stays usable.
        }
      },
      // Opens an example from the examples index, as a new document.
      openExample: function(example) {
        var self = this;
        this.say('Loading ' + example.name + '…');
        return root.fetch(example.url, {cache: 'no-store', headers: {Accept: 'text/plain'}}).then(function(response) {
          if (!response.ok) throw new Error(response.status + ' ' + response.statusText);
          return response.text();
        }).then(async function(text) {
          var opened = await self.replaceDocument(example.name, text, null, false, true);
          self.say(opened ? 'Opened example ' + example.name : '');
          return opened;
        }).catch(function(error) {
          self.say('Could not load ' + example.name + ': ' + error.message);
          return false;
        });
      }
    }),
    template: '\
<section class="editor-pane" :aria-label="kindLabel + \' editor\'">\
  <Teleport to="#studio-modes">\
    <select class="wps-mode-picker" aria-label="Studio mode" :value="hubOpen ? \'hub\' : chartMode ? \'statechart\' : \'prolog\'" @change="selectTab($event.target.value)">\
      <option value="prolog">Web Prolog{{ prologDirty ? \' *\' : \'\' }}</option>\
      <option v-if="chartsAvailable" value="statechart">Statechart{{ chartDirty ? \' *\' : \'\' }}</option>\
      <option value="hub">Discovery Hub</option>\
    </select>\
    <div class="wps-mode-tabs" role="tablist" aria-label="Mode" @keydown="modeKey">\
      <button id="mode-prolog" ref="modeProlog" type="button" role="tab" class="ui-button" aria-label="Web Prolog" :aria-selected="String(!hubOpen && !chartMode)"\
        :tabindex="hubOpen || chartMode ? -1 : 0" title="Web Prolog: a program and the terminal" @click="selectTab(\'prolog\')">\
        <span class="wps-mode-label">Web Prolog</span><span v-if="prologDirty" class="wps-mode-dirty" aria-label="Unsaved changes">*</span></button>\
      <button v-if="chartsAvailable" id="mode-sxml" ref="modeChart" type="button" role="tab" class="ui-button" aria-label="Statechart" :aria-selected="String(!hubOpen && chartMode)"\
        :tabindex="!hubOpen && chartMode ? 0 : -1" title="Statechart: a statechart and its diagram" @click="selectTab(\'statechart\')">\
        <span class="wps-mode-label">Statechart</span><span v-if="chartDirty" class="wps-mode-dirty" aria-label="Unsaved changes">*</span></button>\
      <button id="mode-hub" ref="modeHub" type="button" role="tab" class="ui-button" :aria-selected="String(hubOpen)"\
        :tabindex="hubOpen ? 0 : -1" title="Browse the public Discovery Hub" @click="selectTab(\'hub\')">Discovery Hub</button>\
    </div>\
  </Teleport>\
  <div class="editor-tabs" :class="{\'wps-with-shared\': sharedVisible}" :style="{\'--shared-share\': sharedWidth + \'%\'}">\
    <div id="shared-tab" class="wps-shared-tab"></div>\
    <div class="wps-document-bar">\
      <div class="wps-document-title">\
    <button v-if="nested" id="nested-back" type="button" class="ui-button icon-only" :aria-label="backTitle" :title="backTitle"\
      @click="backToParent"><span aria-hidden="true">‹</span><span class="ui-button-label">{{ backTitle }}</span></button>\
    <button id="filename" type="button" aria-haspopup="dialog" aria-controls="rename-document"\
      :title="nested ? \'A nested chart of \' + name + \' · Rename \' + name : \'Rename document\'" @click="startRename">{{ shownName }}</button>\
    <span id="dirty" :aria-label="dirty ? \'Unsaved changes\' : null" :title="dirty ? \'Unsaved changes\' : null">{{ dirty ? \'*\' : \'\' }}</span>\
      </div>\
    <div class="wps-view-bar">\
    <div class="view-switch wps-pane-switch" role="group" aria-label="Panes">\
      <button id="toggle-shared" type="button" class="ui-button" :aria-pressed="String(sharedVisible)" aria-controls="shared-db"\
        aria-label="Shared DB" title="Show or hide the node\'s shared database" @click="$emit(\'toggle-shared\')">\
        <wp-icon name="database"></wp-icon><span class="ui-button-label">Shared DB</span></button>\
    </div>\
    <div v-if="chartMode" class="view-switch" role="group" aria-label="Editors">\
      <button type="button" class="ui-button" data-view="source" :aria-pressed="String(view === \'source\')" aria-label="XML editor"\
        title="Edit XML" @click="setView(\'source\')"><wp-icon name="code"></wp-icon><span class="ui-button-label">XML</span></button>\
      <button ref="splitButton" type="button" class="ui-button" data-view="split" :aria-pressed="String(view === \'split\')" aria-label="Both editors"\
        aria-haspopup="menu" aria-controls="split-menu" :aria-expanded="String(splitMenuOpen)"\
        :title="view === \'split\' ? \'Split view: choose side by side or stacked\' : \'Split view: the editor and the \' + paneLabel.toLowerCase() + \' (click again to arrange them)\'"\
        @click="splitClicked"><wp-icon :name="splitIcon"></wp-icon><span class="ui-button-label">Both</span></button>\
      <button type="button" class="ui-button" data-view="diagram" :aria-pressed="String(view === \'diagram\')" :aria-label="paneLabel"\
        :title="paneLabel + \': the \' + paneLabel.toLowerCase() + \' only\'" @click="setView(\'diagram\')">\
        <wp-icon name="diagram"></wp-icon><span class="ui-button-label">{{ paneLabel }}</span></button>\
    </div>\
    </div>\
    </div>\
    <div class="wps-tab-divider" aria-hidden="true"></div>\
    <div id="terminal-heading" :style="{flexBasis: terminalBasis}">\
      <slot name="execution"></slot>\
    </div>\
  </div>\
  <div v-if="splitMenuOpen" id="split-menu" ref="splitMenu" class="split-menu" role="menu" aria-label="Split arrangement"\
    :style="splitMenuStyle" @keydown="splitMenuKey">\
    <button type="button" role="menuitemradio" data-split="beside" :aria-checked="String(beside)" @click="chooseSplit(\'beside\')">\
      <wp-icon name="split"></wp-icon>Side by side</button>\
    <button type="button" role="menuitemradio" data-split="below" :aria-checked="String(!beside)" @click="chooseSplit(\'below\')">\
      <wp-icon name="splitrows"></wp-icon>Stacked</button>\
  </div>\
  <div v-if="openMenuStyle" id="open-menu" ref="openMenu" class="split-menu" role="menu" aria-label="Open"\
    :style="openMenuStyle" @keydown="openMenuKey">\
    <button id="open-document" type="button" role="menuitem" @click="openDocumentFromMenu" @pointerenter="mouseOver($event, false)">\
      <wp-icon name="folder"></wp-icon>Open local file…</button>\
    <button id="open-example" type="button" role="menuitem" aria-haspopup="menu" aria-controls="example-menu"\
      :aria-expanded="String(!!exampleMenuStyle)" :disabled="!modeExamples().length"\
      @click="showExampleMenu(true)" @pointerenter="mouseOver($event, true)"><wp-icon name="book"></wp-icon>Open example</button>\
  </div>\
  <div v-if="exampleMenuOpen" id="example-menu" ref="exampleMenu" class="split-menu" role="menu"\
    :aria-label="chartMode ? \'SXML examples\' : \'Web Prolog examples\'" :style="exampleMenuStyle" @keydown="exampleMenuKey">\
    <button v-for="example in modeExamples()" :key="example.url" type="button" role="menuitem" @click="chooseExample(example)">{{ exampleLabel(example) }}</button>\
  </div>\
  <div class="wps-editor-row" ref="row" :class="{\'with-shared\': sharedVisible}">\
  <section id="shared-db" ref="sharedPane" class="wps-shared-pane" aria-label="Shared database"\
    :style="{flexBasis: sharedWidth + \'%\'}"><slot name="shared"></slot></section>\
  <div class="wps-shared-divider" id="shared-divider" role="separator" tabindex="0" aria-label="Resize shared database"\
    aria-orientation="vertical" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="sharedShare" aria-controls="shared-db"\
    @pointerdown="startSharedResize" @keydown="resizeSharedByKey"></div>\
  <div class="editor-content" ref="content">\
    <div class="source-pane" ref="sourcePane" :style="chartMode && beside && sourceWidth === 38 && view === \'split\' ? {flexBasis: \'min(var(--code-width, 38%), 75%)\'} : null">\
      <input id="file-input" ref="fileInput" type="file" :accept="openAccept" hidden @change="fileChosen">\
      <div class="source-toolbar" role="toolbar" aria-label="Document tools">\
        <Teleport defer to="#chart-file-tools" :disabled="!chartMode || view !== \'diagram\'">\
        <div class="toolbar-group wps-undo-group" role="group" aria-label="Undo and redo edits">\
          <button id="undo" type="button" class="ui-button icon-only" aria-label="Undo" :title="undoTitle" :disabled="!history.undo"\
            @click="undoRedo(\'undo\')"><wp-icon name="undo"></wp-icon><span class="ui-button-label">Undo</span></button>\
          <button id="redo" type="button" class="ui-button icon-only" aria-label="Redo" :title="redoTitle" :disabled="!history.redo"\
            @click="undoRedo(\'redo\')"><wp-icon name="redo"></wp-icon><span class="ui-button-label">Redo</span></button>\
        </div>\
      <div id="document-tools" class="source-toolbar" role="group" aria-label="File">\
        <div v-for="tool in tools" :key="tool.group" class="toolbar-group" role="group" :aria-label="tool.group">\
          <button v-for="item in tool.items" :key="item.id" :id="item.id" type="button" class="ui-button icon-only"\
            :aria-label="item.label" :title="item.title || item.label" :aria-haspopup="item.menu ? \'menu\' : null"\
            :aria-controls="item.menu || null" :aria-expanded="item.menu ? String(!!openMenuStyle) : null" @click="run(item.action)">\
            <wp-icon :name="item.icon"></wp-icon><span class="ui-button-label">{{ item.label }}</span></button>\
        </div>\
      </div>\
        </Teleport>\
        <div class="toolbar-group" role="group" :aria-label="chartMode ? \'Source tools\' : \'Search tools\'">\
          <button id="source-search" type="button" class="ui-button icon-only" aria-label="Find and replace"\
            aria-controls="editor-search" aria-expanded="false" title="Find and replace (Ctrl or Command + F)">\
            <wp-icon name="search"></wp-icon><span class="ui-button-label">Find and replace</span></button>\
          <button v-if="chartMode" id="source-format" type="button" class="ui-button icon-only" aria-label="Format XML" title="Format XML"\
            @click="formatSource"><wp-icon name="format"></wp-icon><span class="ui-button-label">Format XML</span></button>\
        </div>\
      </div>\
      <div id="editor-search" class="editor-search" hidden role="search" aria-labelledby="editor-search-title">\
        <div class="editor-search-heading"><h3 id="editor-search-title">Find and replace</h3>\
          <button id="editor-search-close" type="button" class="ui-button compact-action" aria-label="Close find and replace" title="Close">\
            <wp-icon name="close"></wp-icon><span class="ui-button-label">Close</span></button></div>\
        <div class="editor-search-row"><label for="editor-find">Find</label><input id="editor-find" type="text" autocomplete="off" spellcheck="false">\
          <button id="editor-find-previous" type="button" aria-label="Previous match" title="Previous match (Shift + Return)">Previous</button>\
          <button id="editor-find-next" type="button" aria-label="Next match" title="Next match (Return)">Next</button></div>\
        <div class="editor-search-row"><label for="editor-replace">Replace</label><input id="editor-replace" type="text" autocomplete="off" spellcheck="false">\
          <button id="editor-replace-one" type="button">Replace</button><button id="editor-replace-all" type="button">Replace all</button></div>\
        <div class="editor-search-options"><label><input id="editor-match-case" type="checkbox">Match case</label>\
          <span id="editor-search-status" role="status" aria-live="polite"></span></div>\
      </div>\
      <div class="code-wrap" ref="host"></div>\
      <div id="problems" class="problems" role="region" :aria-label="chartMode ? \'XML problems\' : \'Program problems\'" :hidden="!problemsShown">\
        <button v-for="(problem, index) in problemsShown ? problems : []" :key="index" type="button" :class="problem.severity"\
          @click="showProblem(problem)">{{ problem.message }}</button>\
      </div>\
    </div>\
    <div class="hdivider" id="source-divider" role="separator" tabindex="0" :aria-label="dividerLabel"\
      :aria-orientation="beside ? \'vertical\' : \'horizontal\'" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="sourceShare"\
      aria-controls="diagram" @pointerdown="startSourceResize" @keydown="resizeSourceByKey"></div>\
    <section id="diagram" class="chart-pane wps-diagram-pane" aria-label="Diagram" v-show="chartMode"><slot name="diagram"></slot></section>\
  </div>\
  <div id="terminal-divider" role="separator" tabindex="0" aria-label="Resize terminal" aria-controls="terminal"\
    aria-orientation="vertical" aria-valuemin="20" aria-valuemax="70" :aria-valuenow="terminalWidth"\
    @pointerdown="startTerminalResize" @keydown="resizeTerminalByKey"></div>\
  <section id="terminal" ref="terminalPane" class="wps-terminal-pane" aria-label="Terminal"\
    :style="{flexBasis: terminalBasis}"><slot name="terminal"></slot></section>\
  </div>\
  <div class="editor-foot"><span role="status" :title="footText" :class="{notice: message}">{{ footText }}</span>\
    <span v-show="chartMode" class="query-program" :title="\'The Terminal uses the Prolog editor for queries in both modes. Changes to \' + otherName + \' take effect on the next query.\'">Prolog for queries · {{ otherName }}</span></div>\
  <dialog id="rename-document" ref="renameDialog" aria-labelledby="rename-document-title" @close="focus">\
    <form id="rename-document-form" @submit.prevent="finishRename">\
      <h2 id="rename-document-title">Rename document</h2>\
      <label for="document-name">Filename</label>\
      <input id="document-name" ref="renameInput" v-model="renameValue" type="text" required maxlength="250"\
        autocomplete="off" autocapitalize="off" spellcheck="false" @input="clearRenameError">\
      <div><button id="rename-document-cancel" type="button" @click="$refs.renameDialog.close()">Cancel</button>\
        <button type="submit" class="primary">Rename</button></div>\
    </form>\
  </dialog>\
</section>'
  };
}(typeof window !== 'undefined' ? window : this));
