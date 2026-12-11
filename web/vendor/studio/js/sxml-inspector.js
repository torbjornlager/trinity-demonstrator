/* Web Prolog Studio's SXML Inspector: the selected state's or transition's
   properties, as SXML Studio's Inspector (renderInspector, stateInspector,
   transitionInspector and their fields in its js/app.js, with the
   collapsible sections of its js/studio-chrome.js and the subchart tools of
   its js/studio-tools.js), drawn into a box. No Vue: the diagram calls
   render(box, context) after every change of model or selection.

   context: model, entry (the selected entry), focusItem (an item key to
   highlight), readOnly (while a chart is followed), collapsed (a Set of
   collapsed state keys), and the actions edit(fn) (change model.doc, then
   write it back to the source), select(key, opts), quickAdd(node),
   removeSelected(), openNested(spawnKey), toggleCollapsed(node),
   setSelected(el) (the element to keep selected after an edit),
   uniqueEvent() and rerender(). */
(function(root) {
  'use strict';

  var SECTION_NAMES = {datamodel: 'Datamodel', onentry: 'Entry actions', onexit: 'Exit actions', children: 'Child states',
    defer: 'Deferred events', spawn: 'Actors', description: 'Description', subchart: 'Subchart tools'};
  // Which sections the visitor has opened or closed, by name, for this page.
  var sectionState = new Map();
  // The transition fields shown before they have a value (guard, actions).
  var transitionState = new WeakMap();

  function h(tag, attrs) {
    var e = root.document.createElement(tag);
    var kids = Array.prototype.slice.call(arguments, 2);
    Object.keys(attrs || {}).forEach(function(k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') e.className = v;
      else if (k.slice(0, 2) === 'on') e[k] = v;
      else if (k === 'value') e.value = v;
      else e.setAttribute(k, v === true ? '' : v);
    });
    (function append(list) {
      list.forEach(function(kid) {
        if (Array.isArray(kid)) append(kid);
        else if (kid != null) e.append(kid);
      });
    }(kids));
    return e;
  }

  // Backtick code spans as code elements, so XML in descriptions stays literal.
  function descriptionText(text) {
    var parts = [];
    var ticks = /`+/g;
    var start = 0;
    var opening;
    var closing;
    while ((opening = ticks.exec(text))) {
      while ((closing = ticks.exec(text)) && closing[0] !== opening[0]) { /* the matching run */ }
      if (!closing) { ticks.lastIndex = opening.index + opening[0].length; continue; }
      parts.push(text.slice(start, opening.index), h('code', {}, text.slice(opening.index + opening[0].length, closing.index)));
      start = ticks.lastIndex;
    }
    parts.push(text.slice(start));
    return parts;
  }

  function render(box, context) {
    var model = context.model;
    var entry = context.entry;
    var scroll = box.scrollTop;
    var focus;
    box.replaceChildren();
    if (!model) return;
    entry = entry || model.root;
    box.classList.toggle('compact-transition', entry.kind === 'go');
    box.classList.toggle('compact-state', entry.kind !== 'go');
    if (entry.kind === 'go') transitionInspector(box, entry, context);
    else stateInspector(box, entry.owner ? entry.owner : entry, context);
    box.scrollTop = scroll;
    focus = box.querySelector('.card.focus, .focus');
    if (focus && focus.scrollIntoView) focus.scrollIntoView({block: 'nearest'});
  }

  function controls(context) {
    function input(f, value, onchange, extra) {
      return h('input', Object.assign({'data-f': f, value: value == null ? '' : value, spellcheck: 'false', autocomplete: 'off',
        disabled: context.readOnly, onchange: function(ev) { onchange(ev.target.value.trim()); }}, extra || {}));
    }
    function area(f, value, onchange, rows) {
      var lines = String(value || '').split('\n').length;
      return h('textarea', {class: 'prolog-code', 'data-f': f, value: value || '', rows: Math.max(rows || 1, lines), spellcheck: 'false',
        disabled: context.readOnly,
        oninput: function(ev) { ev.target.rows = Math.max(rows || 1, ev.target.value.split('\n').length); },
        onchange: function(ev) { onchange(ev.target.value); }});
    }
    function selectBox(f, options, value, onchange) {
      var s = h('select', {'data-f': f, disabled: context.readOnly, onchange: function(ev) { onchange(ev.target.value); }},
        options.map(function(o) { return h('option', {value: o[0]}, o[1]); }));
      s.value = value;
      return s;
    }
    function field(label, control, block) {
      return h('div', {class: 'field' + (block ? ' block' : '')}, h('label', {}, label), control);
    }
    function addButton(title, onclick) {
      return h('button', {type: 'button', class: 'panel-add', title: title, 'aria-label': title, disabled: context.readOnly, onclick: onclick}, '+');
    }
    function priorityButtons(list, i, el) {
      return [
        h('button', {type: 'button', class: 'mini priority-button', title: 'Higher priority', 'aria-label': 'Higher priority',
          disabled: context.readOnly || i === 0, onclick: function() { context.edit(function() { root.SXML.move(el, -1); }); }}, '↑'),
        h('button', {type: 'button', class: 'mini priority-button', title: 'Lower priority', 'aria-label': 'Lower priority',
          disabled: context.readOnly || i === list.length - 1, onclick: function() { context.edit(function() { root.SXML.move(el, 1); }); }}, '↓')];
    }
    // A collapsible section, as SXML Studio's chrome makes of its headings:
    // open where it has content, unless the visitor chose otherwise.
    function section(box, name, buttons, body, meaningful) {
      var summary = h('summary', {}, SECTION_NAMES[name], buttons || []);
      var content = h('div', {class: 'ui-section-body'}, body);
      var details = h('details', {class: 'ui-section', 'data-section': name}, summary, content);
      details.open = sectionState.has(name) ? sectionState.get(name) : meaningful && name !== 'subchart';
      if (content.querySelector('.focus')) details.open = true;
      summary.addEventListener('click', function(ev) {
        if (!ev.target.closest('button')) root.setTimeout(function() { sectionState.set(name, details.open); }, 0);
      });
      box.append(details);
      return content;
    }
    return {input: input, area: area, selectBox: selectBox, field: field, addButton: addButton,
      priorityButtons: priorityButtons, section: section};
  }

  function pathOf(n, context) {
    var parts = [];
    var out = h('div', {class: 'insp-path'});
    var p;
    for (p = n; p; p = p.parent) if (p.kind !== 'statechart') parts.unshift(p);
    parts.forEach(function(part, i) {
      if (i) out.append(' › ');
      out.append(h('button', {type: 'button', onclick: function() { context.select(part.key, {reveal: true}); }}, part.id || '(no id)'));
    });
    return out;
  }

  function summary(t) {
    return [h('b', {}, root.SXMLDiagram.trigger(t) || 'Eventless'), t.to.length ? ' · to ' + t.to.join(' ') : ' · stay'];
  }

  function stateInspector(box, n, context) {
    var c = controls(context);
    var SXML = root.SXML;
    var model = context.model;
    var isRoot = n.kind === 'statechart';
    var path = pathOf(n.parent, context);
    var allow = SXML.CHILDREN[n.kind] || [];
    var kids = n.children.filter(function(x) { return x.kind !== 'history'; });
    var id;
    var options;
    var history;
    var ids;
    var body;
    var initial;
    if (path.childElementCount) box.append(path);
    id = c.input('id', n.id, function(v) {
      context.edit(function() {
        if (isRoot) SXML.setAttr(n.el, 'id', v);
        else if (v && !/\s/.test(v)) SXML.renameState(model.doc, n.el, v);
      });
    }, {id: 'state-id', 'aria-label': isRoot ? 'Statechart ID' : 'State ID', placeholder: isRoot ? 'doc1' : 'State ID'});
    box.append(h('div', {class: 'state-heading field'}, h('label', {for: 'state-id'}, 'ID'), id));
    if (!isRoot) {
      box.append(c.field('Type', c.selectBox('kind', [['state', 'state'], ['parallel', 'parallel'], ['final', 'final'], ['history', 'history']], n.kind,
        function(v) { context.edit(function() { context.setSelected(SXML.retag(model.doc, n.el, v)); }); })));
      initial = initialStateField(n, context);
      if (initial) box.append(initial);
    }
    if (isRoot) box.append(c.field('Version', c.input('version', n.el.getAttribute('version'), function(v) { context.edit(function() { SXML.setAttr(n.el, 'version', v); }); })));
    if ((isRoot || n.kind === 'state') && (kids.length || n.initial)) {
      options = kids.map(function(x) { return [x.id, x.id]; });
      if (!kids.some(function(x) { return x.id === n.initial; })) options.unshift([n.initial, n.initial ? n.initial + ' (missing)' : '(choose)']);
      box.append(c.field('Initial', c.selectBox('initial', options, n.initial, function(v) { context.edit(function() { SXML.setAttr(n.el, 'initial', v); }); })));
    }
    if (n.kind === 'history') {
      box.append(c.field('History', c.selectBox('htype', [['shallow', 'shallow — immediate children'], ['deep', 'deep — full configuration']], n.htype,
        function(v) { context.edit(function() { SXML.setAttr(n.el, 'type', v === 'shallow' ? '' : v); }); })));
      history = n.transitions[0];
      ids = n.parent.children.filter(function(x) { return x.kind !== 'history'; }).map(function(x) { return [x.id, x.id]; });
      if (history && !ids.some(function(o) { return o[0] === history.to[0]; })) ids.unshift([history.to.join(' '), history.to.join(' ')]);
      box.append(c.field('Default', c.selectBox('hdefault', ids, history ? history.to.join(' ') : '', function(v) {
        context.edit(function() { var go = history ? history.el : SXML.addTransition(model.doc, n.el, v); go.setAttribute('to', v); });
      })));
      box.append(h('p', {class: 'hint'}, 'A transition to “' + n.id + '” restores what was active in “' + (n.parent.id || 'the root') +
        '” when it was last exited. The default target is used before any history exists.'));
    }
    if (isRoot && model.description) {
      c.section(box, 'description', null, h('div', {class: 'chart-description'}, model.description.split(/\n\s*\n/).map(function(paragraph) {
        return h('p', {}, descriptionText(paragraph.replace(/\s*\n\s*/g, ' ')));
      })), true);
    }
    if (allow.indexOf('datamodel') >= 0) datamodelField(box, n, context, c);
    if (allow.indexOf('onentry') >= 0) actionField(box, n, n.onentry, 'onentry', context, c);
    if (allow.indexOf('state') >= 0) {
      body = h('div', {class: 'child-state-list'});
      n.children.forEach(function(child) {
        body.append(h('div', {class: 'trow'}, h('button', {type: 'button', class: 'tsum', title: child.kind,
          onclick: function() { context.select(child.key, {reveal: true}); }}, child.id || '(no id)')));
      });
      if (!n.children.length) body.append(h('p', {class: 'hint'}, 'None.'));
      c.section(box, 'children', [c.addButton('Add child state', function() { context.quickAdd(n); })], body, n.children.length > 0);
    }
    if (allow.indexOf('go') >= 0 && n.kind !== 'history') {
      box.append(h('div', {class: 'section-title'}, 'Transitions · in priority order',
        c.addButton('Add transition', function() { context.edit(function() { context.setSelected(SXML.addTransition(model.doc, n.el, '')); }); })));
      n.transitions.forEach(function(t, i) {
        box.append(h('div', {class: 'trow'},
          h('button', {type: 'button', class: 'tsum', title: 'Edit this transition', onclick: function() { context.select(t.key, {reveal: false}); }}, summary(t)),
          c.priorityButtons(n.transitions, i, t.el)));
      });
      if (!n.transitions.length) box.append(h('p', {class: 'hint'}, 'None. Use the Transition tool to connect states, or use + for a reaction that stays in this state.'));
    }
    if (allow.indexOf('onexit') >= 0) actionField(box, n, n.onexit, 'onexit', context, c);
    if (allow.indexOf('defer') >= 0) deferField(box, n, context, c);
    if (allow.indexOf('spawn') >= 0) spawnField(box, n, context, c);
    if (!isRoot && (n.compound || n.kind === 'parallel')) {
      box.append(h('button', {type: 'button', class: 'wps-collapse', onclick: function() { context.toggleCollapsed(n); }},
        context.collapsed.has(n.key) ? 'Expand children' : 'Collapse children'));
    }
    if (SXML.isState(n)) subchartTools(box, n, context, c);
    if (!isRoot) {
      box.append(h('div', {class: 'insp-actions', style: 'margin-top:18px'}, h('button', {type: 'button', class: 'danger', disabled: context.readOnly,
        onclick: function() { context.removeSelected(); }}, 'Delete ' + n.kind)));
    }
  }

  function initialStateField(n, context) {
    var eligible;
    if (['state', 'parallel'].indexOf(n.kind) < 0 || !n.parent) return null;
    eligible = ['statechart', 'state'].indexOf(n.parent.kind) >= 0;
    return h('div', {class: 'state-initial-option'}, h('label', {for: 'state-initial'}, 'Initial in parent'),
      h('input', {id: 'state-initial', type: 'radio', name: 'initial-state', 'data-f': 'is-initial', value: n.id,
        checked: eligible && n.parent.initial === n.id, disabled: !eligible || context.readOnly,
        title: eligible ? 'Make this the initial state of its parent' : 'Parallel regions are entered together',
        onchange: function(ev) {
          if (!eligible || !ev.target.checked) return;
          context.edit(function() { root.SXML.setAttr(n.parent.el, 'initial', n.id); context.setSelected(n.el); });
        }}));
  }

  function actionField(box, n, list, name, context, c) {
    var body = [];
    // Separately parsed legacy action blocks are kept; the Inspector never adds a second one.
    (list.length ? list : [null]).forEach(function(it) {
      var control = c.area(it ? it.key : n.key + '/' + name, it ? it.body : '', function(value) {
        context.edit(function() {
          var el;
          if (value.trim()) {
            el = it ? it.el : root.SXML.addItem(context.model.doc, n.el, name);
            root.SXML.setScript(context.model.doc, el, value);
          } else if (it) it.el.remove();
          context.setSelected(n.el);
        });
      }, 2);
      control.setAttribute('aria-label', name === 'onentry' ? 'Entry actions' : 'Exit actions');
      if (it && context.focusItem === it.key) control.classList.add('focus');
      body.push(control);
    });
    c.section(box, name, null, body, list.some(function(it) { return it.body.trim(); }));
  }

  function datamodelField(box, n, context, c) {
    var control = c.area(n.key + '/datamodel', n.datamodels.map(function(it) { return it.body; }).join('\n\n'), function(v) {
      context.edit(function() {
        var el;
        if (v.trim()) {
          el = n.datamodels.length ? n.datamodels[0].el : root.SXML.addItem(context.model.doc, n.el, 'datamodel');
          root.SXML.setScript(context.model.doc, el, v);
          n.datamodels.slice(1).forEach(function(it) { it.el.remove(); });
        } else {
          n.datamodels.forEach(function(it) { it.el.remove(); });
        }
        context.setSelected(n.el);
      });
    }, 3);
    control.setAttribute('aria-label', 'Datamodel Prolog source');
    if (n.datamodels.some(function(it) { return it.key === context.focusItem; })) control.classList.add('focus');
    c.section(box, 'datamodel', null, control, n.datamodels.some(function(it) { return it.body.trim(); }));
  }

  function deferField(box, n, context, c) {
    var SXML = root.SXML;
    var body = n.defers.map(function(d) {
      return h('div', {class: 'card' + (context.focusItem === d.key ? ' focus' : '')},
        h('div', {class: 'card-top'}, h('span', {}, '<defer>'), h('button', {type: 'button', class: 'mini', title: 'Remove', disabled: context.readOnly,
          onclick: function() { context.edit(function() { d.el.remove(); context.setSelected(n.el); }); }}, 'Remove')),
        c.field('On', c.input(d.key + '/on', d.on, function(v) { context.edit(function() { SXML.setAttr(d.el, 'on', v); }); }, {class: 'prolog-code'})),
        c.field('If', c.input(d.key + '/if', d.cond, function(v) { context.edit(function() { SXML.setAttr(d.el, 'if', v); }); }, {placeholder: 'true', class: 'prolog-code'})));
    });
    c.section(box, 'defer', [c.addButton('Add deferred event', function() {
      context.edit(function() { context.setSelected(SXML.addItem(context.model.doc, n.el, 'defer')); });
    })], body, n.defers.length > 0);
  }

  function spawnField(box, n, context, c) {
    var SXML = root.SXML;
    var body = n.spawns.map(function(s) {
      var card = h('div', {class: 'card' + (context.focusItem === s.key ? ' focus' : '')},
        h('div', {class: 'card-top'}, h('span', {}, '<spawn>'), h('button', {type: 'button', class: 'mini', title: 'Remove', disabled: context.readOnly,
          onclick: function() { context.edit(function() { s.el.remove(); context.setSelected(n.el); }); }}, 'Remove')),
        c.field('Type', c.selectBox(s.key + '/type', SXML.SPAWN_TYPES.map(function(t) { return [t, t]; }), s.type, function(v) {
          context.edit(function() {
            s.el.setAttribute('type', v);
            ['goal', 'callback', 'state', 'children'].forEach(function(a) { if (SXML.SPAWN_REQUIRED[v].indexOf(a) < 0) s.el.removeAttribute(a); });
            SXML.SPAWN_REQUIRED[v].forEach(function(a) {
              if (!s.el.hasAttribute(a)) s.el.setAttribute(a, a === 'children' ? '[]' : a === 'state' ? '0' : 'worker');
            });
          });
        })));
      var source;
      (SXML.SPAWN_REQUIRED[s.type] || []).forEach(function(a) {
        card.append(c.field(a[0].toUpperCase() + a.slice(1), c.input(s.key + '/' + a, s.el.getAttribute(a), function(v) {
          context.edit(function() { SXML.setAttr(s.el, a, v); });
        }, {class: 'prolog-code'})));
      });
      card.append(c.field('Options', c.input(s.key + '/options', s.el.getAttribute('options'), function(v) {
        context.edit(function() { SXML.setAttr(s.el, 'options', v); });
      }, {placeholder: '[monitor(true)]', class: 'prolog-code'})));
      source = c.area(s.key, s.body, function(v) { context.edit(function() { SXML.setScript(context.model.doc, s.el, v); }); }, 3);
      if (s.type === 'statechart') source.classList.remove('prolog-code');
      card.append(c.field(s.type === 'statechart' ? 'Nested SXML (kept in CDATA)' : 'Prolog source', source, true));
      if (s.type === 'statechart' && s.body.trim()) {
        card.append(h('div', {class: 'insp-actions'}, h('button', {type: 'button', class: 'wps-open-nested', disabled: context.readOnly,
          onclick: function() { context.openNested(s.key); }}, 'Open nested chart ↗')));
      }
      return card;
    });
    c.section(box, 'spawn', [c.addButton('Add actor', function() {
      context.edit(function() { context.setSelected(SXML.addItem(context.model.doc, n.el, 'spawn')); });
    })], body, n.spawns.length > 0);
  }

  // As SXML Studio's structural editing: duplicate a subtree, or move it to
  // another parent, with a preview of what changes.
  function subchartTools(box, entry, context, c) {
    var SXML = root.SXML;
    var Studio = root.SXMLStudio;
    var model = context.model;
    var body = [h('button', {type: 'button', disabled: context.readOnly,
      onclick: function() { context.edit(function() { context.setSelected(Studio.duplicate(model.doc, entry.el)); }); }}, 'Duplicate subtree')];
    var choices = model.nodes.filter(function(n) {
      return n !== entry.parent && !entry.el.contains(n.el) && (SXML.CHILDREN[n.kind] || []).indexOf(entry.kind) >= 0;
    });
    var preview;
    var destination;
    function byId(doc, id) {
      return Array.prototype.slice.call(doc.querySelectorAll('[id]')).filter(function(x) { return x.getAttribute('id') === id; })[0];
    }
    function describe() {
      var doc = model.doc.cloneNode(true);
      var el = byId(doc, entry.id);
      var target = destination === model.root ? doc.documentElement : byId(doc, destination.id);
      var oldParent = entry.parent === model.root ? doc.documentElement : byId(doc, entry.parent.id);
      var moved;
      Studio.reparent(doc, el, target);
      moved = SXML.build(doc);
      preview.textContent = 'Move ' + entry.id + ' from ' + (entry.parent.id || 'root') + ' to ' + (destination.id || 'root') + '.\n' +
        'Destination initial: ' + (el.parentNode.getAttribute('initial') || '(none)') + '.\n' +
        'Old parent initial: ' + oldParent.getAttribute('initial') + '.\n' +
        'Existing transition targets stay the same; ancestor handlers, entry/exit behavior and layout can change.\n' +
        moved.problems.map(function(p) { return p.message; }).join('\n');
    }
    if (choices.length) {
      preview = h('pre', {class: 'move-preview'});
      destination = choices[0];
      describe();
      body.push(h('details', {class: 'tools-card'}, h('summary', {}, 'Move to another parent'),
        c.field('Parent', c.selectBox('move-parent', choices.map(function(n) { return [n.key, n.id || 'root']; }), destination.key, function(key) {
          destination = choices.filter(function(n) { return n.key === key; })[0];
          describe();
        })), preview,
        h('button', {type: 'button', disabled: context.readOnly, onclick: function() {
          context.edit(function() { Studio.reparent(model.doc, entry.el, destination.el); context.setSelected(entry.el); });
        }}, 'Apply move')));
    }
    c.section(box, 'subchart', null, body, false);
  }

  function setTrigger(el, mode, value) {
    if (mode === 'event') {
      root.SXML.setAttr(el, 'on', value);
      el.removeAttribute('after');
    } else if (mode === 'after') {
      root.SXML.setAttr(el, 'after', value);
      el.removeAttribute('on');
    } else {
      el.removeAttribute('on');
      el.removeAttribute('after');
    }
  }

  function transitionInspector(box, t, context) {
    var c = controls(context);
    var SXML = root.SXML;
    var model = context.model;
    var n = t.source;
    var readOnly = context.readOnly;
    var ui = transitionState.get(t.el);
    var path = pathOf(n.parent, context);
    var mode = t.on != null ? 'event' : t.after != null ? 'after' : 'always';
    var target;
    var triggerMode;
    var triggerControls;
    var guardVisible;
    var guardControls;
    var condition;
    var action;
    var priority;
    if (!ui) {
      ui = {event: t.on || '', after: t.after || '', guard: t.cond != null, actions: !!t.body.trim()};
      transitionState.set(t.el, ui);
    }
    if (path.childElementCount) box.append(path);
    target = c.input('to', t.to.join(' '), function(value) {
      context.edit(function() { SXML.setAttr(t.el, 'to', value.split(/\s+/).filter(Boolean).join(' ')); });
    }, {id: 'transition-target', list: 'state-ids', placeholder: 'Stay in ' + (n.id || 'place'), 'aria-label': 'Transition target'});
    box.append(h('datalist', {id: 'state-ids'}, model.nodes.filter(function(x) { return x.id; }).map(function(x) { return h('option', {value: x.id}); })),
      h('div', {class: 'transition-heading'}, h('span', {class: 'transition-source'}, n.id || 'statechart'),
        h('span', {class: 'transition-arrow', 'aria-hidden': 'true'}, '→'), target));

    triggerMode = c.selectBox('trigger-mode', [['event', 'Event'], ['after', 'After'], ['always', 'Eventless']], mode, function(next) {
      context.edit(function() {
        setTrigger(t.el, next, next === 'event' ? ui.event || context.uniqueEvent() : next === 'after' ? ui.after || '1' : '');
      });
    });
    triggerMode.id = 'transition-trigger-mode';
    triggerMode.setAttribute('aria-label', 'Trigger type');
    triggerControls = h('div', {class: 'transition-trigger-controls'}, triggerMode);
    if (mode !== 'always') {
      triggerControls.append(c.input(mode === 'event' ? 'on' : 'after', mode === 'event' ? t.on : t.after, function(next) {
        ui[mode] = next;
        context.edit(function() { setTrigger(t.el, mode, next); });
      }, {class: mode === 'event' ? 'prolog-code' : '', placeholder: mode === 'event' ? 'Event pattern' : 'Seconds',
        inputmode: mode === 'after' ? 'decimal' : 'text', 'aria-label': mode === 'event' ? 'Event pattern' : 'Delay in seconds'}));
      if (mode === 'after') triggerControls.append(h('span', {class: 'transition-unit'}, 's'));
    }
    box.append(h('div', {class: 'field transition-trigger'}, h('label', {for: 'transition-trigger-mode'}, 'Trigger'), triggerControls));

    guardVisible = ui.guard || t.cond != null;
    guardControls = h('div', {class: 'transition-guard-controls'});
    if (guardVisible) {
      condition = c.area('if', t.cond, function(value) { context.edit(function() { SXML.setAttr(t.el, 'if', value); }); }, 2);
      condition.id = 'transition-guard';
      condition.placeholder = 'Prolog goal';
      condition.setAttribute('aria-label', 'Guard condition');
      guardControls.append(condition);
    }
    guardControls.append(h('button', {type: 'button', id: 'transition-guard-toggle', class: 'panel-add', disabled: readOnly,
      title: guardVisible ? 'Remove guard' : 'Add guard', 'aria-label': guardVisible ? 'Remove guard' : 'Add guard', 'aria-expanded': String(guardVisible),
      onclick: function() {
        var field;
        if (guardVisible) context.edit(function() { ui.guard = false; SXML.setAttr(t.el, 'if', ''); });
        else {
          ui.guard = true;
          context.rerender();
          field = box.querySelector('#transition-guard');
          if (field) field.focus();
        }
      }}, guardVisible ? '−' : '+'));
    box.append(h('div', {class: 'field transition-guard-row'}, h('label', {for: guardVisible ? 'transition-guard' : 'transition-guard-toggle'}, 'Guard'), guardControls));

    action = c.area('body', t.body, function(value) { context.edit(function() { SXML.setScript(model.doc, t.el, value); }); }, 2);
    action.setAttribute('aria-label', 'Transition actions');
    action.placeholder = 'Prolog goals';
    if (n.kind !== 'history' && n.transitions.length) {
      priority = h('section', {class: 'transition-section transition-priorities', 'aria-label': 'Transition priorities'},
        h('h3', {class: 'transition-priority-title'}, 'Priorities · ' + (t.index + 1) + ' of ' + n.transitions.length));
      n.transitions.forEach(function(x, i) {
        priority.append(h('div', {class: 'trow'},
          h('button', {type: 'button', class: 'tsum', 'aria-current': x === t ? 'true' : null, onclick: function() { context.select(x.key, {reveal: false}); }},
            (i + 1) + '. ', summary(x)),
          c.priorityButtons(n.transitions, i, x.el)));
      });
      box.append(priority);
    }
    box.append(h('details', {class: 'transition-section', open: ui.actions, ontoggle: function(ev) { ui.actions = ev.target.open; }},
      h('summary', {}, 'Actions'), action));
    box.append(h('div', {class: 'transition-footer'},
      h('span', {title: 'Earlier matching handlers in a state have priority; child handlers precede ancestor handlers.'},
        n.transitions.length > 1 && n.kind !== 'history' ? 'Transition' : 'Transition · Priority ' + (t.index + 1) + ' of ' + n.transitions.length),
      h('button', {type: 'button', class: 'transition-delete', 'aria-label': 'Delete transition', disabled: readOnly,
        onclick: function() { context.removeSelected(); }}, 'Delete')));
  }

  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.sxmlInspector = {render: render};
}(typeof window !== 'undefined' ? window : this));
