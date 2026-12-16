/* What a Web Prolog program says about itself, for Web Prolog Studio's
   Runner: its opening comment (the description the examples begin with)
   and the example queries of its /** <examples> *\/ comment, each with the
   comment above it. The queries are found as the demonstrator's terminal
   examples menu finds them (extractFileExamples in web/demonstrator.html):
   a query starts at ?- and runs to the next blank line (here, or to a
   comment line, which starts the next query's note). The same for an SXML
   chart: its opening comment and the queries of its <!-- <examples> -->
   comment. Also, for Studio's status line, how many clauses and predicates
   the program defines. */
(function(root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.WPClient = root.WPClient || {};
    root.WPClient.programExamples = api;
  }
}(typeof window !== 'undefined' ? window : this, function() {
  'use strict';

  var OPEN = '/** <examples>', CLOSE = '*/';

  // The example queries: [{note, query}], note being the comment above the query ('' for none).
  function queries(text) {
    var source = String(text || ''), start = source.indexOf(OPEN), end;
    if (start < 0) return [];
    end = source.indexOf(CLOSE, start + OPEN.length);
    if (end < 0) return [];
    return queriesIn(source.slice(start + OPEN.length, end));
  }

  // A chart's example queries, from its <!-- <examples> --> comment, as a
  // program's, and its <!-- <example events> --> (the comment a new chart
  // has): each event, ended by a full stop, as the query $Pid ! Event.
  // with the % comment above it as its note.
  function chartQueries(text) {
    var source = String(text || '');
    var found = /<!--\s*<examples>([\s\S]*?)-->/.exec(source);
    var events = /<!--\s*<example events>([\s\S]*?)-->/.exec(source);
    return (found ? queriesIn(found[1]) : []).concat(events ? eventsIn(events[1]) : []);
  }

  // Keep the author's queries in order, including multi-actor goals. A
  // chart with just <example events> still needs a way to start and stop.
  function chartMenu(text) {
    var items = chartQueries(text);
    if (!items.some(function(item) { return /^\s*statechart_spawn\s*\(/.test(item.query); })) {
      items.unshift({query: 'statechart_spawn(Pid, [src_text(<editor>)]).'});
    }
    if (!items.some(function(item) { return /^\s*statechart_halt\s*\(/.test(item.query); })) {
      items.push({query: 'statechart_halt($Pid, Reply, 1).'});
    }
    return items.map(function(item) {
      return Object.assign({}, item, {
        spawn: /^\s*statechart_spawn\s*\(/.test(item.query),
        halt: /^\s*statechart_halt\s*\(\s*\$Pid\s*,/.test(item.query),
        event: chartEvent(item.query)
      });
    });
  }

  // Only an isolated send is a chart control. Conjunctions, alternate
  // recipients and arbitrary goals keep ordinary terminal semantics.
  function chartEvent(query) {
    var match = /^\s*\$Pid\s*!\s*([\s\S]+)\.\s*$/.exec(query);
    if (!match) return '';
    var event = match[1].trim(), depth = 0, quote = '', c;
    for (var i = 0; i < event.length; i++) {
      c = event[i];
      if (quote) {
        if (c === '\\') i++;
        else if (c === quote) quote = '';
      } else if (c === "'" || c === '"' || c === '`') quote = c;
      else if ('([{'.includes(c)) depth++;
      else if (')]}'.includes(c)) { if (--depth < 0) return ''; }
      else if (!depth && /[,;|!%:.>]/.test(c)) return '';
    }
    return depth || quote ? '' : event;
  }

  // The events of an <example events> comment: terms ended by a full stop
  // (outside quotes and brackets) before white space or the end.
  function eventsIn(block) {
    var out = [], note = [], term = '', quote = null, depth = 0, i, c, line;
    for (i = 0; i < block.length; i++) {
      c = block[i];
      if (quote) {
        term += c;
        if (c === '\\' && i + 1 < block.length) term += block[++i];
        else if (c === quote) quote = null;
      } else if (c === '%' && !term.trim()) {
        line = block.slice(i, block.indexOf('\n', i) < 0 ? block.length : block.indexOf('\n', i));
        note.push(line.replace(/^%+\s?/, '').trim());
        term = '';
        i += line.length - 1;
      } else if (c === '.' && depth === 0 && term.trim() && (i + 1 === block.length || /\s/.test(block[i + 1]))) {
        out.push({note: note.join(' ').replace(/\s+/g, ' ').trim(), query: '$Pid ! ' + term.trim().replace(/\s+/g, ' ') + '.'});
        note = [];
        term = '';
      } else {
        if (c === "'" || c === '"' || c === '`') quote = c;
        else if (c === '(' || c === '[' || c === '{') depth++;
        else if ((c === ')' || c === ']' || c === '}') && depth > 0) depth--;
        if (!term.trim() && /\s/.test(c) && /\n\s*\n/.test(term + c)) note = [];
        term += c;
      }
    }
    return out;
  }

  // A chart's opening comment, before its root element, as {heads, paragraphs}
  // (no heads): the first comment that is not the chart's examples, layout or Studio data.
  function chartAbout(text) {
    var source = String(text || ''), i = 0, end, body, paragraphs = [], current = [];
    for (;;) {
      while (i < source.length && /\s/.test(source[i])) i++;
      if (source.startsWith('<?', i)) {
        end = source.indexOf('?>', i);
        if (end < 0) break;
        i = end + 2;
      } else if (source.startsWith('<!--', i)) {
        end = source.indexOf('-->', i + 4);
        if (end < 0) break;
        body = source.slice(i + 4, end);
        i = end + 3;
        if (/<examples>|<example events>|<layout>|<studio>/.test(body)) continue;
        body.split('\n').forEach(function(line) {
          line = line.trim();
          if (line) current.push(line);
          else if (current.length) { paragraphs.push(current.join(' ')); current = []; }
        });
        if (current.length) paragraphs.push(current.join(' '));
        break;
      } else break;
    }
    return {heads: [], paragraphs: paragraphs};
  }

  function queriesIn(block) {
    var out = [], note = [], lines = null;
    function flush() {
      var query = lines ? lines.join('\n').replace(/\s+$/, '') : '';
      if (query.trim()) {
        out.push({note: note.join(' ').replace(/\s+/g, ' ').trim(), query: query});
        note = [];
      }
      lines = null;
    }
    block.split('\n').forEach(function(line) {
      var trimmed = line.trim();
      if (trimmed.indexOf('?-') === 0) {
        flush();
        lines = [line.replace(/^\s*\?-\s?/, '').replace(/\s+$/, '')];
      } else if (lines !== null && trimmed.charAt(0) === '%') {
        flush();
        note = [trimmed.replace(/^%+\s?/, '')];
      } else if (lines !== null && trimmed !== '') {
        lines.push(line.replace(/\s+$/, ''));
      } else if (lines !== null) {
        flush();
      } else if (trimmed.charAt(0) === '%') {
        note.push(trimmed.replace(/^%+\s?/, ''));
      } else if (trimmed !== '') {
        note = [];
      }
    });
    flush();
    return out;
  }

  // The opening comment: {heads, paragraphs}. Heads are its %% lines (ping_pong is det.); the
  // rest, in paragraphs, a line starting with @ (@author) beginning one of its own. A /** comment
  // that opens the program counts too, without its <module> mark. None: both empty.
  function about(text) {
    var lines = String(text || '').split('\n'), i = 0, heads = [], paragraphs = [], current = [];
    function paragraph() {
      if (current.length) paragraphs.push(current.join(' ').replace(/\s+/g, ' ').trim());
      current = [];
    }
    function add(line) {
      if (line === '') paragraph();
      else {
        if (line.charAt(0) === '@') paragraph();
        current.push(line);
      }
    }
    while (i < lines.length && lines[i].trim() === '') i++;
    if (i < lines.length && /^\s*%/.test(lines[i])) {
      for (; i < lines.length && /^\s*%/.test(lines[i]); i++) {
        var line = lines[i].trim();
        if (/^%%/.test(line)) { paragraph(); heads.push(line.replace(/^%%+\s*/, '')); }
        else add(line.replace(/^%\s*/, ''));
      }
    } else if (i < lines.length && /^\s*\/\*\*/.test(lines[i]) && lines[i].indexOf(OPEN) < 0) {
      var first = lines[i].replace(/^\s*\/\*\*\s*/, '').replace(/^<module>\s*/, ''), closed = /\*\//.test(first);
      first = first.replace(/\s*\*\/.*$/, '').trim();
      if (first) heads.push(first);
      for (i++; !closed && i < lines.length; i++) {
        closed = /\*\//.test(lines[i]);
        add(lines[i].replace(/\*\/.*$/, '').replace(/^\s*\*?\s?/, '').trim());
      }
    }
    paragraph();
    return {heads: heads, paragraphs: paragraphs};
  }

  // Text in `backquotes` as code: [{text, code}], for the Runner to show.
  function spans(text) {
    return String(text || '').split('`').map(function(part, i) { return {text: part, code: i % 2 === 1}; })
      .filter(function(span) { return span.text !== ''; });
  }

  // The program's clauses and directives, without comments, each up to its end
  // token: a full stop followed by layout, a % or the end, and not part of a
  // symbol atom (such as =..). Quoted atoms, strings and 0'c are kept whole.
  // A last term without its full stop counts too: it is being written.
  var SYMBOL = '#$&*+-./:<=>?@^~\\';
  function quoted(s, i) {
    var q = s[i], j = i + 1;
    while (j < s.length) {
      if (s[j] === '\\') { j += 2; continue; }
      if (s[j] === q) { if (s[j + 1] === q) { j += 2; continue; } return j + 1; }
      j++;
    }
    return s.length;
  }
  function terms(text) {
    var s = String(text || ''), out = [], cur = '', i = 0, n = s.length, c, j, end;
    function push() { if (cur.trim()) out.push(cur.trim()); cur = ''; }
    while (i < n) {
      c = s[i];
      if (c === '%') { j = s.indexOf('\n', i); i = j < 0 ? n : j; cur += ' '; continue; }
      if (c === '/' && s[i + 1] === '*') { j = s.indexOf('*/', i + 2); i = j < 0 ? n : j + 2; cur += ' '; continue; }
      if (c === '0' && s[i + 1] === "'" && !/[A-Za-z0-9_]/.test(s[i - 1] || '')) {
        end = i + (s[i + 2] === '\\' || (s[i + 2] === "'" && s[i + 3] === "'") ? 4 : 3);
        cur += s.slice(i, end); i = end; continue;
      }
      if (c === "'" || c === '"' || c === '`') { end = quoted(s, i); cur += s.slice(i, end); i = end; continue; }
      if (c === '.' && SYMBOL.indexOf(s[i - 1] || ' ') < 0 && (i + 1 >= n || /[\s%]/.test(s[i + 1]))) { push(); i++; continue; }
      cur += c; i++;
    }
    push();
    return out;
  }
  // Where a clause's body starts: the first :- or --> outside brackets and quotes.
  function neck(clause) {
    var depth = 0, i = 0, c;
    while (i < clause.length) {
      c = clause[i];
      if (c === "'" || c === '"' || c === '`') { i = quoted(clause, i); continue; }
      if ('([{'.indexOf(c) >= 0) depth++;
      else if (')]}'.indexOf(c) >= 0) depth--;
      else if (depth === 0 && clause.substr(i, 3) === '-->') return {at: i, dcg: true};
      else if (depth === 0 && clause.substr(i, 2) === ':-' && SYMBOL.indexOf(clause[i + 2] || ' ') < 0) return {at: i, dcg: false};
      i++;
    }
    return {at: clause.length, dcg: false};
  }
  // A head's name/arity, or null for one this does not read (an operator's).
  var NAME = /^([a-z][A-Za-z0-9_]*|'(?:[^'\\]|\\.|'')*'|[#$&*+\-.\/:<=>?@^~\\]+|\[\]|\{\}|!|;)/;
  function indicator(head, dcg) {
    var m, rest, arity = 0, depth = 0, i, c;
    head = head.trim().replace(/^[a-z][A-Za-z0-9_]*:(?![-=])/, '');
    m = NAME.exec(head);
    if (!m) return null;
    rest = head.slice(m[0].length);
    if (rest[0] === '(') {
      arity = 1;
      for (i = 0; i < rest.length; i++) {
        c = rest[i];
        if (c === "'" || c === '"' || c === '`') { i = quoted(rest, i) - 1; continue; }
        if ('([{'.indexOf(c) >= 0) depth++;
        else if (')]}'.indexOf(c) >= 0) { depth--; if (depth === 0) { rest = rest.slice(i + 1); break; } }
        else if (c === ',' && depth === 1) arity++;
      }
    }
    if (rest.trim()) return null;
    return m[0].replace(/^'(.*)'$/, '$1') + '/' + (arity + (dcg ? 2 : 0));
  }
  // {clauses, predicates, directives}: predicates counts the distinct
  // name/arity of the clauses' heads.
  function counts(text) {
    var seen = {}, out = {clauses: 0, predicates: 0, directives: 0};
    terms(text).forEach(function(term) {
      var at, key;
      if (/^(:-|\?-)/.test(term)) { out.directives++; return; }
      out.clauses++;
      at = neck(term);
      key = indicator(term.slice(0, at.at), at.dcg);
      if (key && !seen[key]) { seen[key] = true; out.predicates++; }
    });
    return out;
  }

  return {chartMenu: chartMenu, chartEvent: chartEvent, queries: queries, about: about, chartQueries: chartQueries, chartAbout: chartAbout, spans: spans, counts: counts};
}));
