/* Web Prolog Studio diagram: SXML Studio's statechart diagram
   (sxml-diagram.js, laid out by ELK) for the SXML document, in the editor
   pane where the terminal is in Web Prolog mode. It parses the text it is
   given with SXML Studio's model (sxml-model.js) and reports the problems,
   each with the source line where one is known; on an XML error it keeps
   the last drawing, faded, as SXML Studio does. Its toolbar is SXML
   Studio's: Save diagram (SVG or PNG, from diagram-image.js), Direction,
   the spacing and advanced layout panels, and zoom; Undo and Redo are the
   editor's (in the source toolbar, as the diagram's pane is narrow here),
   and Ctrl or Command + Z in the diagram asks for them (undo, redo).

   It is edited as in SXML Studio: a click selects a state or transition and
   shows it in the Inspector (sxml-inspector.js, drawn into the side panel's
   Inspector tab); a double-click renames a state or edits a transition's
   trigger on the canvas, or adds a state; the selected state's toolbar adds
   a child, a transition to a new state, or a transition to a state chosen
   with the Transition tool (t), or deletes it (Delete). Every edit changes
   the model's document, which is written back to the source with SXML
   Studio's format-keeping serializer (edit, which the page gives the
   editor as one undoable change). The selection is marked in the source's
   gutter, and the cursor in the source selects. An inline chart opens as a
   document of its own in the editor (open-nested).

   It follows a running chart from the traces the page passes in (trace()):
   a chart whose first configuration names only this document's states is
   followed from then on, the latest one spawned winning. As in
   SXML Studio's runner, its active states and the transitions the last
   event fired are lit; fired transitions come from the browser runtime's
   transition_fired where it sends them, and are otherwise worked out from
   the event and the transition trace, as SXML Studio's firedTransition
   does. Its datamodel notes show the chart's facts from its latest
   datamodel_snapshot, the changed ones marked, as SXML Studio's do; the
   snapshot traced before the first configuration is kept until then. A click on a transition with an event sends that event to the
   followed chart (send-event, which the page types into the terminal),
   asking for a concrete event where the pattern has variables. A change to
   the chart's states or transitions in the source stops the following.
   Run and Stop sit at the end of the toolbar, as SXML Studio's: Run asks
   the page to spawn the chart in the terminal (run-chart), which the
   diagram then follows from its traces, and becomes Restart while a chart
   is followed (restart-chart); Stop halts the followed chart (halt-chart)
   and stops following it. */
