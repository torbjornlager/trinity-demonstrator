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
    newDocument: function() {
      var options = this.documentOptions;
      var text = options.newText ? options.newText() : '';
      if (this.replaceDocument(options.newName || options.defaultName, text, null)) this.say('New document');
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
        self.name = docs.documentName(result.name, self.documentOptions.extension) || self.name;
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
      var name = docs.documentName(this.renameValue, this.documentOptions.extension);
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
  };

  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.documentActions = {data: data, methods: methods};
}(typeof window !== 'undefined' ? window : this));
