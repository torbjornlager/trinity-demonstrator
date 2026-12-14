/* What a Web Prolog program says about itself, for Web Prolog Studio's
   Runner: its opening comment (the description the examples begin with)
   and the example queries of its /** <examples> *\/ comment, each with the
   comment above it. The queries are found as the demonstrator's terminal
   examples menu finds them (extractFileExamples in web/demonstrator.html):
   a query starts at ?- and runs to the next blank line (here, or to a
   comment line, which starts the next query's note). */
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
    var source = String(text || ''), start = source.indexOf(OPEN), end, block;
    var out = [], note = [], lines = null;
    if (start < 0) return out;
    end = source.indexOf(CLOSE, start + OPEN.length);
    if (end < 0) return out;
    block = source.slice(start + OPEN.length, end);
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

  return {queries: queries, about: about, spans: spans};
}));