(function(root) {
  'use strict';
  var CHART_CSS = '/vendor/studio/css/chart.css';
  // The theme variables a saved diagram carries, as SXML Studio's exportDiagram.
  var EXPORT_VARIABLES = ['--font-ui', '--font-mono', '--fg', '--muted', '--line', '--accent', '--accent-bg', '--blue',
    '--editor', '--raised', '--state', '--state-compound', '--stroke', '--edge', '--note', '--transition-width',
    '--state-border-width', '--transition-label-size', '--transition-label-opacity', '--edge-hit-width'];

  // The 1-based line of a character offset.
  function lineAt(text, offset) {
    return text.slice(0, offset).split('\n').length;
  }

  // The model's problems, with the line of the element each is about.
  function problemsWithLines(model, text, doc, located) {
    located = located || root.SXML.locate(text, doc);
    return model.problems.map(function(problem) {
      var entry = problem.key ? (model.byKey.get(problem.key) || model.items.get(problem.key)) : null;
      var range = entry && entry.el ? located.map.get(entry.el) : null;
      return {severity: problem.severity, message: problem.message, key: problem.key || null,
        line: range ? lineAt(text, range.start) : null, fatal: false};
    });
  }

  // Prolog term text, as SXML Studio's runner reads its traces (splitTop,
  // unquote, listOf and termOf in its js/app.js).
  function splitTop(s) {
    var out = [];
    var depth = 0;
    var start = 0;
    var quoted = false;
    var i;
    var c;
    for (i = 0; i < s.length; i++) {
      c = s[i];
      if (quoted) { if (c === '\\') i++; else if (c === "'") quoted = false; continue; }
      if (c === "'") quoted = true;
      else if ('([{'.indexOf(c) >= 0) depth++;
      else if (')]}'.indexOf(c) >= 0) depth--;
      else if (c === ',' && depth === 0) { out.push(s.slice(start, i)); start = i + 1; }
    }
    out.push(s.slice(start));
    return out.map(function(x) { return x.trim(); }).filter(function(x) { return x !== ''; });
  }
  function unquote(a) {
    if (!/^'[\s\S]*'$/.test(a)) return a;
    return a.slice(1, -1).replace(/''|\\(u[\da-fA-F]{4}|U[\da-fA-F]{8}|x[\da-fA-F]+\\|[0-7]{1,3}\\|[\s\S])/g, function(all, escaped) {
      if (all === "''") return "'";
      if (/^[uUx]/.test(escaped) && escaped.length > 1) return String.fromCodePoint(parseInt(escaped.slice(1).replace(/\\$/, ''), 16));
      if (/^[0-7]+\\$/.test(escaped)) return String.fromCodePoint(parseInt(escaped, 8));
      var named = ({n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', a: '\x07'})[escaped];
      return named === undefined ? escaped : named;
    });
  }
  function listOf(t) {
    return /^\[[\s\S]*\]$/.test(t) ? splitTop(t.slice(1, -1)).map(unquote) : [];
  }
  function termOf(text) {
    var m = /^([a-z]\w*)\(([\s\S]*)\)$/.exec(String(text).trim());
    return m ? {name: m[1], args: splitTop(m[2])} : {name: String(text).trim(), args: []};
  }

  // A datamodel_snapshot(StateIds, Data) trace as updates for the diagram's
  // datamodel notes, as SXML Studio reads it: null unless its states are
  // exactly the chart's, so a nested or another chart's snapshot is passed by.
  function datamodelUpdates(model, t) {
    var ids = listOf(t.args[0] || '[]');
    var states = model.nodes.filter(function(n) { return n.kind !== 'statechart' && n.kind !== 'history'; });
    var updates = [];
    if (states.length !== ids.length || !ids.every(function(id) { return model.byId.has(id); })) return null;
    listOf(t.args[1] || '[]').forEach(function(item) {
      var data = termOf(item);
      var owner = unquote(data.args[0] || '');
      var node = owner === '#root' ? model.root : model.byId.get(owner);
      if (data.name !== 'data' || !node) return;
      node.datamodels.forEach(function(dm) {
        updates.push({key: dm.key, facts: listOf(data.args[1] || '[]'), truncated: data.args[2] === 'true'});
      });
    });
    return updates.length ? updates : null;
  }

  // The transition taken from sourceId to targets, as SXML Studio's
  // firedTransition: where several match, the one whose event matches.
  function firedTransition(model, sourceId, targets, event) {
    var candidates = model.transitions.filter(function(t) {
      return t.source.id === sourceId && t.to.length === targets.length &&
        t.to.every(function(x, i) { return x === targets[i]; });
    });
    var same;
    var variables;
    if (candidates.length < 2) return candidates[0] || null;
    if (event && event.name === 'after' && event.args.length === 2) {
      return candidates.filter(function(t) { return t.after != null && +t.after === +event.args[1]; })[0] ||
        candidates.filter(function(t) { return t.after != null; })[0] || candidates[0];
    }
    if (event) {
      same = candidates.filter(function(t) {
        var pattern;
        if (t.on == null) return false;
        pattern = termOf(t.on.trim());
        return pattern.name === event.name && pattern.args.length === event.args.length;
      });
      if (same.length) return same[0];
      variables = candidates.filter(function(t) { return t.on != null && /^[A-Z_]/.test(t.on.trim()); });
      if (variables.length) return variables[0];
    }
    return candidates.filter(function(t) { return t.on == null && t.after == null; })[0] || candidates[0];
  }

  // Whether an event pattern has variables, outside quoted atoms.
  function hasVariables(pattern) {
    return /(^|[^\w])[A-Z_]\w*/.test(String(pattern).replace(/'(?:[^'\\]|\\.)*'/g, ''));
  }

  function baseName(name) {
    return String(name || 'diagram').replace(/\.[^.]+$/, '') || 'diagram';
  }

  function downloadBlob(name, blob) {
    var url = root.URL.createObjectURL(blob);
    var link = root.document.createElement('a');
    link.href = url;
    link.download = name;
    link.hidden = true;
    root.document.body.appendChild(link);
    link.click();
    link.remove();
    root.setTimeout(function() { root.URL.revokeObjectURL(url); }, 1000);
  }

  // The spawn elements of inline charts, in document order: a nested
  // chart's place in its parent, as SXML Studio's chartSpawns.
  function chartSpawns(doc) {
    return Array.prototype.slice.call(doc.querySelectorAll('spawn')).filter(function(e) { return e.getAttribute('type') === 'statechart'; });
  }

  var LAYOUT_SELECTS = [
    {key: 'compaction', label: 'Post-compaction', options: [['NONE', 'Off'], ['EDGE_LENGTH', 'Shorten edges']]},
    {key: 'labels', label: 'Transition labels', options: [['MEDIAN_LAYER', 'Middle layer'], ['SPACE_EFFICIENT_LAYER', 'Space-efficient layer']]},
    {key: 'order', label: 'State and transition order', options: [['NONE', 'Automatic'], ['NODES_AND_EDGES', 'Prefer SXML order']]},
    {key: 'loops', label: 'Self-loop clearance', options: [['0', '0 px'], ['5', '5 px'], ['10', '10 px'], ['20', '20 px'], ['40', '40 px']]},
    {key: 'alignment', label: 'State placement', options: [['straight', 'Favor straight arrows'], ['balanced', 'Favor balanced placement']]},
    {key: 'effort', label: 'Layout effort', options: [['1', 'Fast (1)'], ['7', 'Normal (7)'], ['20', 'Thorough (20)']]},
    {key: 'padding', label: 'Nested-state padding', options: [['50', 'Compact (50%)'], ['100', 'Normal (100%)'], ['150', 'Roomy (150%)']]},
    {key: 'sides', label: 'Transition label side', options: [['SMART_DOWN', 'Automatic'], ['SMART_UP', 'Automatic, opposite side'],
      ['ALWAYS_UP', 'Above / right'], ['ALWAYS_DOWN', 'Below / left']]}
  ];

  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.diagramProblems = problemsWithLines;
  root.WPStudio.diagramTraces = {termOf: termOf, listOf: listOf, firedTransition: firedTransition, hasVariables: hasVariables};
  root.WPStudio.components.WpDiagram = {
    name: 'WpDiagram',
    props: {
      // The SXML document's text and name.
      text: {type: String, default: ''},
      name: {type: String, default: ''},
      visible: {type: Boolean, default: true},
      dark: {type: Boolean, default: false},
      // The SXML document's text as the editor has it now, which can be
      // ahead of `text`: read before an edit, so that none is lost.
      sourceText: {type: Function, default: null},
      // Spacing and advanced layout: {horizontalSpacing, verticalSpacing, layout}.
      layoutPrefs: {type: Object, default: function() { return {horizontalSpacing: 50, verticalSpacing: 50, layout: {}}; }},
      // Why Run cannot spawn the chart here ('' when it can): the node's profile, say.
      runBlocked: {type: String, default: ''}
    },
    // problems: [{severity, message, line, key, fatal}]; message: for the
    // editor's foot; send-event: {pid, event} for the followed chart;
    // edit: {text, origin}, the source after an edit in the diagram or the
    // Inspector (origin groups undo, as CodeMirror's); undo and redo;
    // show-inspector; source-range: {start, end, scroll} of the selection,
    // or null; open-nested: {text, title, index} of an inline chart;
    // update-layout-prefs: as layoutPrefs.
    emits: ['problems', 'message', 'send-event', 'edit', 'undo', 'redo', 'show-inspector', 'source-range', 'open-nested',
      'update-layout-prefs', 'stats', 'run-chart', 'halt-chart', 'restart-chart'],
    data: function() {
      // run: the followed chart's pid, active states, and whether it has
      // reached a final state; null when no chart is followed. menu: the
      // open toolbar panel. region: the selected parallel state's region
      // arrangement, for the layout panel.
      return {zoom: 100, stale: false, exportOpen: false, transparent: false, run: null, direction: 'RIGHT',
        menu: null, connecting: false, layoutStatus: '', region: null, layoutSelects: LAYOUT_SELECTS,
        layoutValues: root.SXMLDiagram.normalizeExperiments(this.layoutPrefs.layout)};
    },
    computed: {
      // Run, or Restart while a chart is followed, as SXML Studio's.
      runDisabled: function() { return !!this.runBlocked || this.stale; },
      startLabel: function() { return this.run ? 'Restart chart' : 'Run chart'; },
      startTitle: function() {
        if (this.runBlocked) return this.runBlocked;
        if (this.stale) return 'Fix the chart\'s problems to run it';
        return this.run ? 'Restart chart: halt it and spawn it again · click a transition to send its event' : 'Run chart: spawn it in the terminal and follow it here';
      },
      // Stop: halt the followed chart (halt-chart), unless it has finished, and stop following it.
      stopTitle: function() {
        if (!this.run) return 'Stop chart';
        return this.run.done ? 'Stop chart: it has finished · stop following it' : 'Stop chart: halt it and stop following it';
      },
      directionTitle: function() {
        return this.direction === 'RIGHT' ? 'Arrange the diagram vertically' : 'Arrange the diagram horizontally';
      },
      layoutLocked: function() { return !!this.run || this.stale; }
    },
    watch: {
      text: function() { this.render(); },
      dark: function() { this.applyTheme(); },
      visible: function(visible) {
        var self = this;
        if (visible) this.$nextTick(function() { self.refresh(); });
      },
      layoutPrefs: function(prefs) {
        this.diagram.horizontalSpacing = prefs.horizontalSpacing;
        this.diagram.verticalSpacing = prefs.verticalSpacing;
        this.diagram.layoutExperiments = root.SXMLDiagram.normalizeExperiments(prefs.layout);
        this.layoutValues = this.diagram.layoutExperiments;
        this.relayout();
      }
    },
    mounted: function() {
      var self = this;
      // The charts whose first configuration has been traced, and the followed one's fired transitions.
      this.seen = new Set();
      this.fired = new Set();
      // A datamodel snapshot traced before its chart's first configuration: {pid, updates}.
      this.earlyFacts = null;
      // The selection, by element (it survives an edit) and by key.
      this.selEl = null;
      this.selKey = '#root';
      this.focusItem = null;
      this.edits = 0;
      this.diagram = root.Vue.markRaw(new root.SXMLDiagram.Diagram(this.$refs.host, {
        onSelect: function(key) { self.clicked(key); },
        onOpen: function(key) { self.openInInspector(key); },
        onDouble: function(key, info) { self.doubleClicked(key, info); },
        stateActions: function(key) { return self.stateActions(key); },
        onStateAction: function(key, action) { self.stateAction(key, action); },
        onConnect: function(source, target, opts) { self.connect(source, target, opts); },
        onZoom: function(k) { self.zoom = Math.round(k * 100); },
        onKey: function(event) { self.key(event); }
      }));
      this.diagram.horizontalSpacing = this.layoutPrefs.horizontalSpacing;
      this.diagram.verticalSpacing = this.layoutPrefs.verticalSpacing;
      this.diagram.layoutExperiments = this.layoutValues;
      this.applyTheme();
      this.render();
      if (root.ResizeObserver) {
        this.resizeObserver = new root.ResizeObserver(function() { self.refresh(); });
        this.resizeObserver.observe(this.$refs.host);
      }
      this.onDocumentPointer = function(event) {
        if (self.exportOpen && !self.$refs.exportGroup.contains(event.target)) self.exportOpen = false;
        if (self.menu && !self.$refs.layoutGroup.contains(event.target)) self.menu = null;
      };
      root.document.addEventListener('pointerdown', this.onDocumentPointer);
    },
    beforeUnmount: function() {
      if (this.resizeObserver) this.resizeObserver.disconnect();
      root.document.removeEventListener('pointerdown', this.onDocumentPointer);
      root.clearTimeout(this.layoutTimer);
    },
    methods: {
      // The text given, or the editor's newer one: parsed and drawn, unless
      // it is what an edit here has just written.
      render: function(text) {
        var parsed;
        text = text === undefined ? this.text : text;
        if (text === this.adoptedText && !this.stale) return;
        parsed = root.SXML.parse(text);
        if (parsed.error) {
          this.stale = true;
          this.adoptedText = null;
          this.$emit('problems', [{severity: 'error', message: 'Not well-formed XML: ' + parsed.error.message,
            line: parsed.error.line, key: null, fatal: true}]);
          this.$emit('stats', null);
          return;
        }
        this.adopt(parsed.doc, text);
      },
      // As SXML Studio's adopt: a document becomes the model, keeping the
      // selection, the problems and the Inspector up to date.
      adopt: function(doc, text, opts) {
        var self = this;
        var model;
        var entry;
        try {
          model = root.SXML.build(doc);
        } catch (error) {
          this.stale = true;
          this.adoptedText = null;
          this.$emit('problems', [{severity: 'error', message: 'Could not read the statechart: ' + error.message,
            line: null, key: null, fatal: false}]);
          this.$emit('stats', null);
          return;
        }
        // For the status line, as SXML Studio's: its states and transitions.
        this.$emit('stats', {states: model.nodes.filter(function(n) { return n.kind !== 'statechart'; }).length,
          transitions: model.transitions.length});
        this.stale = false;
        this.adoptedText = text;
        this.snap = root.SXML.snapshot(text, doc);
        this.located = root.SXML.locate(text, doc);
        if (this.run && root.SXML.machineSource(text) !== this.run.source) {
          this.unfollow();
          this.$emit('message', 'The chart\'s source changed · spawn it again to follow it');
        }
        this.model = root.Vue.markRaw(model);
        entry = this.entryFor(this.selEl) || this.entryByKey(this.selKey) || model.root;
        this.selEl = entry.el;
        this.selKey = entry.key;
        this.focusItem = entry.owner && entry.kind !== 'go' ? entry.key : null;
        this.diagram.direction = model.layout && model.layout['@direction'] === 'DOWN' ? 'DOWN' : 'RIGHT';
        this.direction = this.diagram.direction;
        this.diagram.readOnly = !!this.run;
        this.$emit('problems', problemsWithLines(model, text, doc, this.located));
        this.diagram.setModel(model, opts).then(function() {
          self.diagram.select(self.selKey);
          self.layoutStatus = (self.diagram.geo && self.diagram.geo.fallbackNotes || []).join(' ');
        }).catch(function(error) {
          self.$emit('message', 'Could not lay out the diagram: ' + (error && error.message || error));
        });
        this.renderInspector();
        this.markSelection(false);
        this.syncRegion();
      },
      // The diagram's model, written back to the source as SXML Studio's
      // commit does, keeping the source's formatting where it can.
      commit: function(origin) {
        var current = this.adoptedText || '';
        var text;
        root.SXML.discardManualPositions(this.model.doc);
        text = root.SXML.serialize(this.model.doc, {snapshot: this.snap,
          spaceSlash: (current.match(/" \/>/g) || []).length > (current.match(/"\/>/g) || []).length});
        this.adopt(this.model.doc, text);
        this.$emit('edit', {text: text, origin: origin || null});
      },
      // Whether the diagram can be edited now. The editor's text, which can
      // be newer than the diagram's (as just after Undo), is drawn first; an
      // edit that holds elements of the older drawing checks them after this
      // (stillLive).
      guard: function() {
        var text = this.sourceText ? this.sourceText() : this.text;
        if (this.run) { this.$emit('message', 'Stop the chart to edit it'); return false; }
        if (text !== null && text !== undefined && text !== this.adoptedText) this.render(text);
        if (!this.model || this.stale) { this.$emit('message', 'Fix the XML error in the source first'); return false; }
        return true;
      },
      stillLive: function(el) {
        if (this.live(el)) return true;
        this.$emit('message', 'The source changed · try again');
        this.renderInspector();
        return false;
      },
      entryFor: function(el) {
        var model = this.model;
        var found = null;
        if (!model || !el) return null;
        model.nodes.some(function(n) { if (n.el === el) { found = n; return true; } return false; });
        if (!found) model.items.forEach(function(it) { if (!found && it.el === el) found = it; });
        return found;
      },
      entryByKey: function(key) {
        return this.model ? (this.model.byKey.get(key) || this.model.items.get(key) || null) : null;
      },
      ownerNode: function(entry) { return entry && entry.owner ? entry.owner : entry; },
      // After the pane changes size: fit again unless the visitor has zoomed or moved.
      refresh: function() {
        if (this.diagram && !this.diagram.userMoved) this.diagram.fit();
      },
      applyTheme: function() {
        this.diagram.appearanceTheme = this.dark ? 'dark' : 'light';
        this.diagram.applyAppearance(this.diagram.appearance);
      },
      zoomIn: function() { this.diagram.zoomBy(1.2); },
      zoomOut: function() { this.diagram.zoomBy(1 / 1.2); },
      fit: function() { this.diagram.fit(); },
      // SXML Studio's diagram keys.
      key: function(event) {
        var mod = event.ctrlKey || event.metaKey;
        var letter = event.key.toLowerCase();
        if ((event.key === 'Delete' || event.key === 'Backspace') && !mod) { event.preventDefault(); this.removeSelected(); }
        else if (event.key === 'Escape') { this.setTool(null); this.select('#root'); }
        else if (mod && letter === 'z') { event.preventDefault(); this.$emit(event.shiftKey ? 'redo' : 'undo'); }
        else if (mod && letter === 'y') { event.preventDefault(); this.$emit('redo'); }
        else if (mod || event.altKey) return;
        else if (event.key === 't') this.setTool(this.diagram.tool === 'connect' ? null : 'connect');
        else if (event.key === '0') this.fit();
        else if (event.key === '+' || event.key === '=') this.zoomIn();
        else if (event.key === '-') this.zoomOut();
      },
      // The selection: in the diagram, in the Inspector and in the source.
      select: function(key, opts) {
        var entry = this.entryByKey(key) || (this.model && this.model.root);
        if (!entry) return;
        this.selEl = entry.el;
        this.selKey = entry.key;
        this.focusItem = entry.owner && entry.kind !== 'go' ? entry.key : null;
        this.diagram.select(this.selKey);
        this.expandAncestors(entry);
        if (opts && opts.reveal) this.diagram.reveal(this.ownerNode(entry).key);
        this.renderInspector();
        this.markSelection(!opts || opts.scroll !== false);
        this.syncRegion();
      },
      // A collapsed state is opened to show what is selected inside it.
      expandAncestors: function(entry) {
        var self = this;
        var changed = false;
        var n;
        for (n = this.ownerNode(entry) && this.ownerNode(entry).parent; n; n = n.parent) {
          if (this.diagram.collapsed.delete(n.key)) changed = true;
        }
        if (changed) {
          this.diagram.setModel(this.model, {preserveViewport: true}).then(function() { self.diagram.reveal(self.ownerNode(entry).key); });
        }
      },
      markSelection: function(scroll) {
        var range = this.located && this.selEl && this.model && this.selEl !== this.model.doc.documentElement
          ? this.located.map.get(this.selEl) : null;
        this.$emit('source-range', range ? {start: range.start, end: range.end, scroll: !!scroll} : null);
      },
      // The cursor in the source selects the element around it, as in SXML Studio.
      cursorAt: function(offset) {
        var located = this.located;
        var best = -1;
        var el;
        var entry = null;
        if (!located || !located.ranges || (this.sourceText && this.sourceText() !== this.adoptedText)) return;
        located.ranges.forEach(function(r, i) { if (r.start <= offset && offset <= r.end) best = i; });
        if (best < 0) return;
        for (el = located.els[best]; el && el.nodeType === 1 && !(entry = this.entryFor(el)); el = el.parentNode) { /* up to an entry */ }
        if (!entry || entry.key === this.selKey) return;
        this.selEl = entry.el;
        this.selKey = entry.key;
        this.focusItem = entry.owner && entry.kind !== 'go' ? entry.key : null;
        this.diagram.select(this.selKey);
        this.expandAncestors(entry);
        this.diagram.reveal(this.ownerNode(entry).key);
        this.renderInspector();
        this.markSelection(false);
        this.syncRegion();
      },
      // A click: completes a connection, sends a followed chart's event,
      // or selects and shows the Inspector.
      clicked: function(key) {
        var source;
        var target;
        var entry = this.entryByKey(key);
        var event;
        var self = this;
        if (this.diagram.tool === 'connect' && this.diagram.connectSource) {
          source = this.diagram.connectSource;
          target = this.model && this.model.byKey.get(key);
          if (!target || ['state', 'parallel', 'final', 'history'].indexOf(target.kind) < 0) {
            this.$emit('message', 'Choose a target state · Escape cancels');
            return;
          }
          this.setTool(null);
          this.connect(source, key, {inPlace: true});
          return;
        }
        if (this.run && !this.run.done && entry && entry.kind === 'go' && entry.on != null) {
          event = String(entry.on).trim();
          if (hasVariables(event)) {
            event = root.prompt('Enter a concrete event for this transition:', event);
            if (!event || !event.trim()) return;
          }
          this.$emit('send-event', {pid: this.run.pid, event: event.trim()});
          return;
        }
        if (entry && entry.kind === 'datamodel') {
          this.select(this.model.root.key, {reveal: false});
          this.$emit('show-inspector');
          this.$nextTick(function() {
            var section = self.$refs.inspector.querySelector('[data-section="datamodel"]');
            if (section) { section.open = true; section.scrollIntoView({block: 'nearest'}); }
          });
          return;
        }
        this.select(key, {reveal: false});
        if (!this.run) this.$emit('show-inspector');
      },
      openInInspector: function(key) {
        var self = this;
        if (this.model && this.model.nested.has(key)) { this.openNested(key); return; }
        this.select(key, {reveal: false});
        this.$emit('show-inspector');
        this.$nextTick(function() {
          var field = self.$refs.inspector.querySelector('.card.focus textarea, .card.focus input, input[data-f="id"], input[data-f="on"]');
          if (field && !field.disabled) field.focus();
        });
      },
      // A double-click, as in SXML Studio: rename a state from its name,
      // edit a transition's trigger and guard from its label, or add a state
      // to empty canvas or a compound body.
      doubleClicked: function(key, info) {
        var model = this.model;
        var entry;
        var intent;
        if (!model) return;
        if (model.nested.has(key)) { this.openNested(key); return; }
        if (this.run) { if (key !== '#root') this.openInInspector(key); return; }
        entry = this.entryByKey(key) || model.root;
        if (entry === model.root) { this.quickAdd(model.root); return; }
        if (entry.kind === 'go') {
          if (entry.source.kind === 'history') this.openInInspector(key);
          else this.editTransitionInPlace(entry, info.anchor);
          return;
        }
        if (!model.byKey.has(key)) { this.openInInspector(key); return; }
        intent = root.SXMLDiagram.doubleClickIntent(entry, this.diagram.geo && this.diagram.geo.boxes.get(key), info.point, info.onName,
          this.diagram.collapsed.has(key));
        if (intent === 'rename') this.renameInPlace(entry);
        else if (intent === 'add') this.quickAdd(entry);
        else this.openInInspector(key);
      },
      // Whether an element is still in the model, for an in-place edit.
      live: function(el) { return !!(this.model && el && this.model.doc.documentElement.contains(el)); },
      renameInPlace: function(n, origin) {
        var self = this;
        var nameEl;
        if (!this.guard()) return;
        this.select(n.key, {reveal: false});
        nameEl = this.diagram.nodeEls.get(n.key) && this.diagram.nodeEls.get(n.key).querySelector('.name');
        this.diagram.editInPlace(n.kind === 'final' && nameEl ? nameEl : this.diagram.boxRect(n.key, true), n.id || '', {
          label: 'State id', placeholder: 'state id', widthScale: 0.5,
          onCommit: function(value) {
            var v = value.trim();
            if (!v || v === n.id || !self.live(n.el)) return;
            if (/\s/.test(v)) { self.$emit('message', 'A state id cannot contain spaces'); return; }
            if (self.model.doc.querySelector('[id="' + root.CSS.escape(v) + '"]')) { self.$emit('message', 'Another element already has the id “' + v + '”'); return; }
            if (!self.guard() || !self.stillLive(n.el)) return;
            root.SXML.renameState(self.model.doc, n.el, v);
            self.selEl = n.el;
            self.commit(origin);
            self.$emit('message', 'Renamed ' + n.id + ' → ' + v + ' · references updated');
          }
        });
      },
      editTransitionInPlace: function(t, anchor, origin) {
        var self = this;
        var label;
        if (!this.guard()) return;
        this.select(t.key, {reveal: false});
        label = (this.diagram.edgeEls.get(t.key) || []).filter(function(g) { return g.classList.contains('tlabel'); })[0];
        this.diagram.editInPlace(label || (anchor && anchor.getBoundingClientRect ? anchor : this.diagram.boxRect(t.source.key, true)),
          root.SXMLDiagram.editableTrigger(t), {
            label: 'Transition trigger and guard', placeholder: 'event [guard]', minWidth: 110,
            onCommit: function(value) {
              var next = root.SXMLDiagram.parseTrigger(value);
              var el = t.el;
              var same = function(a, b) { return (a == null ? '' : String(a).replace(/\s+/g, ' ').trim()) === (b == null ? '' : b); };
              if (!self.live(el)) return;
              if (same(t.on, next.on) && same(t.after, next.after) && same(t.cond, next.cond)) return;
              if (!self.guard() || !self.stillLive(el)) return;
              if (!same(t.on, next.on)) root.SXML.setAttr(el, 'on', next.on);
              if (!same(t.after, next.after)) root.SXML.setAttr(el, 'after', next.after);
              if (!same(t.cond, next.cond)) root.SXML.setAttr(el, 'if', next.cond);
              self.selEl = el;
              self.commit(origin);
              self.$emit('message', 'Transition updated · the action is edited in the Inspector');
            }
          });
      },
      // The selected state's floating toolbar.
      stateActions: function(key) {
        var n = this.model && this.model.byKey.get(key);
        var list = [];
        if (!n || n.kind === 'statechart' || this.run) return [];
        if (n.kind === 'state' || n.kind === 'parallel') {
          list.push({id: 'child', icon: 'plus', label: 'Add a child state'});
          list.push({id: 'transition', icon: 'transition', label: 'New transition to a new state'});
          list.push({id: 'connect', icon: 'connect', label: 'Connect to existing state',
            pressed: this.diagram.tool === 'connect' && this.diagram.connectSource === key});
        }
        list.push({id: 'delete', icon: 'trash', label: 'Delete ' + n.kind});
        return list;
      },
      stateAction: function(key, action) {
        var n = this.model.byKey.get(key);
        if (!n) return;
        if (action === 'child') this.quickAdd(n);
        else if (action === 'transition') this.extendFrom(key);
        else if (action === 'connect') {
          if (!this.guard()) return;
          this.setTool('connect', key);
          this.diagram.svg.focus({preventScroll: true});
        } else if (action === 'delete') { this.select(key, {reveal: false}); this.removeSelected(); }
      },
      uniqueEvent: function() {
        var used = new Set(Array.prototype.map.call(this.model.doc.getElementsByTagName('go'), function(g) { return g.getAttribute('on'); }));
        var i = 0;
        while (used.has('e' + i)) i++;
        return 'e' + i;
      },
      // A new sibling state and a transition to it, its event named on the canvas.
      extendFrom: function(key) {
        var self = this;
        var s;
        var el;
        var id;
        var go;
        var origin;
        if (!this.guard()) return null;
        s = this.model.byKey.get(key);
        if (!s || s.kind === 'final' || s.kind === 'history' || !s.parent) return null;
        if (s.parent.kind === 'parallel') {
          this.$emit('message', 'Each child of a parallel state is a region · add the new state inside a region instead');
          return null;
        }
        el = root.SXML.addState(this.model.doc, s.parent.el, 'state');
        id = el.getAttribute('id');
        go = root.SXML.addTransition(this.model.doc, s.el, id);
        go.setAttribute('on', this.uniqueEvent());
        origin = '*new-state-transition-' + (++this.edits);
        this.selEl = go;
        this.commit(origin);
        this.$emit('message', 'New state ' + id + ' added · name the event, then double-click ' + id + ' to rename it');
        return this.diagram.pending.then(function() {
          var t = self.entryFor(go);
          if (t) self.editTransitionInPlace(t, null, origin);
        });
      },
      // A state inside `parent`, named on the canvas at once.
      quickAdd: function(parent) {
        var self = this;
        var el;
        var origin;
        if (!this.guard() || !this.stillLive(parent.el)) return null;
        el = root.SXML.addState(this.model.doc, parent.el, 'state');
        origin = '*child-state-' + (++this.edits);
        this.selEl = el;
        this.commit(origin);
        return this.diagram.pending.then(function() {
          var n = self.entryFor(el);
          if (n && self.diagram.nodeEls.get(n.key)) { self.diagram.reveal(n.key); self.renameInPlace(n, origin); }
        });
      },
      connect: function(sourceKey, targetKey, opts) {
        var self = this;
        var s;
        var t;
        var go;
        var origin;
        if (!this.guard()) return null;
        s = this.model.byKey.get(sourceKey);
        t = this.model.byKey.get(targetKey);
        if (!s || !t || !t.id) return null;
        if (s.kind === 'final') { this.$emit('message', 'A final state cannot have transitions'); return null; }
        if (s.kind === 'history' && s.transitions.length) {
          s.transitions[0].el.setAttribute('to', t.id);
          this.selEl = s.transitions[0].el;
          this.commit();
          return null;
        }
        go = root.SXML.addTransition(this.model.doc, s.el, t.id);
        this.selEl = go;
        if (opts && opts.inPlace) {
          // Each connection has its own undo group, with the naming of its event.
          origin = '*connect-' + (++this.edits);
          go.setAttribute('on', this.uniqueEvent());
          this.commit(origin);
          this.$emit('message', 'Transition ' + s.id + ' → ' + t.id + ' added · name its event');
          return this.diagram.pending.then(function() {
            var entry = self.entryFor(go);
            if (entry) self.editTransitionInPlace(entry, null, origin);
          });
        }
        this.commit();
        this.$emit('show-inspector');
        this.$nextTick(function() {
          var field = self.$refs.inspector.querySelector('input[data-f="on"]');
          if (field) field.focus();
        });
        this.$emit('message', 'Transition ' + s.id + ' → ' + t.id + ' added · give it an event, guard or delay');
        return null;
      },
      removeSelected: function() {
        var entry;
        var parent;
        if (!this.guard()) return;
        entry = this.entryFor(this.selEl);
        if (!entry || entry === this.model.root) return;
        parent = this.ownerNode(entry) === entry ? entry.parent : entry.owner;
        root.SXML.removeElement(this.model.doc, entry.el);
        this.selEl = parent ? parent.el : this.model.doc.documentElement;
        this.commit();
      },
      setTool: function(tool, sourceKey) {
        this.diagram.tool = tool;
        this.diagram.connectSource = tool === 'connect' ? sourceKey || null : null;
        this.connecting = tool === 'connect';
        this.diagram._renderStateBar();
        if (tool === 'connect') {
          this.$emit('message', sourceKey ? 'Click the target state · Escape cancels' : 'Transition tool · drag from the source state to the target state');
        }
      },
      // An inline chart opened as a document of its own, in the editor.
      openNested: function(spawnKey) {
        var s = this.model && this.model.items.get(spawnKey);
        var nested;
        if (!s || s.kind !== 'spawn') return;
        if (this.run) { this.$emit('message', 'Stop the chart to open the nested one'); return; }
        nested = this.model.nested.get(spawnKey);
        this.$emit('open-nested', {text: s.body + '\n', title: nested ? nested.title : 'nested chart', index: chartSpawns(this.model.doc).indexOf(s.el)});
      },
      toggleCollapsed: function(n) {
        if (n.kind === 'statechart') return;
        if (!this.diagram.collapsed.delete(n.key)) this.diagram.collapsed.add(n.key);
        this.diagram.setModel(this.model, {preserveViewport: true});
        this.renderInspector();
      },
      renderInspector: function() {
        var self = this;
        var box = this.$refs.inspector;
        if (!box) return;
        root.WPStudio.sxmlInspector.render(box, {
          model: this.model, entry: this.entryFor(this.selEl), focusItem: this.focusItem, readOnly: !!this.run,
          collapsed: this.diagram.collapsed,
          edit: function(fn) { self.inspectorEdit(fn); },
          select: function(key, opts) { self.select(key, opts); },
          quickAdd: function(n) { self.quickAdd(n); },
          removeSelected: function() { self.removeSelected(); },
          openNested: function(key) { self.openNested(key); },
          toggleCollapsed: function(n) { self.toggleCollapsed(n); },
          setSelected: function(el) { self.selEl = el; },
          uniqueEvent: function() { return self.uniqueEvent(); },
          rerender: function() { self.renderInspector(); }
        });
      },
      // An Inspector edit, as SXML Studio's edit: after the field's change
      // event, then written back; the same field keeps the keyboard focus.
      inspectorEdit: function(fn) {
        var self = this;
        var model = this.model;
        if (!this.guard()) { this.renderInspector(); return; }
        if (this.model !== model) { this.$emit('message', 'The source changed · try again'); this.renderInspector(); return; }
        root.setTimeout(function() {
          var active = root.document.activeElement;
          var f = active && active.dataset ? active.dataset.f : null;
          var again;
          if (self.model !== model) { self.renderInspector(); return; }
          fn();
          self.commit();
          if (f) {
            again = self.$refs.inspector.querySelector('[data-f="' + root.CSS.escape(f) + '"]');
            if (again) again.focus();
          }
        }, 0);
      },
      // Direction, as SXML Studio's: kept in the document, with each
      // parallel state's region arrangement.
      toggleDirection: function() {
        var next;
        var layout;
        if (!this.guard()) return;
        next = this.direction === 'RIGHT' ? 'DOWN' : 'RIGHT';
        layout = root.SXML.automaticLayout(this.model.layout);
        if (next === 'DOWN') layout['@direction'] = 'DOWN';
        else delete layout['@direction'];
        root.SXML.setLayout(this.model.doc, layout);
        this.diagram.userMoved = false;
        this.commit();
        this.$emit('message', next === 'DOWN' ? 'Top-down layout' : 'Left-to-right layout');
      },
      toggleMenu: function(name) { this.menu = this.menu === name ? null : name; },
      // For the tour: a toolbar panel open (or none), and the first state of
      // a kind selected ('state': one without children; 'parallel').
      showMenu: function(name) { this.menu = name || null; },
      selectFirst: function(kind) {
        var node = this.model && this.model.nodes.filter(function(n) {
          return n.kind === kind && (kind !== 'state' || !n.children.length);
        })[0];
        if (node) this.select(node.key, {reveal: true, scroll: false});
      },
      menuKey: function(event) {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        this.menu = null;
      },
      // Spacing and the advanced layout settings are the visitor's, kept
      // between visits; the page stores them.
      setSpacing: function(axis, value) {
        var prefs = {horizontalSpacing: this.diagram.horizontalSpacing, verticalSpacing: this.diagram.verticalSpacing, layout: this.diagram.layoutExperiments};
        prefs[axis + 'Spacing'] = Number(value);
        this.$emit('update-layout-prefs', prefs);
      },
      setLayout: function(key, value) {
        var layout = Object.assign({}, this.diagram.layoutExperiments);
        if (key) layout[key] = value;
        this.$emit('update-layout-prefs', {horizontalSpacing: this.diagram.horizontalSpacing, verticalSpacing: this.diagram.verticalSpacing,
          layout: key ? layout : {}});
      },
      relayout: function() {
        var self = this;
        root.clearTimeout(this.layoutTimer);
        this.layoutTimer = root.setTimeout(function() {
          if (!self.model || self.stale) return;
          self.layoutStatus = 'Laying out…';
          self.diagram.setModel(self.model, {preserveViewport: true}).then(function() {
            self.layoutStatus = (self.diagram.geo && self.diagram.geo.fallbackNotes || []).join(' ');
            if (self.run) self.paint();
          }).catch(function() {
            self.layoutStatus = 'Could not apply layout. Try resetting the layout or spacing.';
          });
        }, 120);
      },
      // The selected parallel state's regions, side by side or stacked; kept in the document.
      syncRegion: function() {
        var entry = this.entryFor(this.selEl);
        var saved;
        var safe;
        if (!entry || entry.kind !== 'parallel') { this.region = null; return; }
        safe = root.SXMLDiagram.canArrangeRegions(this.model, entry);
        saved = this.model.layout && this.model.layout[entry.key] && this.model.layout[entry.key]['@regions'];
        this.region = {id: entry.id, safe: safe, value: saved || (safe ? 'DOWN' : 'AUTO')};
      },
      setRegion: function(value) {
        var node = this.entryFor(this.selEl);
        var layout;
        var hints;
        if (!this.guard() || !node || node.kind !== 'parallel' || ['DOWN', 'RIGHT', 'AUTO'].indexOf(value) < 0) return;
        if (value !== 'AUTO' && !root.SXMLDiagram.canArrangeRegions(this.model, node)) return;
        layout = Object.assign({}, this.model.layout || {});
        hints = Object.assign({}, layout[node.key] || {});
        if (value !== 'DOWN') hints['@regions'] = value;
        else delete hints['@regions'];
        if (Object.keys(hints).length) layout[node.key] = hints;
        else delete layout[node.key];
        root.SXML.setLayout(this.model.doc, layout);
        this.diagram.userMoved = false;
        this.commit();
      },
      // A trace from the terminal: {text, pid}.
      trace: function(trace) {
        var t = termOf(trace.text);
        var pid = trace.pid === null || trace.pid === undefined ? '' : String(trace.pid);
        var model = this.model;
        var ids;
        var state;
        var transition;
        var only;
        var isNew;
        if (!model) return;
        if (t.name === 'datamodel_snapshot') {
          var updates = datamodelUpdates(model, t);
          if (!updates) return;
          if (this.run && this.run.pid === pid) this.showFacts(updates);
          else if (!this.seen.has(pid)) this.earlyFacts = {pid: pid, updates: updates};
          return;
        }
        if (t.name === 'configuration') {
          // A chart is judged by its first configuration: the traces of its
          // datamodel and its initial onentry content come before it.
          isNew = !this.seen.has(pid);
          this.seen.add(pid);
          ids = listOf(t.args[0] || '[]');
          if (!this.run || this.run.pid !== pid) {
            if (!isNew || !ids.length || !ids.every(function(id) { return model.byId.has(id); })) return;
            this.follow(pid);
          }
          only = ids.length === 1 ? model.byId.get(ids[0]) : null;
          this.run.active = ids;
          this.run.done = !!(only && only.kind === 'final' && only.parent === model.root);
          this.paint();
          if (this.earlyFacts && this.earlyFacts.pid === pid) this.showFacts(this.earlyFacts.updates);
          this.earlyFacts = null;
          return;
        }
        if (!this.run || this.run.pid !== pid) return;
        if (t.name === 'external_event' || t.name === 'internal_event') {
          this.run.event = termOf(trace.text.slice(t.name.length + 1, -1));
          this.fired = new Set();
        } else if (t.name === 'transition_fired') {
          this.run.inspected = true;
          state = model.byId.get(unquote(t.args[0] || ''));
          transition = state && state.transitions[Number(t.args[1])];
          if (transition) { this.fired.add(transition.key); this.paint(); }
        } else if (t.name === 'transition' && !this.run.inspected) {
          transition = firedTransition(model, unquote(t.args[0] || ''), listOf(t.args[1] || '[]'), this.run.event);
          if (transition) this.fired.add(transition.key);
        } else if (t.name === 'unmatched') {
          this.$emit('message', 'Unmatched event: ' + trace.text.slice(10, -1));
        }
      },
      // While a chart is followed, clicks send events: the diagram and the
      // Inspector are read-only until Stop, as SXML Studio's are while a
      // chart runs. Its states show in the diagram, and its trace in the Logger.
      follow: function(pid) {
        this.run = {pid: pid, active: [], done: false, event: null, inspected: false,
          source: root.SXML.machineSource(this.adoptedText || this.text)};
        this.fired = new Set();
        this.menu = null;
        this.setTool(null);
        this.diagram.closeEditor();
        this.diagram.readOnly = true;
        this.diagram._renderStateBar();
        this.renderInspector();
      },
      start: function() {
        var run = this.run;
        if (this.runDisabled) return;
        if (!run) { this.$emit('run-chart'); return; }
        this.unfollow();
        this.$emit('restart-chart', {pid: run.pid, done: run.done});
      },
      stop: function() {
        var run = this.run;
        if (!run) return;
        this.unfollow();
        this.$emit('halt-chart', {pid: run.pid, done: run.done});
      },
      // The followed chart's facts, in its datamodel notes.
      showFacts: function(updates) {
        this.diagram.setDatamodelFacts(updates).catch(function(error) {
          console.warn('Could not display live facts:', error);
        });
      },
      unfollow: function() {
        this.run = null;
        this.earlyFacts = null;
        this.fired = new Set();
        if (!this.diagram) return;
        this.diagram.setRun(false);
        this.diagram.readOnly = false;
        this.diagram._renderStateBar();
        this.renderInspector();
      },
      paint: function() {
        if (this.run) this.diagram.setRun(true, this.run.active, Array.from(this.fired), null);
      },
      // A problem chosen under the source: show its state.
      show: function(key) {
        if (!key || !this.model) return;
        this.select(key, {reveal: true, scroll: false});
      },
      toggleExport: function() { this.exportOpen = !this.exportOpen; },
      // As SXML Studio's exportDiagram: the drawing with the theme's colours
      // and the diagram stylesheet, as SVG or PNG.
      exportDiagram: function(format) {
        var self = this;
        var diagram = this.diagram;
        var styles;
        var background;
        var snapshot;
        var name = baseName(this.name) + '.' + format;
        this.exportOpen = false;
        if (!diagram.geo) { this.$emit('message', 'There is no diagram to save'); return Promise.resolve(); }
        styles = root.getComputedStyle(diagram.svg);
        background = this.transparent ? 'transparent' : styles.getPropertyValue('--editor').trim();
        snapshot = diagram.exportSVG('svg{' + EXPORT_VARIABLES.map(function(v) {
          return v + ':' + styles.getPropertyValue(v).trim();
        }).join(';') + ';background:' + background + '}\n');
        return root.fetch(CHART_CSS).then(function(response) {
          if (!response.ok) throw new Error('Could not load diagram styles');
          return response.text();
        }).catch(function(error) {
          if (format === 'png') throw error;
          return '';
        }).then(function(css) {
          var doc = new root.DOMParser().parseFromString(snapshot, 'image/svg+xml');
          var source;
          if (doc.querySelector('parsererror')) throw new Error('Could not generate the diagram image');
          doc.querySelector('style').textContent += css.replace(/svg\.chart/g, 'svg');
          source = '<?xml version="1.0" encoding="UTF-8"?>\n' + new root.XMLSerializer().serializeToString(doc.documentElement);
          if (format !== 'png') return new root.Blob([source], {type: 'image/svg+xml'});
          return root.SXMLImage.toPNG(source, Number(doc.documentElement.getAttribute('width')),
            Number(doc.documentElement.getAttribute('height')), background);
        }).then(function(blob) {
          downloadBlob(name, blob);
          self.$emit('message', 'Download started · ' + name);
        }).catch(function(error) {
          self.$emit('message', 'Could not save the diagram: ' + error.message);
        });
      }
    },
    template: '\
<div class="wps-diagram">\
  <div class="chart-toolbar" role="toolbar" aria-label="Diagram tools">\
    <div ref="exportGroup" class="toolbar-group wps-diagram-export" role="group" aria-label="Save diagram">\
      <button id="export" type="button" class="ui-button icon-only" aria-label="Save diagram" title="Save diagram"\
        aria-haspopup="menu" aria-controls="export-menu" :aria-expanded="String(exportOpen)" @click="toggleExport">\
        <wp-icon name="download"></wp-icon><span class="ui-button-label">Save diagram</span></button>\
      <div v-if="exportOpen" id="export-menu" class="wps-menu" role="menu" aria-label="Save diagram">\
        <button id="export-svg" type="button" role="menuitem" @click="exportDiagram(\'svg\')">Save SVG…</button>\
        <button id="export-png" type="button" role="menuitem" @click="exportDiagram(\'png\')">Save PNG…</button>\
        <label class="wps-menu-option"><input id="export-transparent" v-model="transparent" type="checkbox">Transparent</label>\
      </div>\
    </div>\
    <div ref="layoutGroup" class="toolbar-group wps-diagram-layout" role="group" aria-label="Layout" @keydown="menuKey">\
      <button id="direction" type="button" class="ui-button icon-only" :aria-label="directionTitle" :title="directionTitle"\
        :disabled="layoutLocked" @click="toggleDirection"><wp-icon :name="direction === \'RIGHT\' ? \'flow-down\' : \'flow-right\'"></wp-icon>\
        <span class="ui-button-label">Direction</span></button>\
      <button id="spacing-h-toggle" type="button" class="ui-button icon-only" aria-label="Horizontal spacing" title="Horizontal spacing"\
        aria-haspopup="dialog" :aria-expanded="String(menu === \'hspace\')" :disabled="layoutLocked" @click="toggleMenu(\'hspace\')">\
        <wp-icon name="hspace"></wp-icon><span class="ui-button-label">Horizontal spacing</span></button>\
      <button id="spacing-v-toggle" type="button" class="ui-button icon-only" aria-label="Vertical spacing" title="Vertical spacing"\
        aria-haspopup="dialog" :aria-expanded="String(menu === \'vspace\')" :disabled="layoutLocked" @click="toggleMenu(\'vspace\')">\
        <wp-icon name="vspace"></wp-icon><span class="ui-button-label">Vertical spacing</span></button>\
      <button id="layout-toggle" type="button" class="ui-button icon-only" aria-label="Advanced layout" title="Advanced layout"\
        aria-haspopup="dialog" :aria-expanded="String(menu === \'layout\')" :disabled="layoutLocked" @click="toggleMenu(\'layout\')">\
        <wp-icon name="extras"></wp-icon><span class="ui-button-label">Advanced layout</span></button>\
      <div v-if="menu === \'hspace\' || menu === \'vspace\'" :id="menu === \'hspace\' ? \'spacing-h-popover\' : \'spacing-v-popover\'"\
        class="wps-menu wps-diagram-panel" role="group" :aria-label="menu === \'hspace\' ? \'Horizontal spacing\' : \'Vertical spacing\'">\
        <div v-for="axis in [menu === \'hspace\' ? \'horizontal\' : \'vertical\']" :key="axis" class="spacing-control">\
          <label :for="\'spacing-\' + axis">{{ axis === \'horizontal\' ? \'Horizontal\' : \'Vertical\' }} spacing</label>\
          <output :id="\'spacing-\' + axis + \'-value\'" :for="\'spacing-\' + axis">{{ layoutPrefs[axis + \'Spacing\'] }}%</output>\
          <input :id="\'spacing-\' + axis" type="range" min="0" max="100" step="5" :value="layoutPrefs[axis + \'Spacing\']"\
            @input="setSpacing(axis, $event.target.value)">\
          <button :id="\'spacing-reset-\' + axis" type="button" @click="setSpacing(axis, 50)">Reset to 50%</button>\
        </div>\
        <p class="hint">Applies to automatic layout.</p>\
      </div>\
      <div v-if="menu === \'layout\'" id="layout-popover" class="wps-menu wps-diagram-panel wps-layout-panel" role="group" aria-labelledby="layout-title">\
        <h3 id="layout-title">Advanced layout</h3>\
        <section aria-labelledby="layout-selection-title">\
          <h4 id="layout-selection-title">Selected parallel state<template v-if="region"> — {{ region.id }}</template></h4>\
          <template v-if="region">\
            <label for="layout-region-arrangement">Regions</label>\
            <select id="layout-region-arrangement" :value="region.value" @change="setRegion($event.target.value)">\
              <option value="DOWN" :disabled="!region.safe">Stacked</option>\
              <option value="RIGHT" :disabled="!region.safe">Side by side</option>\
              <option value="AUTO">Follow the chart direction</option>\
            </select>\
            <p class="hint">{{ region.safe ? \'Applies to this state’s regions. Saved with this diagram.\' :\
              \'Regions follow the chart direction because transitions cross region boundaries. Saved with this diagram.\' }}</p>\
          </template>\
          <p v-else class="hint">Select a parallel state in the diagram to arrange its regions.</p>\
        </section>\
        <section aria-labelledby="layout-diagram-title">\
          <h4 id="layout-diagram-title">Whole diagram</h4>\
          <p class="hint">Changes may not affect every diagram. Kept in this browser.</p>\
          <div class="layout-options">\
            <template v-for="item in layoutSelects" :key="item.key">\
              <label :for="\'layout-\' + item.key">{{ item.label }}</label>\
              <select :id="\'layout-\' + item.key" :value="String(layoutValues[item.key])" @change="setLayout(item.key, $event.target.value)">\
                <option v-for="option in item.options" :key="option[0]" :value="option[0]">{{ option[1] }}</option>\
              </select>\
            </template>\
          </div>\
          <button id="layout-reset" type="button" @click="setLayout(null)">Reset layout</button>\
          <p id="spacing-status" role="status" aria-live="polite">{{ layoutStatus }}</p>\
        </section>\
      </div>\
    </div>\
    <div class="toolbar-group" role="group" aria-label="Zoom">\
      <button id="zoom-out" type="button" class="ui-button icon-only" title="Zoom out" aria-label="Zoom out" @click="zoomOut">\
        <wp-icon name="minus"></wp-icon><span class="ui-button-label">Zoom out</span></button>\
      <span id="zoom" aria-live="polite">{{ zoom }}%</span>\
      <button id="zoom-in" type="button" class="ui-button icon-only" title="Zoom in" aria-label="Zoom in" @click="zoomIn">\
        <wp-icon name="plus"></wp-icon><span class="ui-button-label">Zoom in</span></button>\
      <button id="fit" type="button" class="ui-button icon-only" title="Fit the chart to the pane" aria-label="Fit" @click="fit">\
        <wp-icon name="fit"></wp-icon><span class="ui-button-label">Fit</span></button>\
    </div>\
    <div class="toolbar-group" role="group" aria-label="Run controls">\
      <button id="toolbar-run" type="button" class="ui-button icon-only primary" :disabled="runDisabled" :title="startTitle"\
        :aria-label="startLabel" @click="start"><wp-icon :name="run ? \'restart\' : \'play\'"></wp-icon>\
        <span class="ui-button-label">{{ run ? \'Restart\' : \'Run\' }}</span></button>\
      <button id="toolbar-stop" type="button" class="ui-button icon-only" :disabled="!run" :title="stopTitle" aria-label="Stop chart"\
        @click="stop"><wp-icon name="stop"></wp-icon><span class="ui-button-label">Stop</span></button>\
    </div>\
  </div>\
  <div id="chart" ref="host" class="chart-host" :class="{stale: stale, connect: connecting}"></div>\
  <Teleport defer to="#side-inspector">\
    <div id="inspector" ref="inspector" class="wps-inspector" role="region" aria-label="Inspector"></div>\
  </Teleport>\
</div>'
  };
}(typeof window !== 'undefined' ? window : this));
