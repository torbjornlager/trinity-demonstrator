/* Web Prolog Studio terminal. Phase 3 is a placeholder; jquery.terminal,
   styled with the Studio look, arrives in phase 4. */
(function(root) {
  'use strict';
  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.components.WpTerminal = {
    name: 'WpTerminal',
    template: '\
<div class="empty wps-empty">\
  <span><wp-icon name="terminal"></wp-icon></span>\
  <h2>Terminal</h2>\
  <p>Queries run here from the next phase on, first against the browser node, then against remote nodes.</p>\
</div>'
  };
}(typeof window !== 'undefined' ? window : this));
