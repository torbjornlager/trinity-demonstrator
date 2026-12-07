/* Pid and answer display: hiding the local node in pids, binding rows and
   pid recognition. Pure functions with no DOM, shared by the demonstrator,
   Web Prolog Studio and Node tests. Which nodes count as local depends on the
   page's location, so callers pass an isLocal(nodeUrl) predicate. Moved from
   web/demonstrator.html with unchanged behaviour; see docs/EDITOR_UI_PLAN.md
   (phase 2). */
(function(root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.WPClient = root.WPClient || {};
    root.WPClient.pidFormat = api;
  }
}(typeof window !== 'undefined' ? window : this, function() {
  'use strict';

  function localTest(isLocal) {
    return typeof isLocal === "function" ? isLocal : function() { return false; };
  }

  // A whole pid token: 42@localhost, main@localhost or 42@<local node URL>
  // becomes the bare id when enabled; anything else is returned as text.
  function shortenPidToken(text, enabled, isLocal) {
    var m;
    if (!enabled) {
      return String(text);
    }
    m = String(text).match(/^([0-9]+|main)\s*@\s*'?localhost'?$/);
    if (m) {
      return m[1];
    }
    m = String(text).match(/^([0-9]+)@'?(https?:\/\/[^'\s]+)'?$/);
    if (!m) {
      return String(text);
    }
    if (localTest(isLocal)(m[2])) {
      return m[1];
    }
    return String(text);
  }

  // The same, for every pid inside a piece of text.
  function shortenLocalPidsInText(text, enabled, isLocal) {
    var local = localTest(isLocal);
    if (!enabled) {
      return String(text);
    }
    return String(text)
      .replace(/main\s*@\s*'?localhost'?(?=$|[\s,;\.\]\)\}])/g, "main")
      .replace(/([0-9]+)\s*@\s*'?localhost'?(?=$|[\s,;\.\]\)\}])/g, "$1")
      .replace(/([0-9]+)@'?(https?:\/\/[^'"\s,\]\)\}]+)'?/g, function(match, id, node) {
        if (local(node)) {
          return id;
        }
        return match;
      });
  }

  function formatPidDisplay(pid, enabled, isLocal) {
    if (pid === null || pid === undefined) {
      return String(pid);
    }
    return shortenPidToken(String(pid), enabled, isLocal);
  }

  function formatDisplayText(text, enabled, isLocal) {
    var value = text === undefined || text === null ? "" : String(text);
    return shortenLocalPidsInText(value, enabled, isLocal);
  }

  // One answer as toplevel bindings; _-prefixed and X = X bindings are left
  // out, and an answer with none left is "true".
  function formatBindingsRow(row) {
    if (!row || typeof row !== "object") {
      return "true ";
    }
    var parts = [];
    Object.keys(row).forEach(function(key) {
      if (key.charAt(0) === "_") {
        return;
      }
      if (String(row[key]) === key) {
        return;
      }
      parts.push(key + " = " + row[key]);
    });
    if (parts.length === 0) {
      return "true ";
    }
    return parts.join(",\n") + " ";
  }

  function isPidLike(value) {
    return typeof value === "string" &&
      /^[0-9]+(?:@'?(?:https?:\/\/[^'\s]+)'?)?$/.test(value);
  }

  return {
    shortenPidToken: shortenPidToken,
    shortenLocalPidsInText: shortenLocalPidsInText,
    formatPidDisplay: formatPidDisplay,
    formatDisplayText: formatDisplayText,
    formatBindingsRow: formatBindingsRow,
    isPidLike: isPidLike
  };
}));
