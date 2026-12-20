/* Web Prolog Studio icons: <wp-icon name="...">. The SVG paths up to "vspace"
   are a selection copied unchanged from SXML Studio's js/studio-chrome.js
   (see ../../css/PROVENANCE.json), with its diagram editing icons (connect,
   transition, inspect) after them. The rest are new here. */
(function(root) {
  'use strict';
  var paths = {
    shield: 'M12 3l8 3v6c0 5-8 9-8 9s-8-4-8-9V6z M9 12l2 2 4-4',
    monitor: 'M3 4h18v12H3z M12 16v4 M8 20h8',
    sun: 'M16 12a4 4 0 1 1-8 0a4 4 0 1 1 8 0 M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1.5 1.5 M17.5 17.5L19 19 M5 19l1.5-1.5 M17.5 6.5L19 5',
    moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z',
    help: 'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0 M9.5 9a2.5 2.5 0 1 1 4 2c-1 .6-1.5 1-1.5 2 M12 16h.01',
    state: 'M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z M9 12h6 M12 9v6',
    trash: 'M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7',
    undo: 'M3 9h11a6 6 0 0 1 0 12h-3 M3 9l6-6 M3 9l6 6',
    redo: 'M21 9H10a6 6 0 0 0 0 12h3 M21 9l-6-6 M21 9l-6 6',
    plus: 'M12 5v14 M5 12h14', minus: 'M5 12h14', fit: 'M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5 M8 8h8v8H8z',
    extras: 'M6.5 12a1.5 1.5 0 1 1-3 0a1.5 1.5 0 1 1 3 0 M13.5 12a1.5 1.5 0 1 1-3 0a1.5 1.5 0 1 1 3 0 M20.5 12a1.5 1.5 0 1 1-3 0a1.5 1.5 0 1 1 3 0',
    file: 'M14 3H5v18h14V8z M14 3v5h5 M8 12h8 M8 16h5',
    'file-new': 'M14 3H5v18h14V8z M14 3v5h5 M8 14h8 M12 10v8',
    book: 'M3 4h7l2 2 2-2h7v16h-7l-2 2-2-2H3z M12 6v16',
    search: 'M16 10a6 6 0 1 1-12 0a6 6 0 1 1 12 0 M14.5 14.5L21 21',
    format: 'M4 4h16 M10 9h10 M10 14h10 M4 20h16 M3 9l3 2.5L3 14',
    folder: 'M3 7V5h7l2 3h9v12H3z',
    download: 'M12 3v12 M7 10l5 5 5-5 M4 17v4h16v-4',
    play: 'M8 4l12 8-12 8z', stop: 'M5 5h14v14H5z',
    restart: 'M3 10a9 9 0 1 1 2 8 M3 4v6h6',
    close: 'M6 6l12 12 M18 6L6 18',
    copy: 'M8 8h12v13H8z M16 8V3H3v13h5',
    edit: 'M4 16v4h4L20 8l-4-4z M13 7l4 4',
    code: 'M8 6l-6 6 6 6 M16 6l6 6-6 6 M14 3l-4 18',
    split: 'M3 4h18v16H3z M12 4v16', diagram: 'M3 4h7v6H3z M14 14h7v6h-7z M10 7h7v7',
    settings: 'M19.391 8.939 L19.762 10.065 L22.045 10.229 L22.045 13.771 L19.762 13.935 L19.391 15.061 L18.857 16.120 L20.355 17.850 L17.850 20.355 L16.120 18.857 L15.061 19.391 L13.935 19.762 L13.771 22.045 L10.229 22.045 L10.065 19.762 L8.939 19.391 L7.880 18.857 L6.150 20.355 L3.645 17.850 L5.143 16.120 L4.609 15.061 L4.238 13.935 L1.955 13.771 L1.955 10.229 L4.238 10.065 L4.609 8.939 L5.143 7.880 L3.645 6.150 L6.150 3.645 L7.880 5.143 L8.939 4.609 L10.065 4.238 L10.229 1.955 L13.771 1.955 L13.935 4.238 L15.061 4.609 L16.120 5.143 L17.850 3.645 L20.355 6.150 L18.857 7.880 Z M15.4 12a3.4 3.4 0 1 0-6.8 0a3.4 3.4 0 1 0 6.8 0',
    menu: 'M4 6h16 M4 12h16 M4 18h16',
    splitrows: 'M3 4h18v16H3z M3 12h18',
    'flow-right': 'M3 5h5v5H3z M16 14h5v5h-5z M5.5 10v6.5H12',
    'flow-down': 'M4 3h5v5H4z M15 16h5v5h-5z M9 5.5h8.5V12',
    hspace: 'M4 4v16 M20 4v16 M8 12h8 M10.5 9.5L8 12l2.5 2.5 M13.5 9.5L16 12l-2.5 2.5',
    vspace: 'M4 4h16 M4 20h16 M12 8v8 M9.5 10.5L12 8l2.5 2.5 M9.5 13.5L12 16l2.5-2.5',
    connect: 'M2 7h5v10H2z M17 7h5v10h-5z M7 12h10 M13 9l3 3-3 3',
    transition: 'M11 5h11v14H11z M2 12h9 M7 8l4 4-4 4 M14 12h5 M16.5 9.5v5',
    inspect: 'M4 5h16 M4 12h16 M4 19h16 M8 3v4 M16 10v4 M10 17v4',
    // New in Web Prolog Studio.
    terminal: 'M3 4h18v16H3z M7 9l3 3-3 3 M12 15h5',
    logger: 'M8 6h12 M8 12h12 M8 18h12 M4 6h.01 M4 12h.01 M4 18h.01',
    'panel-left': 'M3 4h18v16H3z M9 4v16',
    'panel-right': 'M3 4h18v16H3z M15 4v16',
    'open-external': 'M14 4h6v6 M20 4l-9 9 M18 14v6H4V6h6',
    node: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18 M3 12h18 M12 3c3 3 3 15 0 18 M12 3c-3 3-3 15 0 18',
    flush: 'M3 3h7v9H3z M5 6h2 M3 12h18c0 4-3 6-7 6l1 3H6l1-5q-4-1-4-4z M12 10h8',
    next: 'M5 5l7 7-7 7 M13 5l7 7-7 7',
    abort: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18 M8.5 8.5l7 7 M15.5 8.5l-7 7',
    messages: 'M4 3v18 M20 3v18 M4 8h13l-3-3 M17 8l-3 3 M20 16H7l3 3 M7 16l3-3',
    eraser: 'M3 13l10-10a2 2 0 0 1 3 0l5 5a2 2 0 0 1 0 3l-9 9H7l-4-4a2 2 0 0 1 0-3z M7 9l8 8 M12 20h10',
    clear: 'M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13',
    database: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6 M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3'
  };
  var arrowheads = {'flow-right': 'M10 12.5L16 16.5L10 20.5Z', 'flow-down': 'M13.5 10L17.5 16L21.5 10Z'};

  var WpIcon = {
    name: 'WpIcon',
    props: {name: {type: String, required: true}},
    render: function() {
      var h = root.Vue.h;
      var name = this.name;
      var filled = name === 'extras';
      var children = [h('path', filled
        ? {d: paths[name], fill: 'currentColor', stroke: 'none'}
        : {d: paths[name] || paths.state})];
      if (arrowheads[name]) {
        children.push(h('path', {d: arrowheads[name], fill: 'currentColor', stroke: 'none'}));
      }
      return h('svg', {
        viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.7',
        'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'ui-icon'
      }, children);
    }
  };

  // The same icon as a DOM element, for what is drawn without Vue: the
  // diagram's state bar asks SXML Studio's chrome (SXMLChrome.icon) for its
  // icons, which this page gives it from here.
  function iconElement(name) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = root.document.createElementNS(ns, 'svg');
    var path = root.document.createElementNS(ns, 'path');
    var head;
    [['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '1.7'], ['stroke-linecap', 'round'],
      ['stroke-linejoin', 'round'], ['aria-hidden', 'true'], ['class', 'ui-icon']].forEach(function(a) { svg.setAttribute(a[0], a[1]); });
    path.setAttribute('d', paths[name] || paths.state);
    svg.appendChild(path);
    if (arrowheads[name]) {
      head = root.document.createElementNS(ns, 'path');
      head.setAttribute('d', arrowheads[name]);
      head.setAttribute('fill', 'currentColor');
      head.setAttribute('stroke', 'none');
      svg.appendChild(head);
    }
    return svg;
  }

  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.iconPaths = paths;
  root.WPStudio.iconElement = iconElement;
  root.SXMLChrome = root.SXMLChrome || {icon: iconElement};
  root.WPStudio.components.WpIcon = WpIcon;
}(typeof window !== 'undefined' ? window : this));
