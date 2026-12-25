/* Web Prolog Studio shared database pane: the node's shared database, the
   code every actor on the node imports (docs/ARCHITECTURE.md, Shared
   Database and Actor Code), in an editor to the left of the program.

   A SWI node serves its shared database at its root and fixes it when it
   starts, so there it is shown read-only, with Reload and Find.

   On the browser node the pane is a document editor like the program's,
   with the same toolbar (New, Open, Save, Save as, Find), rename and
   recovery (document-actions.js). Its Open menu also starts a document from
   the browser node's own shared database or from another node's. Editing
   does not change what the browser node runs: Apply restarts it with the
   document as its shared database (the page passes it to the terminal,
   toplevel.js), and the badge says whether the document is what runs. The
   name, the badge and Apply sit in the pane's part of the editor's tab
   strip (#shared-tab), level with the program's name. The page keeps what runs between visits (sharedDbStore), and the
   browser node starts with it.

   On the home node of a local Prolog Web, opened with the admin token, the
   pane also offers Start a node with this database (launch-node.js,
   docs/LOCAL_WEB_PLAN.md §7). */
(function(root) {
  'use strict';

  var docs = root.WPStudio && root.WPStudio.documents;
  var actions = root.WPStudio && root.WPStudio.documentActions;
  var STORAGE_KEY = 'wps.sharedDb.v1';
  var DOCUMENT_KEY = 'wps.sharedDoc.v1';
  var OWN_NAME = 'shared_db.pl';

  // The shared database the browser node runs, kept between visits; null
  // when it runs its own.
  var store = {
    KEY: STORAGE_KEY,
    read: function(storage) {
      try {
        var value = JSON.parse((storage || root.localStorage).getItem(STORAGE_KEY));
        return value && typeof value.text === 'string' ? value.text : null;
      } catch (error) {
        return null;
      }
    },
    write: function(text, storage) {
      try {
        if (text === null) (storage || root.localStorage).removeItem(STORAGE_KEY);
        else (storage || root.localStorage).setItem(STORAGE_KEY, JSON.stringify({text: text}));
        return true;
      } catch (error) {
        return false;
      }
    }
  };

  // Where the node's own shared database is read.
  function sourceUrl(node, host) {
    var assets;
    if (!node) return null;
    if (node.browser) {
      assets = host && typeof host.runtimeAssets === 'function' ? host.runtimeAssets() : null;
      return assets && assets.sharedDatabaseUrl ? assets.sharedDatabaseUrl : '/wasm/shared_db.pl';
    }
    return host.endpoint('/');
  }

  // The document name for a node's shared database: shared_db_n3.pl.
  function nameForNode(label) {
    var stem = String(label || 'node').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    return 'shared_db_' + (stem || 'node') + '.pl';
  }

  function fetchText(url, credentials) {
    return root.fetch(url, {cache: 'no-store', credentials: credentials, headers: {Accept: 'text/plain'}})
      .then(function(response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.text();
      });
  }

  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.sharedDbStore = store;
  root.WPStudio.sharedDbUrl = sourceUrl;
  root.WPStudio.sharedDbNameForNode = nameForNode;
  root.WPStudio.components.WpSharedDb = {
    name: 'WpSharedDb',
    props: {
      editorPrefs: Object,
      // From WPStudio.node.describe(); null until the node is known.
      node: {type: Object, default: null},
      codeColoring: {type: String, required: true},
      // The shared database the browser node runs; null for its own.
      running: {type: String, default: null},
      // Whether the browser node can be restarted now.
      canRestart: {type: Boolean, default: false},
      // Nodes whose shared database Open from node offers: {label, url, credentials}.
      sources: {type: Array, default: function() { return []; }},
      // Whether the home node's launcher can start a node with the document.
      launcher: {type: Boolean, default: false}
    },
    // apply: {text, label}, text null for the browser node's own.
    // message: a line for the editor's status line.
    // launch: {text, name}, to start a node with the document.
    emits: ['apply', 'message', 'launch'],
    data: function() {
      return Object.assign(actions.data({recoveryKey: DOCUMENT_KEY, defaultName: OWN_NAME, newName: 'untitled_shared.pl'}), {
        history: {undo: 0, redo: 0},
        status: 'waiting', own: null, error: '', matchesRunning: true, openMenu: false
      });
    },
    computed: {
      browserNode: function() { return !!this.node && this.node.browser; },
      editable: function() { return this.browserNode && this.status === 'ready'; },
      url: function() { return sourceUrl(this.node, root.TrinityHost); },
      nodeLabel: function() { return this.node ? this.node.label : ''; },
      heading: function() { return this.node && !this.node.browser ? 'Shared DB · ' + this.nodeLabel : 'Shared DB'; },
      runningText: function() { return this.running === null ? this.own : this.running; },
      canApply: function() { return this.editable && this.canRestart && !this.matchesRunning; },
      canLaunch: function() { return this.browserNode && this.launcher; },
      badge: function() {
        if (this.status === 'waiting' || this.status === 'loading') return 'loading';
        if (this.status === 'error') return 'unavailable';
        if (!this.node.browser) return 'read-only';
        return this.matchesRunning ? 'running' : 'not running';
      },
      titleNote: function() {
        if (!this.node) return 'The node\'s shared database';
        if (!this.node.browser) {
          return 'The shared database of node ' + this.nodeLabel + ', imported by every actor on it. ' +
            'The node sets it when it starts, so it is read-only here.';
        }
        return this.matchesRunning
          ? 'The browser node runs this shared database: every actor on it imports it.'
          : 'The browser node runs another shared database. Apply restarts it with this one.';
      }
    },
    watch: {
      editorPrefs: function(value) { root.WPStudio.documentActions.configureEditor(this.editor, value); },
      url: function() { this.load(); },
      running: function() { this.compare(); },
      codeColoring: function() { this.applyCodeColoring(); }
    },
    mounted: function() {
      var self = this;
      var whenEditable = function(action) { return function() { if (self.editable) self[action](); }; };
      this.editor = root.Vue.markRaw(root.CodeMirror(this.$refs.host, {
        value: '',
        mode: null,
        screenReaderLabel: 'Shared database source',
        cursorBlinkRate: 0, // editorAccess controls the caret.
        lineNumbers: true,
        lineWrapping: false,
        indentUnit: 4,
        readOnly: true,
        placeholder: 'Waiting for the node…',
        extraKeys: {
          'Ctrl-F': function() { self.search.open(); }, 'Cmd-F': function() { self.search.open(); },
          'Ctrl-H': function() { self.search.open(true); }, 'Cmd-Alt-F': function() { self.search.open(true); },
          'Ctrl-S': whenEditable('saveDocument'), 'Cmd-S': whenEditable('saveDocument'),
          'Shift-Ctrl-S': whenEditable('saveDocumentAs'), 'Shift-Cmd-S': whenEditable('saveDocumentAs')
        }
      }));
      root.WPStudio.documentActions.configureEditor(this.editor, this.editorPrefs);
      this.stopLine = root.WPStudio.documentActions.trackLine(this.editor);
      this.stopBlink = root.WPStudio.paneSearch.editorAccess(this.editor, 'Shared database');
      this.search = root.Vue.markRaw(root.WPStudio.paneSearch.attach(this.editor, this.$el));
      this.applyCodeColoring();
      this.editor.on('changes', function() { self.changed(); });
      this.onPageHide = function() { if (self.editable) self.saveRecovery(); };
      this.onBeforeUnload = function(event) {
        if (self.editable && !self.saveRecovery() && self.dirty) { event.preventDefault(); event.returnValue = ''; }
      };
      // The Open menu closes on a click elsewhere or Escape.
      this.onDocument = function(event) {
        if (!self.openMenu) return;
        if (event.type === 'keydown' ? event.key === 'Escape' : !(self.$refs.open && self.$refs.open.contains(event.target))) {
          self.openMenu = false;
        }
      };
      root.addEventListener('pagehide', this.onPageHide);
      root.addEventListener('beforeunload', this.onBeforeUnload);
      root.document.addEventListener('pointerdown', this.onDocument);
      root.document.addEventListener('keydown', this.onDocument);
      if (this.url) this.load();
    },
    beforeUnmount: function() {
      this.stopLine();
      this.stopBlink();
      root.removeEventListener('pagehide', this.onPageHide);
      root.removeEventListener('beforeunload', this.onBeforeUnload);
      root.document.removeEventListener('pointerdown', this.onDocument);
      root.document.removeEventListener('keydown', this.onDocument);
      root.clearTimeout(this.recoveryTimer);
    },
    methods: Object.assign({}, actions.methods, {
      refresh: function() { if (this.editor) this.editor.refresh(); },
      focus: function() { this.editor.focus(); },
      getText: function() { return this.editor.getValue(); },
      say: function(text) { this.$emit('message', text); },
      applyCodeColoring: function() {
        var overlay = root.WPClient.webPrologOverlay.overlay;
        this.editor.removeOverlay(overlay);
        if (this.codeColoring === 'prolog') this.editor.addOverlay(overlay);
      },
      show: function(text, readOnly) {
        this.loading = true;
        this.editor.setOption('readOnly', readOnly);
        this.editor.setValue(text);
        this.editor.clearHistory();
        this.history = this.editor.historySize();
        this.loading = false;
      },
      // The node's own shared database. On the browser node the document
      // kept from the last visit is shown if there is one, else the node's own.
      load: function() {
        var self = this;
        var url = this.url;
        var browser = this.node.browser;
        this.status = 'loading';
        return fetchText(url, browser ? 'same-origin' : root.TrinityHost.credentials).then(function(text) {
          var recovered;
          if (url !== self.url) return;
          self.own = docs.normalizeText(text);
          if (!browser) {
            self.status = 'ready';
            self.show(self.own, true);
            return;
          }
          recovered = self.restored ? null : self.restoreDocument();
          self.restored = true;
          if (!recovered) {
            self.name = OWN_NAME;
            self.source = self.own;
            self.handle = null;
          }
          self.status = 'ready';
          self.show(recovered ? recovered.text : self.own, false);
          self.changed();
          if (recovered && recovered.draft) self.say('Recovered unsaved changes to ' + self.name);
        }).catch(function(error) {
          if (url !== self.url) return;
          self.own = null;
          self.status = 'error';
          self.error = error.message;
          self.show('% Could not read the shared database of node ' + self.nodeLabel + ': ' + error.message + '\n', true);
        });
      },
      // Whether the document is what the browser node runs.
      compare: function() {
        if (this.editable) this.matchesRunning = this.editor.getValue() === this.runningText;
      },
      replaceDocument: async function(name, text, handle, creating) {
        const replaced = await actions.methods.replaceDocument.call(this, name, text, handle, creating);
        this.history = this.editor.historySize();
        return replaced;
      },
      undoRedo: function(command) {
        if (!this.editable || !this.editor.historySize()[command]) return;
        this.editor[command]();
        this.editor.focus();
      },
      changed: function() {
        this.history = this.editor.historySize();
        if (this.loading || !this.editable) return;
        this.markChanged();
        this.compare();
      },
      openFile: function() {
        this.openMenu = false;
        if (this.editable) this.openDocument();
      },
      openOwn: async function() {
        this.openMenu = false;
        if (this.editable && await this.replaceDocument(OWN_NAME, this.own, null)) {
          this.say('Opened the browser node\'s own shared database');
        }
      },
      openFrom: function(source) {
        var self = this;
        this.openMenu = false;
        if (!this.editable) return;
        this.say('Reading the shared database of node ' + source.label + '…');
        fetchText(source.url, source.credentials).then(async function(text) {
          var opened = await self.replaceDocument(nameForNode(source.label), text, null);
          self.say(opened ? 'Opened the shared database of node ' + source.label : '');
        }).catch(function(error) {
          // A node that sends no CORS headers cannot be read from another origin.
          self.say('Could not read the shared database of node ' + source.label + ': ' +
            (error instanceof TypeError ? 'the node could not be reached, or it does not let this page read it' : error.message));
        });
      },
      apply: function() {
        var text;
        if (!this.canApply) return;
        text = this.editor.getValue();
        this.$emit('apply', {text: text === this.own ? null : text, label: this.name});
      },
      reload: function() { if (this.url) this.load(); },
      launch: function() {
        if (this.editable && this.launcher) this.$emit('launch', {text: this.editor.getValue(), name: this.name});
      }
    }),
    template: '\
<div class="wps-shared">\
  <Teleport defer to="#shared-tab">\
    <wp-icon name="database"></wp-icon>\
    <button v-if="editable" id="shared-filename" type="button" class="wps-shared-name" aria-haspopup="dialog"\
      aria-controls="shared-rename" title="Rename the shared database document" @click="startRename">{{ name }}</button>\
    <span v-else class="wps-shared-heading">{{ heading }}</span>\
    <span v-if="editable" id="shared-dirty" class="wps-shared-dirty" :aria-label="dirty ? \'Unsaved changes\' : null"\
      :title="dirty ? \'Unsaved changes\' : null">{{ dirty ? \'*\' : \'\' }}</span>\
    <span v-if="badge" id="shared-badge" class="wps-shared-badge" :class="{\'wps-shared-pending\': badge === \'not running\'}"\
      :title="titleNote">{{ badge }}</span>\
    <button v-if="browserNode" id="shared-apply" type="button" class="ui-button wps-shared-apply" :disabled="!canApply"\
      title="Restart the browser node with this shared database" @click="apply">\
      <wp-icon name="play"></wp-icon><span class="ui-button-label">Apply</span></button>\
  </Teleport>\
  <input v-if="browserNode" id="shared-file-input" ref="fileInput" type="file" :accept="openAccept" hidden @change="fileChosen">\
  <div class="source-toolbar wps-shared-toolbar" role="toolbar" aria-label="Shared database tools">\
    <div v-if="browserNode" class="toolbar-group" role="group" aria-label="Shared database history">\
      <button id="shared-undo" type="button" class="ui-button icon-only" aria-label="Undo shared database edit" title="Undo shared database edit"\
        :disabled="!editable || !history.undo" @click="undoRedo(\'undo\')"><wp-icon name="undo"></wp-icon></button>\
      <button id="shared-redo" type="button" class="ui-button icon-only" aria-label="Redo shared database edit" title="Redo shared database edit"\
        :disabled="!editable || !history.redo" @click="undoRedo(\'redo\')"><wp-icon name="redo"></wp-icon></button>\
    </div>\
    <div v-if="browserNode" class="toolbar-group" role="group" aria-label="Shared database document">\
      <button id="shared-new" type="button" class="ui-button icon-only" :disabled="!editable" aria-label="New shared database"\
        title="New shared database" @click="newDocument"><wp-icon name="file-new"></wp-icon><span class="ui-button-label">New shared database</span></button>\
      <span ref="open" class="wps-shared-open">\
        <button id="shared-open" type="button" class="ui-button icon-only" :disabled="!editable" aria-haspopup="menu"\
          aria-controls="shared-open-menu" :aria-expanded="String(openMenu)" aria-label="Open shared database"\
          title="Open shared database: a file, the browser node\'s own or a node\'s" @click="openMenu = !openMenu">\
          <wp-icon name="folder"></wp-icon><span class="ui-button-label">Open shared database</span></button>\
        <div v-if="openMenu" id="shared-open-menu" class="wps-menu" role="menu" aria-label="Open shared database">\
          <button id="shared-open-file" type="button" role="menuitem" @click="openFile">A file…</button>\
          <button id="shared-open-own" type="button" role="menuitem" @click="openOwn">The browser node\'s own</button>\
          <template v-if="sources.length">\
            <div class="wps-menu-separator"></div>\
            <p class="wps-menu-title">The shared database of node</p>\
            <button v-for="source in sources" :key="source.label" type="button" role="menuitem" class="wps-shared-source"\
              @click="openFrom(source)">{{ source.label }}</button>\
          </template>\
        </div>\
      </span>\
      <button id="shared-save" type="button" class="ui-button icon-only" :disabled="!editable" aria-label="Save shared database"\
        title="Save shared database" @click="saveDocument"><wp-icon name="download"></wp-icon><span class="ui-button-label">Save shared database</span></button>\
      <button id="shared-save-as" type="button" class="ui-button icon-only" :disabled="!editable" aria-label="Save shared database as"\
        title="Save shared database as" @click="saveDocumentAs"><wp-icon name="copy"></wp-icon><span class="ui-button-label">Save shared database as</span></button>\
    </div>\
    <div v-if="canLaunch" class="toolbar-group" role="group" aria-label="Local Prolog Web">\
      <button id="shared-launch" type="button" class="ui-button icon-only" :disabled="!editable"\
        aria-label="Start a node with this database" title="Start a node on this machine with this shared database, or restart one with it"\
        @click="launch"><wp-icon name="node"></wp-icon><span class="ui-button-label">Start a node with this database</span></button>\
    </div>\
    <div v-else class="toolbar-group" role="group" aria-label="Shared database">\
      <button id="shared-reload" type="button" class="ui-button icon-only" :disabled="!node"\
        aria-label="Read the node\'s shared database again" title="Read the node\'s shared database again" @click="reload">\
        <wp-icon name="restart"></wp-icon><span class="ui-button-label">Read the node\'s shared database again</span></button>\
    </div>\
    <div class="toolbar-group" role="group" aria-label="Search tools">\
      <button id="shared-search" data-search="button" type="button" class="ui-button icon-only" aria-controls="shared-search-panel"\
        aria-expanded="false" aria-label="Find and replace in the shared database" title="Find and replace (Ctrl or Command + F)">\
        <wp-icon name="search"></wp-icon><span class="ui-button-label">Find and replace in the shared database</span></button>\
    </div>\
  </div>\
  <div id="shared-search-panel" data-search="panel" class="editor-search" hidden role="search" aria-labelledby="shared-search-title">\
    <div class="editor-search-heading"><h3 id="shared-search-title">Find and replace</h3>\
      <button data-search="close" type="button" class="ui-button compact-action" aria-label="Close find and replace" title="Close">\
        <wp-icon name="close"></wp-icon><span class="ui-button-label">Close</span></button></div>\
    <div class="editor-search-row"><label for="shared-find">Find</label><input id="shared-find" data-search="find" type="text" autocomplete="off" spellcheck="false">\
      <button data-search="previous" type="button" aria-label="Previous match" title="Previous match (Shift + Return)">Previous</button>\
      <button data-search="next" type="button" aria-label="Next match" title="Next match (Return)">Next</button></div>\
    <div class="editor-search-row"><label for="shared-replace">Replace</label><input id="shared-replace" data-search="replace" type="text"\
      autocomplete="off" spellcheck="false" :disabled="!editable">\
      <button data-search="replace-one" type="button">Replace</button><button data-search="replace-all" type="button">Replace all</button></div>\
    <div class="editor-search-options"><label><input data-search="match-case" type="checkbox">Match case</label>\
      <span data-search="status" role="status" aria-live="polite"></span></div>\
  </div>\
  <div class="code-wrap wps-shared-host" ref="host"></div>\
  <dialog v-if="browserNode" id="shared-rename" ref="renameDialog" aria-labelledby="shared-rename-title" @close="focus">\
    <form id="shared-rename-form" @submit.prevent="finishRename">\
      <h2 id="shared-rename-title">Rename shared database document</h2>\
      <label for="shared-document-name">Filename</label>\
      <input id="shared-document-name" ref="renameInput" v-model="renameValue" type="text" required maxlength="250"\
        autocomplete="off" autocapitalize="off" spellcheck="false" @input="clearRenameError">\
      <div><button id="shared-rename-cancel" type="button" @click="$refs.renameDialog.close()">Cancel</button>\
        <button type="submit" class="primary">Rename</button></div>\
    </form>\
  </dialog>\
</div>'
  };
}(typeof window !== 'undefined' ? window : this));
