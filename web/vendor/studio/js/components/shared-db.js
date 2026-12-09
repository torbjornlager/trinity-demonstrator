/* Web Prolog Studio shared database pane: the node's shared database, the
   code every actor on the node imports (docs/ARCHITECTURE.md, Shared
   Database and Actor Code), in an editor to the left of the program. A SWI
   node serves it at its root and fixes it when it starts, so it is shown
   read-only. The browser node reads wasm/shared_db.pl; there it can be
   edited, the edit is kept in the browser, and the terminal restarts the
   browser node with it before the next query (toplevel.js). */
(function(root) {
  'use strict';

  var STORAGE_KEY = 'wps.sharedDb.v1';

  // The browser node's edited shared database, kept between visits; null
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

  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.sharedDbStore = store;
  root.WPStudio.sharedDbUrl = sourceUrl;
  root.WPStudio.components.WpSharedDb = {
    name: 'WpSharedDb',
    props: {
      // From WPStudio.node.describe(); null until the node is known.
      node: {type: Object, default: null},
      codeColoring: {type: String, required: true}
    },
    // change: the edited text for the browser node, or null for its own.
    emits: ['change'],
    data: function() {
      return {status: 'waiting', original: null, edited: false, error: ''};
    },
    computed: {
      browserNode: function() { return !!this.node && this.node.browser; },
      editable: function() { return !!this.node && this.node.browser && this.status === 'ready'; },
      url: function() { return sourceUrl(this.node, root.TrinityHost); },
      nodeLabel: function() { return this.node ? this.node.label : ''; },
      badge: function() {
        if (this.status === 'waiting' || this.status === 'loading') return 'loading';
        if (this.status === 'error') return 'unavailable';
        if (!this.node.browser) return 'read-only';
        return this.edited ? 'edited' : '';
      },
      titleNote: function() {
        if (!this.node) return 'The node\'s shared database';
        if (!this.node.browser) {
          return 'The shared database of node ' + this.nodeLabel + ', imported by every actor on it. ' +
            'The node sets it when it starts, so it is read-only here.';
        }
        return this.edited
          ? 'Edited: the browser node restarts with this shared database before the next query.'
          : 'The browser node\'s shared database, imported by every actor on it. Edit it to try other shared code.';
      }
    },
    watch: {
      url: function() { this.load(); },
      codeColoring: function() { this.applyCodeColoring(); }
    },
    mounted: function() {
      var self = this;
      this.editor = root.Vue.markRaw(root.CodeMirror(this.$refs.host, {
        value: '',
        mode: null,
        lineNumbers: true,
        lineWrapping: false,
        indentUnit: 4,
        readOnly: true,
        placeholder: 'Waiting for the node…'
      }));
      this.applyCodeColoring();
      this.editor.on('changes', function() { self.changed(); });
      if (this.url) this.load();
    },
    methods: {
      refresh: function() { if (this.editor) this.editor.refresh(); },
      getText: function() { return this.editor.getValue(); },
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
        this.loading = false;
      },
      load: function() {
        var self = this;
        var url = this.url;
        var host = root.TrinityHost;
        var browser = this.node.browser;
        this.status = 'loading';
        this.edited = false;
        return root.fetch(url, {cache: 'no-store', credentials: browser ? 'same-origin' : host.credentials,
          headers: {Accept: 'text/plain'}}).then(function(response) {
          if (!response.ok) throw new Error('HTTP ' + response.status);
          return response.text();
        }).then(function(text) {
          var kept = browser ? store.read() : null;
          if (url !== self.url) return;
          self.original = text;
          self.status = 'ready';
          self.show(kept === null ? text : kept, !browser);
          self.changed();
        }).catch(function(error) {
          if (url !== self.url) return;
          self.original = null;
          self.status = 'error';
          self.error = error.message;
          self.show('% Could not read the shared database of node ' + self.nodeLabel + ': ' + error.message + '\n', true);
        });
      },
      // Only the browser node's edits are kept and passed on.
      changed: function() {
        var text;
        if (this.loading || !this.editable) return;
        text = this.editor.getValue();
        this.edited = text !== this.original;
        store.write(this.edited ? text : null);
        this.$emit('change', this.edited ? text : null);
      },
      revert: function() {
        if (this.editable && this.edited) this.editor.setValue(this.original);
        this.editor.focus();
      },
      reload: function() { if (this.url) this.load(); }
    },
    template: '\
<div class="wps-shared">\
  <div class="source-toolbar wps-shared-toolbar" role="toolbar" aria-label="Shared database tools">\
    <span class="wps-shared-title" :title="titleNote">Shared DB<span v-if="badge" class="wps-shared-badge">{{ badge }}</span></span>\
    <div class="toolbar-group" role="group" aria-label="Shared database">\
      <button v-if="browserNode" id="shared-revert" type="button" class="ui-button icon-only" :disabled="!edited"\
        aria-label="Revert to the node\'s shared database" title="Revert to the node\'s shared database" @click="revert">\
        <wp-icon name="undo"></wp-icon><span class="ui-button-label">Revert to the node\'s shared database</span></button>\
      <button v-else id="shared-reload" type="button" class="ui-button icon-only" :disabled="!node"\
        aria-label="Read the node\'s shared database again" title="Read the node\'s shared database again" @click="reload">\
        <wp-icon name="restart"></wp-icon><span class="ui-button-label">Read the node\'s shared database again</span></button>\
    </div>\
  </div>\
  <div class="code-wrap wps-shared-host" ref="host"></div>\
</div>'
  };
}(typeof window !== 'undefined' ? window : this));
