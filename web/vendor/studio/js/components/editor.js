/* Web Prolog Studio editor pane: CodeMirror in the page, with document
   actions (New, Open, Save, Save as, rename), opening examples, recovery of
   the document after a reload, SXML Studio's find and replace, and the
   demonstrator's code colouring: Web Prolog predicates, or XML for SXML
   documents (source only; the diagram comes later). The terminal shares the
   pane, in the place of SXML Studio's diagram: the page puts it in the
   "terminal" slot, and SXML Studio's Source, Split and Diagram switch here
   is Source, Split and Terminal, with Split's menu for side by side or
   stacked and a divider between the two. The page keeps the view, the
   arrangement and the sizes; SXML Studio's stylesheets lay them out from
   body[data-view] and body[data-layout]. The node's shared database has its
   own editor to the left of all that, in the "shared" slot, with its own
   divider; the Shared DB button shows and hides it. */
(function(root) {
  'use strict';
  var docs = root.WPStudio && root.WPStudio.documents;

  function browserEnv() {
    return {
      isSecureContext: root.isSecureContext,
      showSaveFilePicker: root.showSaveFilePicker && root.showSaveFilePicker.bind(root),
      showOpenFilePicker: root.showOpenFilePicker && root.showOpenFilePicker.bind(root),
      URL: root.URL, Blob: root.Blob, document: root.document, setTimeout: root.setTimeout.bind(root)
    };
  }

  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.components.WpEditorPane = {
    name: 'WpEditorPane',
    props: {
      codeColoring: {type: String, required: true},
      sxmlColoring: {type: String, required: true},
      // 'source', 'split' or 'terminal'.
      view: {type: String, default: 'split'},
      // 'beside' or 'below'.
      split: {type: String, default: 'beside'},
      // The editor's share of the pane, in per cent, side by side and stacked.
      sourceWidth: {type: Number, default: 50},
      sourceHeight: {type: Number, default: 50},
      // The shared database pane: shown, and its share of the pane in per cent.
      sharedVisible: {type: Boolean, default: true},
      sharedWidth: {type: Number, default: 30}
    },
    emits: ['document-changed', 'set-view', 'set-split', 'resize-source', 'toggle-shared', 'resize-shared'],
    data: function() {
      return {
        name: docs.DEFAULT_NAME,
        source: '',
        dirty: false,
        message: '',
        cursor: {line: 1, ch: 1},
        renameValue: '',
        renameError: '',
        openAccept: docs.OPEN_ACCEPT,
        editor: null,
        handle: null,
        search: null,
        // The Split menu's position while it is open.
        splitMenuStyle: null,
        tools: [
          {group: 'Document actions', items: [
            {id: 'new', icon: 'file-new', label: 'New document', action: 'newDocument'},
            {id: 'open', icon: 'folder', label: 'Open document', action: 'openDocument'},
            {id: 'save', icon: 'download', label: 'Save document', action: 'saveDocument'},
            {id: 'save-as', icon: 'copy', label: 'Save as', action: 'saveDocumentAs'}]}
        ]
      };
    },
    computed: {
      kind: function() { return docs.kindForName(this.name); },
      kindLabel: function() { return this.kind === 'statechart' ? 'SXML' : 'Web Prolog'; },
      kindBadge: function() { return this.kind === 'statechart' ? 'SXML' : 'PL'; },
      footText: function() {
        return this.message || (this.kindLabel + ' · Line ' + this.cursor.line + ', column ' + this.cursor.ch);
      },
      beside: function() { return this.split !== 'below'; },
      splitIcon: function() { return this.beside ? 'split' : 'splitrows'; },
      splitMenuOpen: function() { return !!this.splitMenuStyle; },
      sharedShare: function() { return Math.round(this.sharedWidth); },
      sourceShare: function() { return Math.round(this.beside ? this.sourceWidth : this.sourceHeight); },
      dividerLabel: function() { return this.beside ? 'Resize editor and terminal' : 'Resize editor above terminal'; }
    },
    watch: {
      codeColoring: function() { this.applyCodeColoring(); },
      sxmlColoring: function() { this.applyCodeColoring(); },
      kind: function() { this.applyCodeColoring(); },
      name: function(name) { this.$emit('document-changed', name); },
      view: function() { this.refreshSoon(); },
      split: function() { this.refreshSoon(); },
      sharedVisible: function() { this.refreshSoon(); }
    },
    mounted: function() {
      var self = this;
      var recovered = docs.restoreRecovery(this.storage('getItem', docs.RECOVERY_KEY));
      var text = '';
      var shortcuts = {
        'Ctrl-F': function() { self.search.open(); }, 'Cmd-F': function() { self.search.open(); },
        'Ctrl-H': function() { self.search.open(true); }, 'Cmd-Alt-F': function() { self.search.open(true); },
        'Ctrl-S': function() { self.saveDocument(); }, 'Cmd-S': function() { self.saveDocument(); },
        'Shift-Ctrl-S': function() { self.saveDocumentAs(); }, 'Shift-Cmd-S': function() { self.saveDocumentAs(); }
      };
      if (recovered) {
        this.name = recovered.name;
        this.source = recovered.source;
        text = recovered.draft === null ? recovered.source : recovered.draft;
      }
      this.editor = root.Vue.markRaw(root.CodeMirror(this.$refs.host, {
        value: text,
        mode: null,
        lineNumbers: true,
        lineWrapping: false,
        indentUnit: 4,
        placeholder: 'Write Web Prolog here.',
        extraKeys: shortcuts
      }));
      this.search = root.Vue.markRaw(root.SXMLSearch.attach(this.editor));
      this.applyCodeColoring();
      this.editor.on('changes', function() { self.changed(); });
      this.editor.on('cursorActivity', function() {
        var at = self.editor.getCursor();
        self.cursor = {line: at.line + 1, ch: at.ch + 1};
        self.message = '';
      });
      this.dirty = docs.isDirty(this.document(), text);
      if (recovered && recovered.draft !== null) this.say('Recovered unsaved changes to ' + this.name);
      this.onPageHide = function() { self.saveRecovery(); };
      this.onBeforeUnload = function(event) {
        if (!self.saveRecovery() && self.dirty) { event.preventDefault(); event.returnValue = ''; }
      };
      root.addEventListener('pagehide', this.onPageHide);
      root.addEventListener('beforeunload', this.onBeforeUnload);
      // The Split menu closes on a click elsewhere, as SXML Studio's popover.
      this.onDocumentPointer = function(event) {
        var menu = self.$refs.splitMenu;
        if (!self.splitMenuStyle || (menu && menu.contains(event.target)) || self.$refs.splitButton.contains(event.target)) return;
        self.closeSplitMenu();
      };
      root.document.addEventListener('pointerdown', this.onDocumentPointer);
      root.setTimeout(function() { self.editor.refresh(); }, 0);
    },
    beforeUnmount: function() {
      root.removeEventListener('pagehide', this.onPageHide);
      root.removeEventListener('beforeunload', this.onBeforeUnload);
      root.document.removeEventListener('pointerdown', this.onDocumentPointer);
      root.clearTimeout(this.recoveryTimer);
    },
    methods: {
      // The program text, for the terminal (phase 4).
      getText: function() { return this.editor.getValue(); },
      focus: function() { this.editor.focus(); },
      refresh: function() { if (this.editor) this.editor.refresh(); },
      refreshSoon: function() {
        var self = this;
        this.$nextTick(function() { self.refresh(); });
      },
      setView: function(view) { this.closeSplitMenu(); this.$emit('set-view', view); },
      // As SXML Studio: Split opens a menu of the two arrangements.
      openSplitMenu: function() {
        var self = this;
        var rect;
        if (this.splitMenuStyle) { this.closeSplitMenu(); return; }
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
      // The divider between editor and terminal, with SXML Studio's limits:
      // neither side is squeezed below a minimum, kept as a share of the pane.
      sourcePixels: function() {
        var pane = this.$refs.sourcePane;
        return this.beside ? pane.clientWidth : pane.clientHeight;
      },
      setSourceSize: function(pixels) {
        var content = this.$refs.content;
        var total = this.beside ? content.clientWidth : content.clientHeight;
        var minimum;
        var terminal;
        if (!total) return;
        minimum = Math.min(this.beside ? 160 : 80, total * 0.3);
        terminal = Math.min(this.beside ? 240 : 140, total * 0.5);
        pixels = Math.max(minimum, Math.min(total - terminal - 5, pixels));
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
      // and 400px for the editor and terminal.
      setSharedSize: function(pixels) {
        var total = this.$refs.row.clientWidth;
        if (!total) return;
        pixels = Math.max(Math.min(160, total * 0.2), Math.min(total - 400, pixels));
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
      document: function() { return {name: this.name, source: this.source}; },
      storage: function(method, key, value) {
        try { return root.localStorage[method](key, value); }
        catch (error) { return null; }
      },
      say: function(text) { this.message = text; },
      run: function(action) { this[action](); },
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
        var self = this;
        this.dirty = docs.isDirty(this.document(), this.editor.getValue());
        root.clearTimeout(this.recoveryTimer);
        this.recoveryTimer = root.setTimeout(function() { self.saveRecovery(); }, 400);
      },
      saveRecovery: function() {
        try {
          root.localStorage.setItem(docs.RECOVERY_KEY,
            JSON.stringify(docs.recoveryRecord(this.document(), this.editor.getValue())));
          return true;
        } catch (error) {
          this.say('Automatic recovery unavailable · Save your document before leaving');
          return false;
        }
      },
      // Replaces the document, after confirming if that would lose changes.
      replaceDocument: function(name, text, handle) {
        if (this.dirty && !root.confirm('Discard unsaved changes to “' + this.name + '” and open “' + name + '”?')) {
          return false;
        }
        this.name = name;
        this.source = docs.normalizeText(text);
        this.handle = handle ? root.Vue.markRaw(handle) : null;
        this.editor.setValue(this.source);
        this.editor.clearHistory();
        this.dirty = false;
        this.saveRecovery();
        this.editor.focus();
        return true;
      },
      // Opens an example from the examples index, as a new document.
      openExample: function(example) {
        var self = this;
        this.say('Loading ' + example.name + '…');
        return root.fetch(example.url, {cache: 'no-store', headers: {Accept: 'text/plain'}}).then(function(response) {
          if (!response.ok) throw new Error(response.status + ' ' + response.statusText);
          return response.text();
        }).then(function(text) {
          var opened = self.replaceDocument(example.name, text, null);
          self.say(opened ? 'Opened example ' + example.name : '');
          return opened;
        }).catch(function(error) {
          self.say('Could not load ' + example.name + ': ' + error.message);
          return false;
        });
      },
      newDocument: function() {
        if (this.replaceDocument(docs.DEFAULT_NAME, '', null)) this.say('New document');
      },
      openDocument: function() {
        var self = this;
        docs.pickFile(browserEnv()).then(function(picked) {
          if (picked === undefined) { self.$refs.fileInput.click(); return; }
          if (picked && self.replaceDocument(picked.name, picked.text, picked.handle)) self.say('Opened ' + picked.name);
        }).catch(function(error) {
          self.say('Could not open the document: ' + error.message);
        });
      },
      fileChosen: function(event) {
        var self = this;
        var file = event.target.files && event.target.files[0];
        event.target.value = '';
        if (!file) return;
        file.text().then(function(text) {
          if (self.replaceDocument(file.name, text, null)) self.say('Opened ' + file.name);
        }).catch(function(error) {
          self.say('Could not open the document: ' + error.message);
        });
      },
      save: function(handle) {
        var self = this;
        var text = this.editor.getValue();
        return docs.saveFile(browserEnv(), this.name, text, handle).then(function(result) {
          if (!result) return;
          self.name = docs.documentName(result.name) || self.name;
          self.source = docs.normalizeText(text);
          self.handle = result.handle ? root.Vue.markRaw(result.handle) : null;
          self.dirty = docs.isDirty(self.document(), self.editor.getValue());
          self.saveRecovery();
          self.say(result.downloaded ? 'Download started · ' + result.name : 'Saved ' + result.name);
        }).catch(function(error) {
          self.say('Could not save the file: ' + error.message);
        });
      },
      saveDocument: function() { return this.save(this.handle); },
      saveDocumentAs: function() { return this.save(null); },
      startRename: function() {
        var dialog = this.$refs.renameDialog;
        var input = this.$refs.renameInput;
        var dot;
        this.renameValue = this.name;
        this.renameError = '';
        dialog.showModal();
        input.focus();
        dot = this.name.lastIndexOf('.');
        input.setSelectionRange(0, dot > 0 ? dot : this.name.length);
      },
      // Renaming changes the name used for Save; it never changes the text.
      // A file opened or saved earlier is not renamed on disk, so the next
      // Save asks where to save.
      finishRename: function() {
        var name = docs.documentName(this.renameValue);
        var input = this.$refs.renameInput;
        if (!name) {
          this.renameError = 'Enter a filename without / \\ : * ? " < > or |.';
          input.setCustomValidity(this.renameError);
          input.reportValidity();
          return;
        }
        if (name !== this.name) this.handle = null;
        this.name = name;
        this.saveRecovery();
        this.$refs.renameDialog.close();
        this.say('Document named ' + name);
      },
      clearRenameError: function() {
        this.renameError = '';
        this.$refs.renameInput.setCustomValidity('');
      }
    },
    template: '\
<section class="editor-pane" :aria-label="kindLabel + \' editor\'">\
  <div class="editor-tabs">\
    <span class="file-icon" :title="kindLabel">{{ kindBadge }}</span>\
    <button id="filename" type="button" aria-haspopup="dialog" aria-controls="rename-document" title="Rename document"\
      @click="startRename">{{ name }}</button>\
    <span id="dirty" :aria-label="dirty ? \'Unsaved changes\' : null" :title="dirty ? \'Unsaved changes\' : null">{{ dirty ? \'*\' : \'\' }}</span>\
    <div class="view-switch wps-pane-switch" role="group" aria-label="Panes">\
      <button id="toggle-shared" type="button" class="ui-button" :aria-pressed="String(sharedVisible)" aria-controls="shared-db"\
        aria-label="Shared DB" title="Show or hide the node\'s shared database" @click="$emit(\'toggle-shared\')">\
        <wp-icon name="database"></wp-icon><span class="ui-button-label">Shared DB</span></button>\
    </div>\
    <div class="view-switch" role="group" aria-label="View">\
      <button type="button" class="ui-button" data-view="source" :aria-pressed="String(view === \'source\')" aria-label="Source"\
        title="Source: the editor only" @click="setView(\'source\')"><wp-icon name="code"></wp-icon><span class="ui-button-label">Source</span></button>\
      <button ref="splitButton" type="button" class="ui-button" data-view="split" :aria-pressed="String(view === \'split\')" aria-label="Split"\
        aria-haspopup="menu" aria-controls="split-menu" :aria-expanded="String(splitMenuOpen)"\
        title="Split view: choose side by side or stacked" @click="openSplitMenu"><wp-icon :name="splitIcon"></wp-icon><span class="ui-button-label">Split</span></button>\
      <button type="button" class="ui-button" data-view="terminal" :aria-pressed="String(view === \'terminal\')" aria-label="Terminal"\
        title="Terminal: the terminal only" @click="setView(\'terminal\')"><wp-icon name="terminal"></wp-icon><span class="ui-button-label">Terminal</span></button>\
    </div>\
  </div>\
  <div v-if="splitMenuOpen" id="split-menu" ref="splitMenu" class="split-menu" role="menu" aria-label="Split arrangement"\
    :style="splitMenuStyle" @keydown="splitMenuKey">\
    <button type="button" role="menuitemradio" data-split="beside" :aria-checked="String(beside)" @click="chooseSplit(\'beside\')">\
      <wp-icon name="split"></wp-icon>Side by side</button>\
    <button type="button" role="menuitemradio" data-split="below" :aria-checked="String(!beside)" @click="chooseSplit(\'below\')">\
      <wp-icon name="splitrows"></wp-icon>Stacked</button>\
  </div>\
  <div class="wps-editor-row" ref="row" :class="{\'with-shared\': sharedVisible}">\
  <section id="shared-db" ref="sharedPane" class="wps-shared-pane" aria-label="Shared database"\
    :style="{flexBasis: sharedWidth + \'%\'}"><slot name="shared"></slot></section>\
  <div class="wps-shared-divider" id="shared-divider" role="separator" tabindex="0" aria-label="Resize shared database"\
    aria-orientation="vertical" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="sharedShare" aria-controls="shared-db"\
    @pointerdown="startSharedResize" @keydown="resizeSharedByKey"></div>\
  <div class="editor-content" ref="content">\
    <div class="source-pane" ref="sourcePane">\
      <input id="file-input" ref="fileInput" type="file" :accept="openAccept" hidden @change="fileChosen">\
      <div class="source-toolbar" role="toolbar" aria-label="Document tools">\
        <div v-for="tool in tools" :key="tool.group" class="toolbar-group" role="group" :aria-label="tool.group">\
          <button v-for="item in tool.items" :key="item.id" :id="item.id" type="button" class="ui-button icon-only"\
            :aria-label="item.label" :title="item.label" @click="run(item.action)">\
            <wp-icon :name="item.icon"></wp-icon><span class="ui-button-label">{{ item.label }}</span></button>\
        </div>\
        <div class="toolbar-group" role="group" aria-label="Search tools">\
          <button id="source-search" type="button" class="ui-button icon-only" aria-label="Find and replace"\
            aria-controls="editor-search" aria-expanded="false" title="Find and replace (Ctrl or Command + F)">\
            <wp-icon name="search"></wp-icon><span class="ui-button-label">Find and replace</span></button>\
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
      <div id="problems" class="problems" role="region" aria-label="Problems" hidden></div>\
    </div>\
    <div class="hdivider" id="source-divider" role="separator" tabindex="0" :aria-label="dividerLabel"\
      :aria-orientation="beside ? \'vertical\' : \'horizontal\'" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="sourceShare"\
      aria-controls="terminal" @pointerdown="startSourceResize" @keydown="resizeSourceByKey"></div>\
    <section id="terminal" class="chart-pane wps-terminal-pane" aria-label="Terminal"><slot name="terminal"></slot></section>\
  </div>\
  </div>\
  <div class="editor-foot"><span role="status">{{ footText }}</span><span>UTF-8 · Browser-local source</span></div>\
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
