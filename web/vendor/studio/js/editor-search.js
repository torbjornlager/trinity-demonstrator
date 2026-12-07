/* Literal source search. Replacements use the editor's normal change history. */
(function (global) {
  'use strict';
  function findMatches(source, query, matchCase = false) {
    if (!query) return [];
    const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), matchCase ? 'g' : 'gi');
    return [...source.matchAll(pattern)].map(match => ({from: match.index, to: match.index + match[0].length}));
  }
  function replaceMatches(editor, matches, value, origin) {
    editor.operation(() => {
      for (const match of [...matches].reverse()) editor.replaceRange(value,
        editor.posFromIndex(match.from), editor.posFromIndex(match.to), origin);
    });
  }
  function attach(editor) {
    const panel = document.getElementById('editor-search');
    const button = document.getElementById('source-search');
    const query = document.getElementById('editor-find');
    const replacement = document.getElementById('editor-replace');
    const matchCase = document.getElementById('editor-match-case');
    const count = document.getElementById('editor-search-status');
    const previous = document.getElementById('editor-find-previous');
    const next = document.getElementById('editor-find-next');
    const replace = document.getElementById('editor-replace-one');
    const replaceAll = document.getElementById('editor-replace-all');
    let matches = [], active = -1, marks = [], changing = false, serial = 0;
    const isOpen = () => !panel.hidden;
    function clearMarks() { marks.forEach(mark => mark.clear()); marks = []; }
    function paint(reveal) {
      editor.operation(() => {
        clearMarks();
        for (let i = 0; i < Math.min(matches.length, 1000); i++) marks.push(editor.markText(
          editor.posFromIndex(matches[i].from), editor.posFromIndex(matches[i].to), {className: 'editor-search-match'}));
        if (active >= 0) {
          const match = matches[active], from = editor.posFromIndex(match.from), to = editor.posFromIndex(match.to);
          marks.push(editor.markText(from, to, {className: 'editor-search-current'}));
          if (reveal) { editor.setSelection(from, to); editor.scrollIntoView({from, to}, 30); }
        }
      });
      count.textContent = query.value ? (matches.length ? (active + 1) + ' of ' + matches.length : 'No matches') : 'Enter text to find';
      for (const control of [previous, next, replace, replaceAll]) control.disabled = !matches.length;
    }
    function refresh(reveal = true, start = editor.indexFromPos(editor.getCursor('from'))) {
      matches = findMatches(editor.getValue(), query.value, matchCase.checked);
      active = matches.findIndex(match => match.from >= start);
      if (active < 0 && matches.length) active = 0;
      paint(reveal);
    }
    function move(direction) {
      if (!matches.length) return;
      active = (active + direction + matches.length) % matches.length;
      paint(true);
    }
    function open(focusReplacement = false) {
      const selected = editor.getSelection();
      if (selected && !selected.includes('\n')) query.value = selected;
      panel.hidden = false;
      button.setAttribute('aria-expanded', 'true');
      button.closest('.source-pane').classList.add('search-open');
      editor.refresh(); refresh();
      const field = focusReplacement ? replacement : query;
      field.focus(); field.select();
    }
    function close() {
      panel.hidden = true; clearMarks();
      button.setAttribute('aria-expanded', 'false');
      button.closest('.source-pane').classList.remove('search-open');
      editor.refresh(); editor.focus();
    }
    button.onclick = () => isOpen() ? close() : open();
    document.getElementById('editor-search-close').onclick = close;
    query.oninput = () => refresh();
    matchCase.onchange = () => refresh();
    previous.onclick = () => move(-1); next.onclick = () => move(1);
    function apply(all) {
      if (active < 0) return;
      const selected = all ? matches : [matches[active]], start = selected[0].from;
      changing = true;
      try { replaceMatches(editor, selected, replacement.value, '*source-replace-' + ++serial); }
      finally { changing = false; }
      refresh(true, all ? 0 : start + replacement.value.length);
      if (all) count.textContent = 'Replaced ' + selected.length + (selected.length === 1 ? ' match' : ' matches');
    }
    replace.onclick = () => apply(false); replaceAll.onclick = () => apply(true);
    panel.addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.preventDefault(); close(); }
      else if (event.key === 'Enter' && event.target === query) { event.preventDefault(); move(event.shiftKey ? -1 : 1); }
      else if (event.key === 'Enter' && event.target === replacement) { event.preventDefault(); apply(false); }
    });
    editor.on('change', () => { if (isOpen() && !changing) refresh(false); });
    return {open};
  }
  global.SXMLSearch = {findMatches, replaceMatches, attach};
})(window);
