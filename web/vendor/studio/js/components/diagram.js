/* Web Prolog Studio diagram: SXML Studio's statechart diagram
   (sxml-diagram.js, laid out by ELK) for the SXML document, in the editor
   pane where the terminal is in Web Prolog mode. It parses the text it is
   given with SXML Studio's model (sxml-model.js) and reports the problems,
   each with the source line where one is known; on an XML error it keeps
   the last drawing, faded, as SXML Studio does. Not editable yet: its
   toolbar is SXML Studio's Save diagram (SVG or PNG, from diagram-image.js)
   and zoom. A click selects a state or transition. */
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
  root.WPStudio.components.WpDiagram = {
    name: 'WpDiagram',
    props: {
      // The SXML document's text and name.
      text: {type: String, default: ''},
      name: {type: String, default: ''},
      visible: {type: Boolean, default: true},
      dark: {type: Boolean, default: false}
    },
    // problems: [{severity, message, line, key, fatal}]; message: for the editor's foot.
    emits: ['problems', 'message'],
    data: function() {
      return {zoom: 100, stale: false, exportOpen: false, transparent: false};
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
      this.diagram = root.Vue.markRaw(new root.SXMLDiagram.Diagram(this.$refs.host, {
        onSelect: function(key) { self.diagram.select(key); },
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
  </div>\
  <div id="chart" ref="host" class="chart-host" :class="{stale: stale}"></div>\
</div>'
  };
}(typeof window !== 'undefined' ? window : this));
