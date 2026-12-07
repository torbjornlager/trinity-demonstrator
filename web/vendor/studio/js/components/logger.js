/* Web Prolog Studio protocol logger: the demonstrator's logger in the Studio
   look. Entries come from web/vendor/studio/js/log-store.js, newest first;
   kinds, labels, filters and message formatting are the demonstrator's, from
   web/vendor/wp-client/log-format.js, pid-format.js and output-format.js. */
(function(root) {
  'use strict';

  function client() { return root.WPClient; }
  function display(text) {
    var isLocal = root.WPStudio.toplevel && root.WPStudio.toplevel.isLocalNode;
    return client().pidFormat.formatDisplayText(text, true, isLocal);
  }

  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.components.WpLogger = {
    name: 'WpLogger',
    props: {
      entries: {type: Array, required: true},
      filters: {type: Array, required: true},
      visibleKinds: {type: Array, required: true}
    },
    emits: ['update-kinds', 'clear'],
    computed: {
      shown: function() {
        var visible = this.visibleKinds;
        return this.entries.filter(function(entry) {
          return visible.indexOf(client().logFormat.logFilterKind(entry)) >= 0;
        });
      }
    },
    methods: {
      kindLabel: function(entry) { return client().logFormat.logKindLabel(entry); },
      scopeLabel: function(entry) { return client().logFormat.logScopeLabel(entry); },
      // As the demonstrator's formatLoggerMessage.
      message: function(entry) {
        if (entry.kind === 'transport') return client().logFormat.formatTransportMessage(entry.message, display);
        if (entry.kind === 'error') return client().outputFormat.errorText(display(entry.message), 'short');
        return display(entry.message);
      },
      toggle: function(id, on) {
        var kinds = this.visibleKinds.filter(function(kind) { return kind !== id; });
        if (on) kinds.push(id);
        // Keep the filters' own order, as the demonstrator's checkboxes do.
        this.$emit('update-kinds', this.filters.map(function(f) { return f.id; })
          .filter(function(kind) { return kinds.indexOf(kind) >= 0; }));
      }
    },
    template: '\
<div class="wps-logger">\
  <div class="wps-logger-toolbar">\
    <label v-for="filter in filters" :key="filter.id" class="wps-logger-chip">\
      <input type="checkbox" :checked="visibleKinds.indexOf(filter.id) >= 0" @change="toggle(filter.id, $event.target.checked)">\
      <span>{{ filter.label }}</span>\
    </label>\
    <button type="button" class="ui-button wps-logger-clear" @click="$emit(\'clear\')">\
      <wp-icon name="clear"></wp-icon><span class="ui-button-label">Clear</span></button>\
  </div>\
  <p v-if="!shown.length" class="hint wps-logger-empty">{{ entries.length ? "No entries match the filters." : "Messages between this page and the browser node are listed here." }}</p>\
  <ol v-else class="wps-logger-list" aria-label="Log entries, newest first">\
    <li v-for="entry in shown" :key="entry.id" class="wps-logger-item" :class="[entry.kind, entry.direction]">\
      <div class="wps-logger-meta"><span>{{ entry.time }}</span><span>·</span><span>{{ kindLabel(entry) }}</span>\
        <template v-if="entry.scope"><span>·</span><span>{{ scopeLabel(entry) }}</span></template></div>\
      <div class="wps-logger-message">{{ message(entry) }}</div>\
    </li>\
  </ol>\
</div>'
  };
}(typeof window !== 'undefined' ? window : this));
