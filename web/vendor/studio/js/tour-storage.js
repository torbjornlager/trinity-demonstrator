/* The guided tour runs in a copy of Web Prolog Studio in a frame
   (/studio?tour=demo), as SXML Studio's tour does. Loaded before anything
   else, this gives that copy a localStorage of its own, kept in memory: it
   starts with the visitor's appearance settings and nothing else, and what
   the tour changes (documents, layout, the shared database) is forgotten when
   it ends. The visitor's own documents and layout are never read or written. */
(function(root) {
  'use strict';
  var KEEP = ['wb.themeMode', 'wb.webPrologCodeColoring', 'wb.sxmlCodeColoring', 'wps.ui.v1', 'wps.diagram.v1'];

  function memoryStorage(seed) {
    var items = Object.create(null);
    var storage = {
      getItem: function(key) { key = String(key); return key in items ? items[key] : null; },
      setItem: function(key, value) { items[String(key)] = String(value); },
      removeItem: function(key) { delete items[String(key)]; },
      clear: function() { items = Object.create(null); },
      key: function(n) { var keys = Object.keys(items); return n >= 0 && n < keys.length ? keys[n] : null; }
    };
    Object.defineProperty(storage, 'length', {get: function() { return Object.keys(items).length; }});
    Object.keys(seed).forEach(function(key) { storage.setItem(key, seed[key]); });
    return storage;
  }

  function isTourDemo(search) {
    return /^\?(?:.*&)?tour=demo(?:&|$)/.test(String(search || ''));
  }

  function install(win) {
    var seed = {'wps.welcomeDismissed': '1'};
    var real = null;
    try { real = win.localStorage; } catch (error) { real = null; }
    KEEP.forEach(function(key) {
      var value = null;
      try { value = real && real.getItem(key); } catch (error) { value = null; }
      if (value !== null && value !== undefined) seed[key] = value;
    });
    Object.defineProperty(win, 'localStorage', {value: memoryStorage(seed), configurable: true});
  }

  var api = {memoryStorage: memoryStorage, isTourDemo: isTourDemo, install: install, KEEP: KEEP};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.WPStudio = root.WPStudio || {components: {}};
    root.WPStudio.tourStorage = api;
    if (isTourDemo(root.location && root.location.search)) install(root);
  }
}(typeof window !== 'undefined' ? window : this));
