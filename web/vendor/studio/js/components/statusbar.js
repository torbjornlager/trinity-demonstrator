/* Web Prolog Studio status bar: runtime, node, transport and session. */
(function(root) {
  'use strict';
  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.components.WpStatusBar = {
    name: 'WpStatusBar',
    props: {
      runtime: {type: String, required: true},
      node: {type: String, required: true},
      transport: {type: String, required: true},
      session: {type: String, required: true}
    },
    template: '\
<footer class="statusbar">\
  <span class="engine"><i></i> {{ runtime }}</span>\
  <span id="status" role="status">Node: {{ node }} · Transport: {{ transport }} · Session: {{ session }}</span>\
  <span>Web Prolog Studio preview</span>\
</footer>'
  };
}(typeof window !== 'undefined' ? window : this));
