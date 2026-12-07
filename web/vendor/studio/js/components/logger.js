/* Web Prolog Studio protocol logger. Phase 3 is a placeholder; the entries
   will use web/vendor/wp-client/log-format.js, as the demonstrator does. */
(function(root) {
  'use strict';
  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.components.WpLogger = {
    name: 'WpLogger',
    template: '\
<div class="empty wps-empty">\
  <span><wp-icon name="logger"></wp-icon></span>\
  <h2>Logger</h2>\
  <p>Messages between this page and the node will be listed here.</p>\
</div>'
  };
}(typeof window !== 'undefined' ? window : this));
