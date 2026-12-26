/* Web Prolog Studio documents: naming, the recovery record kept between
   reloads, and opening and saving files. The naming rule and the save dialog
   follow SXML Studio's js/app.js. No Vue and no CodeMirror here, so the pure
   parts are tested under Node. Web Prolog and SXML documents each have a
   default name and a recovery record of their own. */
(function(root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.WPStudio = root.WPStudio || {components: {}};
    root.WPStudio.documents = api;
  }
}(typeof window !== 'undefined' ? window : this, function() {
  'use strict';

  var DEFAULT_NAME = 'untitled.pl';
  var RECOVERY_KEY = 'wps.recovery.v1';
  var SXML_DEFAULT_NAME = 'untitled.xml';
  var SXML_RECOVERY_KEY = 'wps.sxmlRecovery.v1';
  var TEXT_TYPE = 'text/plain;charset=utf-8';
  var OPEN_ACCEPT = '.pl,.pro,.prolog,.txt,.xml,.sxml';
  var FILE_TYPES = [{description: 'Prolog or SXML source', accept: {'text/plain': ['.pl', '.pro', '.prolog', '.txt', '.xml', '.sxml']}}];

  // A usable filename, with .pl added when there is no extension; null when
  // the name is empty or has characters that file systems reject.
  function documentName(value, extension) {
    var name = String(value === undefined || value === null ? '' : value).trim();
    if (!name || name === '.' || name === '..' || /[\/\\:*?"<>|\x00-\x1f]/.test(name)) return null;
    return /\.[^.]+$/.test(name) ? name : name + (extension || '.pl');
  }

  // The editor kind for a filename: SXML statecharts, or Web Prolog.
  function kindForName(name) {
    return /\.(?:xml|sxml|statechart)$/i.test(String(name || '')) ? 'statechart' : 'prolog';
  }

  function normalizeText(text) {
    return String(text === undefined || text === null ? '' : text).replace(/\r\n?/g, '\n');
  }

  // A document is {name, source}: source is the text as last opened or saved.
  function isDirty(doc, text) {
    return normalizeText(text) !== doc.source;
  }

  // What is kept between reloads: the name, the saved text, and the edited
  // text only when it differs.
  function recoveryRecord(doc, text) {
    var current = normalizeText(text);
    var record = {name: doc.name, source: doc.source, draft: current === doc.source ? null : current};
    if (typeof doc.bundled === 'boolean') record.bundled = doc.bundled;
    return record;
  }

  // A recovery record read back from storage, or null when there is none or
  // it is not one this page wrote.
  function restoreRecovery(json) {
    var saved;
    try { saved = JSON.parse(json); } catch (error) { return null; }
    if (!saved || typeof saved !== 'object' || documentName(saved.name) !== saved.name ||
        typeof saved.source !== 'string' || (saved.draft !== null && typeof saved.draft !== 'string')) {
      return null;
    }
    var record = {name: saved.name, source: saved.source, draft: saved.draft};
    if (typeof saved.bundled === 'boolean') record.bundled = saved.bundled;
    return record;
  }

  function canUseFileSystemAccess(env, picker) {
    return !!(env && env.isSecureContext && typeof env[picker] === 'function');
  }

  function download(env, name, text) {
    var url = env.URL.createObjectURL(new env.Blob([text], {type: TEXT_TYPE}));
    var link = env.document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    env.setTimeout(function() { env.URL.revokeObjectURL(url); }, 1000);
  }

  // Writes text to a file. With a handle from Open or an earlier save, it is
  // written there; otherwise the save dialog asks where, or, without the File
  // System Access API, the browser downloads it. Resolves to
  // {name, handle, downloaded}, or null when the user cancels.
  function saveFile(env, name, text, handle) {
    var target = handle || null;
    var picking = Promise.resolve(target);
    if (!target && canUseFileSystemAccess(env, 'showSaveFilePicker')) {
      // Open the picker first, so that the click still counts as user activation.
      picking = env.showSaveFilePicker({id: 'web-prolog-studio-save', startIn: 'downloads',
        suggestedName: name, types: kindForName(name) === 'statechart'
          ? [{description: 'SXML statechart (.xml)', accept: {'text/plain': ['.xml', '.sxml']}}]
          : [{description: 'Prolog source (.pl)', accept: {'text/plain': ['.pl', '.pro', '.prolog', '.txt']}}]}).catch(function(error) {
        if (error && error.name === 'AbortError') return false;
        if (error && (error.name === 'SecurityError' || error.name === 'NotSupportedError')) return null;
        throw error;
      });
    }
    return picking.then(function(picked) {
      var writable = null;
      if (picked === false) return null;
      if (!picked) {
        download(env, name, text);
        return {name: name, handle: null, downloaded: true};
      }
      return picked.createWritable().then(function(stream) {
        writable = stream;
        return stream.write(new env.Blob([text], {type: TEXT_TYPE}));
      }).then(function() {
        return writable.close();
      }).then(function() {
        return {name: picked.name || name, handle: picked, downloaded: false};
      }, function(error) {
        return Promise.resolve(writable && writable.abort && writable.abort()).catch(function() {}).then(function() {
          throw error;
        });
      });
    });
  }

  // Asks for a file with the File System Access API. Resolves to
  // {name, text, handle}, to null when the user cancels, or to undefined when
  // the API is missing, so the caller falls back to a file input.
  function pickFile(env) {
    if (!canUseFileSystemAccess(env, 'showOpenFilePicker')) return Promise.resolve(undefined);
    return env.showOpenFilePicker({id: 'web-prolog-studio-open', types: FILE_TYPES, multiple: false})
      .then(function(handles) {
        var handle = handles[0];
        return handle.getFile().then(function(file) {
          return file.text().then(function(text) {
            return {name: file.name, text: normalizeText(text), handle: handle};
          });
        });
      }, function(error) {
        if (error && error.name === 'AbortError') return null;
        if (error && (error.name === 'SecurityError' || error.name === 'NotSupportedError')) return undefined;
        throw error;
      });
  }

  return {
    DEFAULT_NAME: DEFAULT_NAME,
    RECOVERY_KEY: RECOVERY_KEY,
    SXML_DEFAULT_NAME: SXML_DEFAULT_NAME,
    SXML_RECOVERY_KEY: SXML_RECOVERY_KEY,
    OPEN_ACCEPT: OPEN_ACCEPT,
    documentName: documentName,
    kindForName: kindForName,
    normalizeText: normalizeText,
    isDirty: isDirty,
    recoveryRecord: recoveryRecord,
    restoreRecovery: restoreRecovery,
    download: download,
    saveFile: saveFile,
    pickFile: pickFile
  };
}));
