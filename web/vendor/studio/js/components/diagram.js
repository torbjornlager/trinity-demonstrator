/* Web Prolog Studio diagram: SXML Studio's statechart diagram
   (sxml-diagram.js, laid out by ELK) for the SXML document, in the editor
   pane where the terminal is in Web Prolog mode. It parses the text it is
   given with SXML Studio's model (sxml-model.js) and reports the problems,
   each with the source line where one is known; on an XML error it keeps
   the last drawing, faded, as SXML Studio does. Not editable yet: its
   toolbar is SXML Studio's Save diagram (SVG or PNG, from diagram-image.js)
   and zoom. A click selects a state or transition.

   It follows a running chart from the traces the page passes in (trace()):
   a chart not seen before whose configuration names only this document's
   states is followed from then on, the latest one spawned winning. As in
   SXML Studio's runner, its active states and the transitions the last
   event fired are lit; fired transitions come from the browser runtime's
   transition_fired where it sends them, and are otherwise worked out from
   the event and the transition trace, as SXML Studio's firedTransition
   does. A click on a transition with an event sends that event to the
   followed chart (send-event, which the page types into the terminal),
   asking for a concrete event where the pattern has variables. A change to
   the chart's states or transitions in the source stops the following. */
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
  function problemsWithLines(model, text, doc) {
    var located = root.SXML.locate(text, doc);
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
    return a.slice(1, -1).replace(/''|\\([\s\S])/g, function(all, escaped) {
      if (all === "''") return "'";
      return ({n: '\n', t: '\t'})[escaped] || escaped;
    });
  }
  function listOf(t) {
    return /^\[[\s\S]*\]$/.test(t) ? splitTop(t.slice(1, -1)).map(unquote) : [];
  }
  function termOf(text) {
    var m = /^([a-z]\w*)\(([\s\S]*)\)$/.exec(String(text).trim());
    return m ? {name: m[1], args: splitTop(m[2])} : {name: String(text).trim(), args: []};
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
      dark: {type: Boolean, default: false}
    },
    // problems: [{severity, message, line, key, fatal}]; message: for the
    // editor's foot; send-event: {pid, event} for the followed chart.
    emits: ['problems', 'message', 'send-event'],
    data: function() {
      // run: the followed chart's pid, active states, and whether it has
      // reached a final state; null when no chart is followed.
      return {zoom: 100, stale: false, exportOpen: false, transparent: false, run: null};
    },
    computed: {
      runLabel: function() {
        var run = this.run;
        if (!run) return '';
        return (run.done ? 'Finished in ' : 'In ') + (run.active.length ? run.active.join(', ') : '…');
      },
      runTitle: function() {
        return this.run ? 'Following the chart ' + this.run.pid + '. Click a transition to send its event.' : '';
      }
    },
    watch: {
      text: function() { this.render(); },
      dark: function() { this.applyTheme(); },
      visible: function(visible) {
        var self = this;
        if (visible) this.$nextTick(function() { self.refresh(); });
      }
    },
    mounted: function() {
      var self = this;
      // The charts seen in traces, and the followed one's fired transitions.
      this.seen = new Set();
      this.fired = new Set();
      this.diagram = root.Vue.markRaw(new root.SXMLDiagram.Diagram(this.$refs.host, {
        onSelect: function(key) { self.clicked(key); },
        onZoom: function(k) { self.zoom = Math.round(k * 100); },
        onKey: function(event) { self.key(event); }
      }));
      // Slice 1: a drawing to look at; editing comes later.
      this.diagram.readOnly = true;
      this.applyTheme();
      this.render();
      if (root.ResizeObserver) {
        this.resizeObserver = new root.ResizeObserver(function() { self.refresh(); });
        this.resizeObserver.observe(this.$refs.host);
      }
      this.onDocumentPointer = function(event) {
        if (!self.exportOpen || self.$refs.exportGroup.contains(event.target)) return;
        self.exportOpen = false;
      };
      root.document.addEventListener('pointerdown', this.onDocumentPointer);
    },
    beforeUnmount: function() {
      if (this.resizeObserver) this.resizeObserver.disconnect();
      root.document.removeEventListener('pointerdown', this.onDocumentPointer);
    },
    methods: {
      render: function() {
        var self = this;
        var text = this.text;
        var parsed = root.SXML.parse(text);
        var model;
        if (parsed.error) {
          this.stale = true;
          this.$emit('problems', [{severity: 'error', message: 'Not well-formed XML: ' + parsed.error.message,
            line: parsed.error.line, key: null, fatal: true}]);
          return;
        }
        try {
          model = root.SXML.build(parsed.doc);
        } catch (error) {
          this.stale = true;
          this.$emit('problems', [{severity: 'error', message: 'Could not read the statechart: ' + error.message,
            line: null, key: null, fatal: false}]);
          return;
        }
        this.stale = false;
        if (this.run && root.SXML.machineSource(text) !== this.run.source) {
          this.unfollow();
          this.$emit('message', 'The chart\'s source changed · spawn it again to follow it');
        }
        this.model = root.Vue.markRaw(model);
        this.diagram.direction = model.layout && model.layout['@direction'] === 'DOWN' ? 'DOWN' : 'RIGHT';
        this.$emit('problems', problemsWithLines(model, text, parsed.doc));
        this.diagram.setModel(model).catch(function(error) {
          self.$emit('message', 'Could not lay out the diagram: ' + (error && error.message || error));
        });
      },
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
      // As SXML Studio's diagram keys that do not edit.
      key: function(event) {
        var mod = event.ctrlKey || event.metaKey || event.altKey;
        if (mod) return;
        if (event.key === '0') this.fit();
        else if (event.key === '+' || event.key === '=') this.zoomIn();
        else if (event.key === '-') this.zoomOut();
        else return;
        event.preventDefault();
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
        var isNew = !this.seen.has(pid);
        if (!model) return;
        this.seen.add(pid);
        if (t.name === 'configuration') {
          ids = listOf(t.args[0] || '[]');
          if (!this.run || this.run.pid !== pid) {
            if (!isNew || !ids.length || !ids.every(function(id) { return model.byId.has(id); })) return;
            this.follow(pid);
          }
          only = ids.length === 1 ? model.byId.get(ids[0]) : null;
          this.run.active = ids;
          this.run.done = !!(only && only.kind === 'final' && only.parent === model.root);
          this.paint();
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
      follow: function(pid) {
        this.run = {pid: pid, active: [], done: false, event: null, inspected: false,
          source: root.SXML.machineSource(this.text)};
        this.fired = new Set();
      },
      unfollow: function() {
        this.run = null;
        this.fired = new Set();
        if (this.diagram) this.diagram.setRun(false);
      },
      paint: function() {
        if (this.run) this.diagram.setRun(true, this.run.active, Array.from(this.fired), null);
      },
      // A click: on a transition with an event, while a chart is followed,
      // that event is sent to it; otherwise the item is selected.
      clicked: function(key) {
        var model = this.model;
        var entry = model ? (model.byKey.get(key) || model.items.get(key)) : null;
        var event;
        if (this.run && !this.run.done && entry && entry.kind === 'go' && entry.on != null) {
          event = String(entry.on).trim();
          if (hasVariables(event)) {
            event = root.prompt('Enter a concrete event for this transition:', event);
            if (!event || !event.trim()) return;
          }
          this.$emit('send-event', {pid: this.run.pid, event: event.trim()});
          return;
        }
        this.diagram.select(key);
      },
      // A problem chosen under the source: show its state.
      show: function(key) {
        if (!key || !this.diagram.geo) return;
        this.diagram.select(key);
        this.diagram.reveal(key);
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
    <div class="toolbar-group" role="group" aria-label="Zoom">\
      <button id="zoom-out" type="button" title="Zoom out" aria-label="Zoom out" @click="zoomOut">−</button>\
      <span id="zoom" aria-live="polite">{{ zoom }}%</span>\
      <button id="zoom-in" type="button" title="Zoom in" aria-label="Zoom in" @click="zoomIn">+</button>\
      <button id="fit" type="button" title="Fit the chart to the pane" @click="fit">Fit</button>\
    </div>\
    <div v-if="run" class="toolbar-group wps-chart-run" role="group" aria-label="Running chart">\
      <span id="chart-run" role="status" :title="runTitle"><span class="wps-chart-run-dot" aria-hidden="true"></span>{{ runLabel }}</span>\
      <button id="chart-unfollow" type="button" class="ui-button icon-only" aria-label="Stop following the chart"\
        title="Stop following the chart" @click="unfollow"><wp-icon name="close"></wp-icon><span class="ui-button-label">Stop following</span></button>\
    </div>\
  </div>\
  <div id="chart" ref="host" class="chart-host" :class="{stale: stale}"></div>\
</div>'
  };
}(typeof window !== 'undefined' ? window : this));
