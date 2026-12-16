/* Error and output text: short summaries of Prolog error terms and the
   tidying of terminal output (quoted output data, SWI-WASM warnings and timing
   lines), statechart trace terms in the logger's wording, and node error
   messages and actor exit reasons. Pure functions with no DOM, shared by the demonstrator, Web Prolog
   Studio and Node tests. Moved from web/demonstrator.html with unchanged
   behaviour; see docs/EDITOR_UI_PLAN.md (phase 4). The summaries read terms
   with the browser runtime's helpers, so the module is made from
   SwiWasmNode.helpers: in a browser on load, from the runtime loaded before
   it; under Node with create(helpers). */
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = {create: factory};
  else {
    root.WPClient = root.WPClient || {};
    root.WPClient.outputFormat = factory(root.SwiWasmNode.helpers);
  }
}(typeof window !== 'undefined' ? window : this, function(helpers) {
  'use strict';

  var unwrapPrologCompound = helpers.unwrapPrologCompound;
  var stripRuntimeErrorScaffolding = helpers.stripRuntimeErrorScaffolding;
  var exceptionDisplayTerm = helpers.exceptionDisplayTerm;
  var splitTopLevelArgs = helpers.splitTopLevelArgs;
  var sanitizeDownReasonTerm = helpers.sanitizeDownReasonTerm;

  function humanizeErrorToken(text) {
    var value = String(text || "").trim();
    if (/^[a-z][a-z0-9_]*$/.test(value)) {
      return value.replace(/_/g, " ");
    }
    return value;
  }

  function prologTermKindDescription(text) {
    var value = String(text || "").trim();
    if (/^(?:_|[A-Z])[A-Za-z0-9_]*$/.test(value)) {
      return "a variable";
    }
    if (value === "[]" ||
        /^[a-z][A-Za-z0-9_]*$/.test(value) ||
        /^'(?:[^'\\]|\\.)*'$/.test(value)) {
      return "an atom";
    }
    if (/^[+-]?[0-9]+$/.test(value)) {
      return "an integer";
    }
    if (/^[+-]?(?:(?:[0-9]+\.[0-9]*)|(?:[0-9]*\.[0-9]+))(?:[eE][+-]?[0-9]+)?$/.test(value) ||
        /^[+-]?[0-9]+[eE][+-]?[0-9]+$/.test(value)) {
      return "a float";
    }
    if (/^[+-]?[0-9]+r[0-9]+$/.test(value)) {
      return "a number";
    }
    if (/^"(?:[^"\\]|\\.)*"$/.test(value)) {
      return "a string";
    }
    if (/^\[/.test(value)) {
      return "a list";
    }
    if (/^(?:_|[a-z][A-Za-z0-9_]*)\s*\{/.test(value)) {
      return "a dict";
    }
    if (/^(?:[a-z][A-Za-z0-9_]*|'(?:[^'\\]|\\.)*')\s*\(/.test(value)) {
      return "a compound term";
    }
    return "a term";
  }

  // A list of one-character atoms, as a code-less node may write a message
  // made with atom_chars/2: [s,x,m,l,'_',e,r,r,o,r,' ',...]. The characters
  // joined, or null for any other text.
  function charListText(text) {
    var value = String(text).trim();
    var item = /\s*(?:'((?:[^'\\]|\\.|'')?)'|([^,\]'\s]))\s*(,|\])/y;
    var out = "";
    var match;
    if (value.length < 3 || value[0] !== "[" || value[value.length - 1] !== "]") return null;
    item.lastIndex = 1;
    while ((match = item.exec(value))) {
      var c = match[1] !== undefined ? match[1] : match[2];
      if (c === "''") c = "'";
      else if (c.length === 2 && c[0] === "\\") {
        c = ({n: "\n", t: "\t", "\\": "\\", "'": "'"})[c[1]] || c[1];
      }
      if (c.length !== 1) return null;
      out += c;
      if (match[3] === "]") return item.lastIndex === value.length ? out : null;
    }
    return null;
  }

  function humanizePrologErrorTerm(text) {
    var value = stripRuntimeErrorScaffolding(text);
    var args = unwrapPrologCompound(value, "exception");
    if (args && args.length >= 1) {
      return humanizePrologErrorTerm(args[0]);
    }
    args = unwrapPrologCompound(value, "error");
    if (args && args.length >= 1) {
      return humanizePrologErrorTerm(args[0]);
    }
    args = unwrapPrologCompound(value, "statechart_startup_error");
    if (args && args.length >= 1) {
      var startupMessage = args[0];
      if (/^"(?:[^"\\]|\\.)*"$/.test(startupMessage)) {
        try { startupMessage = JSON.parse(startupMessage); } catch (_error) {}
      } else if (charListText(startupMessage) !== null) {
        startupMessage = charListText(startupMessage);
      }
      startupMessage = String(startupMessage)
        .replace(/^Error:\s*/, "")
        .replace(/^sxml_schema:load_sxml_structure\/2:\s*/, "")
        .replace(/\s+\(the document does not conform to the SXML 0\.2 grammar\)$/, "");
      if (/^SXML validation failed\b/.test(startupMessage)) {
        return startupMessage;
      }
      return "Statechart startup error: " + startupMessage;
    }
    if (/^Unknown procedure:\s*/.test(value)) {
      return value;
    }
    args = unwrapPrologCompound(value, "existence_error");
    if (args && args.length >= 2) {
      if (args[0] === "procedure") {
        return "Unknown procedure: " + stripPrivateActorModuleIndicator(args[1]);
      }
      return "Existence error: " + humanizeErrorToken(args[0]) + " " + args[1];
    }
    args = unwrapPrologCompound(value, "permission_error");
    if (args && args.length >= 3) {
      return "Permission error: cannot " +
        humanizeErrorToken(args[0]) + " " +
        humanizeErrorToken(args[1]) + " " +
        args[2];
    }
    args = unwrapPrologCompound(value, "type_error");
    if (args && args.length >= 2) {
      return "Type error: " +
        humanizeErrorToken(args[0]) + " expected, found " + args[1] +
        " (" + prologTermKindDescription(args[1]) + ")";
    }
    args = unwrapPrologCompound(value, "domain_error");
    if (args && args.length >= 2) {
      return "Domain error: expected " +
        humanizeErrorToken(args[0]) + ", found " + args[1];
    }
    args = unwrapPrologCompound(value, "representation_error");
    if (args && args.length >= 1) {
      return "Representation error: " + humanizeErrorToken(args[0]);
    }
    args = unwrapPrologCompound(value, "evaluation_error");
    if (args && args.length >= 1) {
      return "Evaluation error: " + humanizeErrorToken(args[0]);
    }
    args = unwrapPrologCompound(value, "resource_error");
    if (args && args.length >= 1) {
      return "Resource error: " + humanizeErrorToken(args[0]);
    }
    args = unwrapPrologCompound(value, "syntax_error");
    if (args && args.length >= 1) {
      return "Syntax error: " + args[0];
    }
    args = unwrapPrologCompound(value, "instantiation_error");
    if (value === "instantiation_error" || (args && args.length <= 1)) {
      return "Arguments are not sufficiently instantiated";
    }
    args = unwrapPrologCompound(value, "system_error");
    if (value === "system_error") {
      return "System error";
    }
    if (args && args.length >= 1) {
      return "System error: " + args[0];
    }
    return value;
  }

  function stripPrivateActorModuleIndicator(text) {
    return String(text || "").replace(/^actor_[A-Za-z0-9_]+:/, "");
  }

  function summarizeStructuredError(text) {
    var value = String(text || "").trim();
    var labelMatch = value.match(/^([A-Za-z][A-Za-z ]*(?:error|failure):\s*)(.+)$/i);
    var summarized;
    if (labelMatch) {
      summarized = humanizePrologErrorTerm(labelMatch[2]);
      return labelMatch[1] + summarized;
    }
    return humanizePrologErrorTerm(value);
  }

  function normalizeErrorText(text) {
    var value = text === undefined || text === null ? "unknown error" : String(text).trim();
    if (!value) {
      value = "unknown error";
    }
    value = value.replace(/^error:\s*/i, "");
    value = summarizeStructuredError(value);
    if (!value) {
      value = "unknown error";
    }
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  function normalizeRuntimeErrorMessage(text) {
    var value = text === undefined || text === null ? "unknown error" : String(text).trim();
    var match = value.match(/^([A-Za-z][A-Za-z ]*(?:error|failure):\s*)(.+)$/i);
    if (match) {
      return match[1] + normalizeErrorText(match[2]);
    }
    return normalizeErrorText(value);
  }

  function renderOutputData(data) {
    var text = String(data);
    if (text.length >= 2 && text.charAt(0) === '"' && text.charAt(text.length - 1) === '"') {
      try {
        var parsed = JSON.parse(text);
        if (typeof parsed === "string") {
          return parsed;
        }
      } catch (error) {
      }
    }
    return text;
  }

  function conciseSwiWasmOutput(text) {
    return String(text === undefined || text === null ? "" : text)
      .replace(/\r/g, "")
      .split("\n")
      .filter(function(line) {
        return !/^Warning:\s+\/(?:worker_)?user_code\.pl:\d+:\s*$/.test(line);
      })
      .map(function(line) {
        var wall = /^%\s+(\S+) seconds wall, \S+ seconds CPU, [0-9][0-9,]* inferences\s*$/.exec(line);
        if (wall) return "% " + Number(wall[1]).toFixed(3) + " seconds elapsed";
        var elapsed = /^%\s+[0-9][0-9,]* inferences in (\S+) seconds\s*$/.exec(line);
        if (elapsed) return "% " + Number(elapsed[1]).toFixed(3) + " seconds elapsed";
        var timing = /^%\s+([0-9][0-9,]*)\s+inferences,\s+\S+\s+CPU\s+in\s+(\S+)\s+seconds(?:\s+\([^)]*\))?\s*$/.exec(line);
        if (timing) {
          return "% " + Number(timing[2]).toFixed(3) + " seconds elapsed";
        }
        var match = /^Warning:\s+Local definition of user:([^\s]+)\s+overrides weak import from swi_wasm_actor_bridge\s*$/.exec(line);
        return match
          ? "Warning: " + match[1] + " replaces the built-in definition."
          : line;
      })
      .join("\n");
  }

  // Statechart trace terms in the logger's wording.
  function parseTraceTerm(text) {
    var match = String(text).match(/^([a-z_][A-Za-z0-9_]*)\((.*)\)$/);
    if (!match) {
      return null;
    }
    return {
      name: match[1],
      args: splitTopLevelArgs(match[2])
    };
  }

  function humanizeStatechartTrace(text) {
    var parsed = parseTraceTerm(text);
    if (!parsed) {
      return String(text);
    }
    if (parsed.name === "transition" && parsed.args.length === 4) {
      return "To: " + parsed.args[0] + " -> " + parsed.args[1];
    }
    if (parsed.name === "microstep" && parsed.args.length === 2) {
      return "";
    }
    if (parsed.name === "configuration" && parsed.args.length === 1) {
      return "In: " + parsed.args[0];
    }
    if (parsed.name === "execution" && parsed.args.length === 1) {
      return "Do: " + parsed.args[0];
    }
    if (parsed.name === "external_event" && parsed.args.length === 1) {
      return "On: " + parsed.args[0];
    }
    if (parsed.name === "internal_event" && parsed.args.length === 1) {
      return "On: " + parsed.args[0];
    }
    if (parsed.name === "unmatched" && parsed.args.length === 1) {
      return "NoMatch: " + parsed.args[0];
    }
    if (parsed.name === "invoked" && parsed.args.length === 3) {
      return "   Invoked: " + parsed.args[0] + " " + parsed.args[1] + " at " + parsed.args[2];
    }
    if (parsed.name === "log" && parsed.args.length === 1) {
      return "       Log: " + parsed.args[0];
    }
    return String(text);
  }

  // The error text the terminal shows for a node's error message: the
  // exception term itself, or the short summary (the demonstrator's default).
  // This is the first step of the demonstrator's formatErrorDisplay, after its
  // pid shortening; its sign-in hints for remote nodes are not included.
  function errorText(text, detail) {
    var rawText = String(text === undefined || text === null ? "" : text).trim();
    return detail === "exception"
      ? exceptionDisplayTerm(rawText || "unknown error")
      : normalizeErrorText(rawText);
  }

  // A node's JSON error message as text: its data, or with exceptionTerm its
  // details (the exception term) when it has them.
  function describeJsonError(json, exceptionTerm) {
    if (json && typeof json === "object" && json.type === "error") {
      if (exceptionTerm && Object.prototype.hasOwnProperty.call(json, "details")) {
        return String(json.details || json.data || "unknown error");
      }
      return String(json.data || "unknown error");
    }
    return JSON.stringify(json, null, 2);
  }

  // Why an actor went down, as the terminal reports it.
  function describeDownReason(reason, exceptionTerm) {
    var s = sanitizeDownReasonTerm(reason);
    var m;
    if (exceptionTerm) {
      return exceptionDisplayTerm(s);
    }
    var xmlErrors = [];
    var re = /(\d+)-'([^']+)'/g;
    var xmlMatch;
    if (s.indexOf("xml_parse_error") >= 0) {
      while ((xmlMatch = re.exec(s)) !== null) {
        xmlErrors.push("line " + xmlMatch[1] + ": " + xmlMatch[2]);
      }
      if (xmlErrors.length > 0) {
        return "XML parse error: " + xmlErrors.join("; ");
      }
    }
    var contextMatch = s.match(/context\([^,]*,'([^']+)'\)/);
    if (contextMatch) {
      return contextMatch[1];
    }
    m = s.match(/^exception\((.+)\)$/);
    if (m) {
      return normalizeErrorText(m[1]);
    }
    return s;
  }

  return {
    describeJsonError: describeJsonError,
    describeDownReason: describeDownReason,
    humanizeErrorToken: humanizeErrorToken,
    prologTermKindDescription: prologTermKindDescription,
    humanizePrologErrorTerm: humanizePrologErrorTerm,
    stripPrivateActorModuleIndicator: stripPrivateActorModuleIndicator,
    summarizeStructuredError: summarizeStructuredError,
    normalizeErrorText: normalizeErrorText,
    normalizeRuntimeErrorMessage: normalizeRuntimeErrorMessage,
    renderOutputData: renderOutputData,
    conciseSwiWasmOutput: conciseSwiWasmOutput,
    parseTraceTerm: parseTraceTerm,
    humanizeStatechartTrace: humanizeStatechartTrace,
    errorText: errorText
  };
}));
