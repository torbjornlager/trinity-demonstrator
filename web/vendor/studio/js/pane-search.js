/* Find and replace for a second editor, such as the shared database's. It
   behaves as SXML Studio's editor-search.js, which the program editor uses
   and which is copied unchanged (css/PROVENANCE.json), but finds its panel
   inside a container, by data-search names, instead of by page-wide ids. It
   reuses that file's findMatches and replaceMatches. */
(function(root) {
  'use strict';

  function attach(editor, container) {
    var search = root.SXMLSearch;
    var part = function(name) { return container.querySelector('[data-search="' + name + '"]'); };
    var panel = part('panel'), button = part('button'), query = part('find'), replacement = part('replace');
    var matchCase = part('match-case'), count = part('status');
    var previous = part('previous'), next = part('next'), replace = part('replace-one'), replaceAll = part('replace-all');
    var matches = [], active = -1, marks = [], changing = false, serial = 0;
    function isOpen() { return !panel.hidden; }
    function clearMarks() { marks.forEach(function(mark) { mark.clear(); }); marks = []; }
    function paint(reveal) {
      editor.operation(function() {
        var i, match, from, to;
        clearMarks();
        for (i = 0; i < Math.min(matches.length, 1000); i++) {
          marks.push(editor.markText(editor.posFromIndex(matches[i].from), editor.posFromIndex(matches[i].to),
            {className: 'editor-search-match'}));
        }
        if (active >= 0) {
          match = matches[active];
          from = editor.posFromIndex(match.from);
          to = editor.posFromIndex(match.to);
          marks.push(editor.markText(from, to, {className: 'editor-search-current'}));
          if (reveal) { editor.setSelection(from, to); editor.scrollIntoView({from: from, to: to}, 30); }
        }
      });
      count.textContent = query.value ? (matches.length ? (active + 1) + ' of ' + matches.length : 'No matches') : 'Enter text to find';
      [previous, next, replace, replaceAll].forEach(function(control) { control.disabled = !matches.length; });
    }
    function refresh(reveal, start) {
      if (reveal === undefined) reveal = true;
      if (start === undefined) start = editor.indexFromPos(editor.getCursor('from'));
      matches = search.findMatches(editor.getValue(), query.value, matchCase.checked);
      active = matches.findIndex(function(match) { return match.from >= start; });
      if (active < 0 && matches.length) active = 0;
      paint(reveal);
    }
    function move(direction) {
      if (!matches.length) return;
      active = (active + direction + matches.length) % matches.length;
      paint(true);
    }
    function open(focusReplacement) {
      var selected = editor.getSelection();
      var field = focusReplacement ? replacement : query;
      if (selected && selected.indexOf('\n') < 0) query.value = selected;
      panel.hidden = false;
      button.setAttribute('aria-expanded', 'true');
      editor.refresh();
      refresh();
      field.focus();
      field.select();
    }
    function close() {
      panel.hidden = true;
      clearMarks();
      button.setAttribute('aria-expanded', 'false');
      editor.refresh();
      editor.focus();
    }
    function apply(all) {
      var selected, start;
      if (active < 0 || editor.getOption('readOnly')) return;
      selected = all ? matches : [matches[active]];
      start = selected[0].from;
      changing = true;
      try { search.replaceMatches(editor, selected, replacement.value, '*source-replace-' + ++serial); }
      finally { changing = false; }
      refresh(true, all ? 0 : start + replacement.value.length);
      if (all) count.textContent = 'Replaced ' + selected.length + (selected.length === 1 ? ' match' : ' matches');
    }
    button.onclick = function() { if (isOpen()) close(); else open(); };
    part('close').onclick = close;
    query.oninput = function() { refresh(); };
    matchCase.onchange = function() { refresh(); };
    previous.onclick = function() { move(-1); };
    next.onclick = function() { move(1); };
    replace.onclick = function() { apply(false); };
    replaceAll.onclick = function() { apply(true); };
    panel.addEventListener('keydown', function(event) {
      if (event.key === 'Escape') { event.preventDefault(); close(); }
      else if (event.key === 'Enter' && event.target === query) { event.preventDefault(); move(event.shiftKey ? -1 : 1); }
      else if (event.key === 'Enter' && event.target === replacement) { event.preventDefault(); apply(false); }
    });
    editor.on('change', function() { if (isOpen() && !changing) refresh(false); });
    return {open: open, close: close};
  }

  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.paneSearch = {attach: attach};
}(typeof window !== 'undefined' ? window : this));
