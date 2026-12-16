/* Web Prolog Studio logger entries, kept as the demonstrator keeps them (its
   log, flushLogEntries and clearLogger): newest first, at most 1,000, and
   published in batches every 50 ms, because re-rendering the list for every
   wire message starves the page. No DOM and no Vue; the page passes publish,
   which receives the new list. */
(function(root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.WPStudio = root.WPStudio || {components: {}};
    root.WPStudio.logStore = api;
  }
}(typeof window !== 'undefined' ? window : this, function(root) {
  'use strict';

  var MAX_ENTRIES = 1000;
  var FLUSH_MS = 50;
  var DEFAULT_SCOPE = 'Runtime';

  function create(options) {
    var logFormat = options.logFormat || (root.WPClient && root.WPClient.logFormat);
    var schedule = options.setTimeout || root.setTimeout;
    var cancel = options.clearTimeout || root.clearTimeout;
    var now = options.now || function() { return new Date().toLocaleTimeString(); };
    var entries = [];
    var pending = [];
    var timer = null;
    var nextId = 1;

    function flush() {
      if (timer) { cancel(timer); timer = null; }
      if (!pending.length) return;
      entries = pending.reverse().concat(entries);
      pending = [];
      if (entries.length > MAX_ENTRIES) entries.length = MAX_ENTRIES;
      options.publish(entries);
    }

    return {
      add: function(kind, message, scope, direction, chart) {
        var id = nextId++;
        pending.push({
          ...(chart ? {chart: chart} : {}),
          id: id,
          kind: logFormat.normalizeLogKind(kind || 'info'),
          scope: scope || DEFAULT_SCOPE,
          time: now(),
          message: String(message),
          direction: direction || null
        });
        if (!timer) timer = schedule(flush, FLUSH_MS);
        return id;
      },
      flush: flush,
      clear: function() {
        if (timer) { cancel(timer); timer = null; }
        pending = [];
        entries = [];
        nextId = 1;
        options.publish(entries);
      },
      entries: function() { return entries; }
    };
  }

  return {MAX_ENTRIES: MAX_ENTRIES, FLUSH_MS: FLUSH_MS, DEFAULT_SCOPE: DEFAULT_SCOPE, create: create};
}));
