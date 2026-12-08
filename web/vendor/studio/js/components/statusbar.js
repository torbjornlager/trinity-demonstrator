/* Web Prolog Studio status bar: runtime, the terminal's state, node and
   transport. */
(function(root) {
  'use strict';
  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.components.WpStatusBar = {
    name: 'WpStatusBar',
    props: {
      runtime: {type: String, required: true},
      node: {type: String, required: true},
      transport: {type: String, required: true},
      state: {type: String, required: true}
    },
    template: '\
<footer class="statusbar">\
  <span class="engine"><i></i> {{ runtime }}</span>\
  <span id="terminal-state" class="wps-terminal-state" role="status" aria-label="Terminal state">{{ state }}</span>\
  <span id="status" role="status">Node: {{ node }} · Transport: {{ transport }}</span>\
  <span>Web Prolog Studio preview</span>\
</footer>'
  };
}(typeof window !== 'undefined' ? window : this));
