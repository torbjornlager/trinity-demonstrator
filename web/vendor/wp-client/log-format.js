/* Protocol logger formatting: field order, cropping, pretty JSON, query
   parameters, transport lines and JavaScript object literals, and the
   logger's entry kinds, labels and filters. Pure functions with no DOM,
   shared by the demonstrator, Web Prolog Studio and Node tests. Moved from
   web/demonstrator.html with unchanged behaviour; see docs/EDITOR_UI_PLAN.md
   (phase 2). */
(function(root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.WPClient = root.WPClient || {};
    root.WPClient.logFormat = api;
  }
}(typeof window !== 'undefined' ? window : this, function() {
  'use strict';

  // Fields in the order of the corresponding Prolog term: commands first by
  // command, pid, goal, options; responses by their type; any others after.
  function protocolLogFieldOrder(value) {
    var responseFields = {
      success: ["type", "pid", "data", "more"],
      error: ["type", "pid", "data", "details"],
      failure: ["type", "pid"],
      output: ["type", "pid", "data", "kind"],
      statechart_trace: ["type", "pid", "data"],
      prompt: ["type", "pid", "data"],
      timeout: ["type", "pid"],
      spawned: ["type", "pid"],
      stop: ["type", "pid"],
      abort: ["type", "pid"],
      responded: ["type", "pid"],
      halted: ["type", "pid", "reply"],
      down: ["type", "pid", "ref", "reason"]
    };
    var preferred = Object.prototype.hasOwnProperty.call(value || {}, "command")
      ? ["command", "pid", "goal", "options"]
      : Object.prototype.hasOwnProperty.call(value || {}, "type")
        ? (responseFields[value.type] || ["type", "pid", "data", "more"])
        : [];
    var keys = [];
    preferred.forEach(function(key) {
      if (Object.prototype.hasOwnProperty.call(value, key)) {
        keys.push(key);
      }
    });
    Object.keys(value || {}).forEach(function(key) {
      if (keys.indexOf(key) < 0) {
        keys.push(key);
      }
    });
    return keys;
  }

  // Rebuild objects, recursively, with their keys in protocol field order.
  function sortProtocolLogValue(value) {
    if (Array.isArray(value)) {
      return value.map(sortProtocolLogValue);
    }
    if (value && typeof value === "object") {
      var out = {};
      protocolLogFieldOrder(value).forEach(function(key) {
        out[key] = sortProtocolLogValue(value[key]);
      });
      return out;
    }
    return value;
  }

  // Shorten strings to 25 characters, recursively, on one line.
  function cropProtocolLogValue(value) {
    if (typeof value === "string") {
      var text = value.replace(/\n/g, " ").replace(/ {2,}/g, " ");
      return text.length > 25 ? text.slice(0, 25) + "..." : text;
    }
    if (Array.isArray(value)) {
      return value.map(cropProtocolLogValue);
    }
    if (value && typeof value === "object") {
      var out = {};
      Object.keys(value).forEach(function(key) {
        out[key] = cropProtocolLogValue(value[key]);
      });
      return out;
    }
    return value;
  }

  // Sorted, cropped JSON for a JSON text, or null when it does not parse.
  function prettyJsonText(text) {
    try {
      return JSON.stringify(
        cropProtocolLogValue(
          sortProtocolLogValue(JSON.parse(String(text)))
        ),
        null,
        2
      );
    } catch (_error) {
      return null;
    }
  }

  // One indented line per query parameter; src_text and long values cropped.
  function formatQueryParams(query) {
    return query.split("&").map(function(p) {
      var eqIdx = p.indexOf("=");
      var key = eqIdx < 0 ? p : p.slice(0, eqIdx);
      var val = eqIdx < 0 ? "" : p.slice(eqIdx + 1);
      try { key = decodeURIComponent(key.replace(/\+/g, " ")); } catch(e) {}
      try { val = decodeURIComponent(val.replace(/\+/g, " ")); } catch(e) {}
      if (key === "src_text") {
        val = val.replace(/\n/g, " ");
        if (val.length > 25) { val = val.slice(0, 25) + "\u2026"; }
      }
      var kv = eqIdx < 0 ? key : key + "=" + val;
      return "  " + (kv.length > 200 ? kv.slice(0, 200) + "\u2026" : kv);
    }).join("\n");
  }

  // A JavaScript object literal in protocol field order, for worker traffic.
  function formatJavaScriptObject(value, level, ancestors) {
    var depth = Number(level || 0);
    var seen = ancestors || [];
    var indent = new Array(depth * 2 + 1).join(" ");
    var childIndent = new Array((depth + 1) * 2 + 1).join(" ");
    var keys;
    var rendered;
    if (value === null) return "null";
    if (value === undefined) return "undefined";
    if (typeof value === "string") {
      return JSON.stringify(cropProtocolLogValue(value));
    }
    if (typeof value === "number") {
      if (Number.isNaN(value)) return "NaN";
      if (value === Infinity) return "Infinity";
      if (value === -Infinity) return "-Infinity";
      return String(value);
    }
    if (typeof value === "bigint") return String(value) + "n";
    if (typeof value === "boolean") return value ? "true" : "false";
    if (typeof value !== "object") return String(value);
    if (seen.indexOf(value) >= 0) return "[Circular]";
    seen.push(value);
    if (Array.isArray(value)) {
      if (value.length === 0) {
        seen.pop();
        return "[]";
      }
      rendered = "[\n" + value.map(function(item) {
        return childIndent + formatJavaScriptObject(item, depth + 1, seen);
      }).join(",\n") + "\n" + indent + "]";
      seen.pop();
      return rendered;
    }
    keys = protocolLogFieldOrder(value);
    if (keys.length === 0) {
      seen.pop();
      return "{}";
    }
    rendered = "{\n" + keys.map(function(key) {
      var property = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key)
        ? key
        : JSON.stringify(key);
      return childIndent + property + ": " +
        formatJavaScriptObject(value[key], depth + 1, seen);
    }).join(",\n") + "\n" + indent + "}";
    seen.pop();
    return rendered;
  }

  // A transport log line: an HTTP request has its query parameters or body
  // laid out one per line, and JSON is pretty printed. display(text) makes
  // the final text presentable (the page hides local nodes in pids with it).
  function formatTransportMessage(message, display) {
    var text = String(message === undefined || message === null ? "" : message);
    var pretty;
    var bodyIndex;
    var show = typeof display === "function" ? display : function(value) { return value; };

    if (/^(GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS) /.test(text)) {
      var spaceIdx = text.indexOf(" ");
      var method = text.slice(0, spaceIdx);
      var rest = text.slice(spaceIdx + 1);
      var qIdx = rest.indexOf("?");
      if (qIdx >= 0) {
        var path = rest.slice(0, qIdx);
        text = method + " " + path + "?\n" + formatQueryParams(rest.slice(qIdx + 1));
      } else {
        bodyIndex = rest.indexOf(" body=");
        if (bodyIndex >= 0) {
          var bodyText = rest.slice(bodyIndex + 6);
          pretty = prettyJsonText(bodyText);
          if (pretty) {
            text = method + " " + rest.slice(0, bodyIndex) + "\n" + pretty;
          } else if (bodyText.indexOf("=") >= 0) {
            text = method + " " + rest.slice(0, bodyIndex) + "\n" + formatQueryParams(bodyText);
          }
        } else {
          try { text = method + " " + decodeURIComponent(rest.replace(/\+/g, " ")); } catch(e) {}
        }
      }
    }

    pretty = prettyJsonText(text);
    if (pretty) {
      return show(pretty);
    }
    return show(text);
  }

  // Logger entries: kinds, labels and filters.
  function normalizeLogKind(kind) {
    if (kind === "warn" ||
        kind === "timing" ||
        kind === "error" ||
        kind === "trace" ||
        kind === "transport") {
      return kind;
    }
    return "info";
  }

  function logKindLabel(entry) {
    return entry.kind === "transport" ? "API" : entry.kind.toUpperCase();
  }

  function logScopeLabel(entry) {
    if (entry.kind === "transport") {
      if (entry.scope === "http")     return "STATELESS HTTP";
      if (entry.scope === "isotope")  return "SEMI-STATEFUL HTTP";
      if (entry.scope === "ws")       return "STATEFUL WEBSOCKET";
      if (entry.scope === "wasm-main") return "MAIN THREAD · JS OBJECT";
      if (entry.scope === "wasm-worker") return "STATEFUL WORKER · JS OBJECT";
    }
    return (entry.scope || "").toUpperCase();
  }

  // The logger's filters: SXML traces only for nodes that run statecharts.
  function loggerFilters(announcedProfile) {
    var filters = [
      { id: "info", label: "Info" },
      { id: "transport", label: "API traffic" }
    ];
    if (announcedProfile === "actor" || announcedProfile === "workbench") {
      filters.splice(1, 0, { id: "trace", label: "SXML trace" });
    }
    return filters;
  }

  // The filter an entry is shown under: traces and API traffic, or Info.
  function logFilterKind(entry) {
    return entry.kind === "trace" || entry.kind === "transport"
      ? entry.kind
      : "info";
  }

  // Stored logger filters (wb.visibleLogKinds, version wb.visibleLogKindsVersion)
  // as a list of known kinds without repeats; null when there are none to read.
  // Before version 2, Info was always shown.
  function restoreLogKinds(stored, storedVersion, knownKinds) {
    var parsed;
    if (!stored) {
      return null;
    }
    try {
      parsed = JSON.parse(stored);
    } catch (_error) {
      return null;
    }
    if (!Array.isArray(parsed)) {
      return null;
    }
    parsed = parsed.filter(function(kind, index, array) {
      return typeof kind === "string" &&
        knownKinds.indexOf(kind) >= 0 &&
        array.indexOf(kind) === index;
    });
    if (storedVersion !== "2" && parsed.indexOf("info") < 0) {
      parsed.unshift("info");
    }
    return parsed;
  }

  return {
    formatTransportMessage: formatTransportMessage,
    protocolLogFieldOrder: protocolLogFieldOrder,
    sortProtocolLogValue: sortProtocolLogValue,
    cropProtocolLogValue: cropProtocolLogValue,
    prettyJsonText: prettyJsonText,
    formatQueryParams: formatQueryParams,
    formatJavaScriptObject: formatJavaScriptObject,
    normalizeLogKind: normalizeLogKind,
    logKindLabel: logKindLabel,
    logScopeLabel: logScopeLabel,
    loggerFilters: loggerFilters,
    logFilterKind: logFilterKind,
    restoreLogKinds: restoreLogKinds
  };
}));
