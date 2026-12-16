/* Web Prolog query text: $Var references, src_text(<editor>) placeholders,
   comment stripping and negation escaping. Pure functions with no DOM, shared
   by the demonstrator, Web Prolog Studio and Node tests. Moved unchanged from
   web/demonstrator.html; see docs/EDITOR_UI_PLAN.md (phase 2). */
(function(root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.WPClient = root.WPClient || {};
    root.WPClient.queryText = api;
  }
}(typeof window !== 'undefined' ? window : this, function() {
  'use strict';

  function isDollarVarStartChar(ch) {
    return ch === "_" || (ch >= "A" && ch <= "Z");
  }

  function isDollarVarContinueChar(ch) {
    return isDollarVarStartChar(ch) ||
      (ch >= "a" && ch <= "z") ||
      (ch >= "0" && ch <= "9");
  }

  function scanQuotedText(text, start) {
    var quote = text.charAt(start);
    var i = start + 1;
    while (i < text.length) {
      if (text.charAt(i) === "\\") {
        i += 2;
        continue;
      }
      if (text.charAt(i) === quote) {
        if (text.charAt(i + 1) === quote) {
          i += 2;
          continue;
        }
        return i + 1;
      }
      i += 1;
    }
    return text.length;
  }

  function scanLineCommentText(text, start) {
    var i = start + 1;
    while (i < text.length && text.charAt(i) !== "\n" && text.charAt(i) !== "\r") {
      i += 1;
    }
    return i;
  }

  function scanBlockCommentText(text, start) {
    var end = text.indexOf("*/", start + 2);
    return end >= 0 ? end + 2 : text.length;
  }

  function rewriteDollarAwareText(text, resolver) {
    var out = "";
    var i = 0;
    var next;
    var ch;
    var j;
    var name;
    while (i < text.length) {
      ch = text.charAt(i);
      if (ch === "'" || ch === "\"" || ch === "`") {
        next = scanQuotedText(text, i);
        out += text.slice(i, next);
        i = next;
        continue;
      }
      if (ch === "%") {
        next = scanLineCommentText(text, i);
        out += text.slice(i, next);
        i = next;
        continue;
      }
      if (ch === "/" && text.charAt(i + 1) === "*") {
        next = scanBlockCommentText(text, i);
        out += text.slice(i, next);
        i = next;
        continue;
      }
      if (ch === "$" && isDollarVarStartChar(text.charAt(i + 1))) {
        j = i + 2;
        while (j < text.length && isDollarVarContinueChar(text.charAt(j))) {
          j += 1;
        }
        name = text.slice(i + 1, j);
        out += resolver(name, text.slice(i, j));
        i = j;
        continue;
      }
      out += ch;
      i += 1;
    }
    return out;
  }

  function rewriteEditorLoadTextAware(text, replacement) {
    var out = "";
    var i = 0;
    var next;
    var ch;
    var match;
    var count = 0;
    var invalidCount = 0;
    while (i < text.length) {
      ch = text.charAt(i);
      if (ch === "'" || ch === "\"" || ch === "`") {
        next = scanQuotedText(text, i);
        out += text.slice(i, next);
        i = next;
        continue;
      }
      if (ch === "%") {
        next = scanLineCommentText(text, i);
        out += text.slice(i, next);
        i = next;
        continue;
      }
      if (ch === "/" && text.charAt(i + 1) === "*") {
        next = scanBlockCommentText(text, i);
        out += text.slice(i, next);
        i = next;
        continue;
      }
      if ((i === 0 || !/[A-Za-z0-9_]/.test(text.charAt(i - 1))) &&
          text.slice(i, i + 8) === "src_text") {
        match = /^src_text\s*\(\s*<editor>\s*\)/.exec(text.slice(i));
        if (match) {
          out += replacement;
          i += match[0].length;
          count += 1;
          continue;
        }
      }
      if (text.slice(i, i + 8) === "<editor>") {
        invalidCount += 1;
        out += "<editor>";
        i += 8;
        continue;
      }
      out += ch;
      i += 1;
    }
    return { text: out, count: count, invalidCount: invalidCount };
  }

  // Names of $Var references in text, in order of first appearance.
  function extractDollarVars(text) {
    var found = [];
    rewriteDollarAwareText(String(text || ""), function(name, original) {
      if (found.indexOf(name) < 0) {
        found.push(name);
      }
      return original;
    });
    return found;
  }

  // Names that have no binding from an earlier answer.
  function unresolvedDollarVars(names, bindings) {
    return names.filter(function(name) {
      return !Object.prototype.hasOwnProperty.call(bindings, name);
    });
  }

  // Replace bound $Var references with their values; leave the rest as written.
  function expandDollarVars(text, bindings) {
    if (!text || typeof text !== "string") {
      return text;
    }
    if (Object.keys(bindings).length === 0) {
      return text;
    }
    return rewriteDollarAwareText(text, function(name, original) {
      if (Object.prototype.hasOwnProperty.call(bindings, name)) {
        return String(bindings[name]);
      }
      return original;
    });
  }

  function escapeNestedPrologNegation(text) {
    var source = String(text || "");
    var output = "";
    var quote = "";
    var index = 0;
    while (index < source.length) {
      var character = source.charAt(index);
      if (!quote) {
        if (character === "'" || character === '"') {
          quote = character;
        }
        output += character;
        index += 1;
        continue;
      }
      if (character !== "\\") {
        output += character;
        if (character === quote) {
          quote = "";
        }
        index += 1;
        continue;
      }
      var start = index;
      while (index < source.length && source.charAt(index) === "\\") {
        index += 1;
      }
      var slashCount = index - start;
      output += source.slice(start, index);
      if (source.charAt(index) === "+" && slashCount % 2 === 1) {
        output += "\\";
      }
      if (source.charAt(index) === quote && slashCount % 2 === 1) {
        output += source.charAt(index);
        index += 1;
      }
    }
    return output;
  }

  function stripCommentLines(text, location) {
    var out = "";
    var i = 0;
    var n = text.length;
    var inLine = false;
    var inBlock = false;
    var inSingle = false;
    var inDouble = false;

    while (i < n) {
      var c = text.charAt(i);
      var next = i + 1 < n ? text.charAt(i + 1) : "";

      if (inLine) {
        if (c === "\n") {
          inLine = false;
          out += c;
        }
        i += 1;
        continue;
      }

      if (inBlock) {
        if (c === "*" && next === "/") {
          inBlock = false;
          i += 2;
        } else {
          if (c === "\n") {
            out += c;
          }
          i += 1;
        }
        continue;
      }

      if (!inSingle && !inDouble) {
        if (c === "%") {
          inLine = true;
          i += 1;
          continue;
        }
        if (c === "/" && next === "*") {
          inBlock = true;
          i += 2;
          continue;
        }
        if (c === "0" && next === "'") {
          out += "0'";
          i += 2;
          if (i >= n) {
            continue;
          }
          c = text.charAt(i);
          next = i + 1 < n ? text.charAt(i + 1) : "";
          if (c === "\\" && i + 1 < n) {
            out += c + next;
            i += 2;
          } else if (c === "'" && next === "'") {
            out += "''";
            i += 2;
          } else {
            out += c;
            i += 1;
          }
          continue;
        }
        if (c === "'") {
          inSingle = true;
          out += c;
          i += 1;
          continue;
        }
        if (c === '"') {
          inDouble = true;
          out += c;
          i += 1;
          continue;
        }
        out += c;
        i += 1;
        continue;
      }

      out += c;

      if (inSingle) {
        if (c === "\\" && i + 1 < n) {
          out += text.charAt(i + 1);
          i += 2;
          continue;
        }
        if (c === "'") {
          if (next === "'") {
            out += next;
            i += 2;
            continue;
          }
          inSingle = false;
        }
        i += 1;
        continue;
      }

      if (inDouble) {
        if (c === "\\" && i + 1 < n) {
          out += text.charAt(i + 1);
          i += 2;
          continue;
        }
        if (c === '"') {
          if (next === '"') {
            out += next;
            i += 2;
            continue;
          }
          inDouble = false;
        }
        i += 1;
        continue;
      }

      i += 1;
    }

    // Interior newlines survive comment stripping. Only the leading blank
    // lines removed below offset a native compiler's one-based line number.
    if (location) location.lineOffset = (out.match(/^\s*/)[0].match(/\n/g) || []).length;
    return out
      .split(/\r?\n/)
      .filter(function(line, idx, arr) {
        if (line.trim() !== "") { return true; }
        return idx > 0 && idx < arr.length - 1;
      })
      .join("\n")
      .trim();
  }

  function clipText(text, maxLen) {
    var s = String(text || "");
    if (s.length <= maxLen) {
      return s;
    }
    return s.slice(0, maxLen) + "...";
  }

  return {
    rewriteDollarAwareText: rewriteDollarAwareText,
    rewriteEditorLoadTextAware: rewriteEditorLoadTextAware,
    extractDollarVars: extractDollarVars,
    unresolvedDollarVars: unresolvedDollarVars,
    expandDollarVars: expandDollarVars,
    escapeNestedPrologNegation: escapeNestedPrologNegation,
    stripCommentLines: stripCommentLines,
    clipText: clipText
  };
}));
