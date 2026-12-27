/* Web Prolog Studio document actions, shared by the editors that hold a
   document: the program editor and, on the browser node, the shared
   database editor. New, Open, Save, Save as, rename, and the recovery record
   kept between reloads. A component mixes these into its own data and
   methods and supplies this.editor (CodeMirror), this.say(text) and the refs
   fileInput, renameDialog and renameInput. Its data's documentOptions name
   the recovery key, the default name, the name of a new document, its text
   (newText, a function; empty without it) and the extension a name without
   one gets (.pl without it). */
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

  function data(options) {
    return {
      documentOptions: options,
      name: options.defaultName,
      source: '',
      bundled: undefined,
      dirty: false,
      renameValue: '',
      renameError: '',
      openAccept: docs.OPEN_ACCEPT,
      handle: null
    };
  }

  var methods = {
    document: function() { return {name: this.name, source: this.source}; },
    storage: function(method, key, value) {
      try { return root.localStorage[method](key, value); }
      catch (error) { return null; }
    },
    // The document kept from the last visit: sets the name and the saved
    // text, and gives the text to show; null when there is none.
    restoreDocument: function() {
      var recovered = docs.restoreRecovery(this.storage('getItem', this.documentOptions.recoveryKey));
      if (!recovered) return null;
      this.name = recovered.name;
      this.source = recovered.source;
      return {text: recovered.draft === null ? recovered.source : recovered.draft, draft: recovered.draft !== null};
    },
    // After an edit: the dirty mark now, the recovery record soon.
    markChanged: function() {
      var self = this;
      this.dirty = docs.isDirty(this.document(), this.editor.getValue());
      root.clearTimeout(this.recoveryTimer);
      this.recoveryTimer = root.setTimeout(function() { self.saveRecovery(); }, 400);
    },
    saveRecovery: function() {
      try {
        root.localStorage.setItem(this.documentOptions.recoveryKey,
          JSON.stringify(docs.recoveryRecord(this.document(), this.editor.getValue())));
        return true;
      } catch (error) {
        this.say('Automatic recovery unavailable · Save your document before leaving');
        return false;
      }
    },
    // Replaces the document, after confirming if that would lose changes.
    replaceDocument: async function(name, text, handle, creating, bundled) {
      if (this.dirty && this.editorPrefs?.confirmReplace !== false && !await root.WPStudio.confirmAction('Discard unsaved changes?',
        'You will lose your changes to “' + this.name + '” if you ' +
          (creating ? 'start a new document.' : 'open “' + name + '”.'),
        creating ? 'Discard and create' : 'Discard and open', 'Keep editing')) return false;
      if (this.beforeReplace) await this.beforeReplace();
      this.bundled = bundled === true;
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
    newDocument: async function() {
      var options = this.documentOptions;
      var text = options.newText ? options.newText() : '';
      if (await this.replaceDocument(options.newName || options.defaultName, text, null, true)) this.say('New document');
    },
    openDocument: function() {
      var self = this;
      docs.pickFile(browserEnv()).then(async function(picked) {
        if (picked === undefined) { self.$refs.fileInput.click(); return; }
        if (picked && await self.replaceDocument(picked.name, picked.text, picked.handle)) self.say('Opened ' + picked.name);
      }).catch(function(error) {
        self.say('Could not open the document: ' + error.message);
      });
    },
    fileChosen: function(event) {
      var self = this;
      var file = event.target.files && event.target.files[0];
      event.target.value = '';
      if (!file) return;
      file.text().then(async function(text) {
        if (await self.replaceDocument(file.name, text, null)) self.say('Opened ' + file.name);
      }).catch(function(error) {
        self.say('Could not open the document: ' + error.message);
      });
    },
    save: function(handle) {
      var self = this;
      var text = this.editor.getValue();
      return docs.saveFile(browserEnv(), this.name, text, handle).then(function(result) {
        if (!result) return;
        self.name = docs.documentName(result.name, self.documentOptions.extension) || self.name;
        self.bundled = false;
        self.source = docs.normalizeText(text);
        self.handle = result.handle ? root.Vue.markRaw(result.handle) : null;
        self.dirty = docs.isDirty(self.document(), self.editor.getValue());
        self.saveRecovery();
        self.say(result.downloaded ? 'Download started · ' + result.name : 'Saved to file ' + result.name);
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
      var name = docs.documentName(this.renameValue, this.documentOptions.extension);
      var input = this.$refs.renameInput;
      if (!name) {
        this.renameError = 'Enter a filename without / \\ : * ? " < > or |.';
        input.setCustomValidity(this.renameError);
        input.reportValidity();
        return;
      }
      if (name !== this.name) { this.handle = null; this.bundled = false; }
      this.name = name;
      this.saveRecovery();
      this.$refs.renameDialog.close();
      this.say('Document named ' + name);
    },
    clearRenameError: function() {
      this.renameError = '';
      this.$refs.renameInput.setCustomValidity('');
    }
  };

  root.WPStudio = root.WPStudio || {components: {}};
  // Escape cancels. Clear the previous result before reusing the dialog.
  root.WPStudio.confirmAction = function(title, detail, action, cancel) {
    var dialog = root.document.getElementById('studio-confirm');
    if (dialog.open) return Promise.resolve(false);
    dialog.querySelector('#confirm-title').textContent = title;
    dialog.querySelector('#confirm-detail').textContent = detail;
    dialog.querySelector('#confirm-action').textContent = action;
    dialog.querySelector('#confirm-cancel').textContent = cancel;
    dialog.returnValue = '';
    return new Promise(function(resolve) {
      dialog.addEventListener('close', function() { resolve(dialog.returnValue === 'accept'); }, {once: true});
      dialog.showModal();
    });
  };
  function configureEditor(cm, prefs) {
    if (!prefs) return;
    cm.operation(function() {
      cm.getWrapperElement().classList.toggle('wps-no-numbers', !prefs.lineNumbers);
      cm.setOption('lineNumbers', prefs.lineNumbers);
      cm.setOption('lineWrapping', prefs.wrap);
      cm.setOption('indentUnit', prefs.tabWidth);
      cm.setOption('tabSize', prefs.tabWidth);
      var wrapper = cm.getWrapperElement();
      wrapper.classList.toggle('wps-guide', prefs.guide);
      wrapper.style.setProperty('--wps-column', prefs.column + 'ch');
      wrapper.classList.toggle('wps-active', prefs.activeLine);
    });
  }

  // A line handle belongs to a document, including when swapping tabs.
  function trackLine(cm) {
    var doc, line;
    function clear() {
      if (line) doc.removeLineClass(line, 'background', 'wps-current-line');
      line = null;
    }
    function update() {
      var next = cm.getLineHandle(cm.getCursor().line);
      if (next === line) return;
      clear();
      doc = cm.getDoc();
      line = next;
      doc.addLineClass(line, 'background', 'wps-current-line');
    }
    cm.on('cursorActivity', update);
    cm.on('swapDoc', update);
    update();
    return function() {
      cm.off('cursorActivity', update);
      cm.off('swapDoc', update);
      clear();
    };
  }
  root.WPStudio.documentActions = {data: data, methods: methods, configureEditor: configureEditor, trackLine: trackLine};
}(typeof window !== 'undefined' ? window : this));
