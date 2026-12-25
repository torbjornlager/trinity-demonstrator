/* Web Prolog Studio protocol logger: the demonstrator's logger in the Studio
   look. Entries come from web/vendor/studio/js/log-store.js, newest first;
   kinds, labels, filters and message formatting are the demonstrator's, from
   web/vendor/wp-client/log-format.js, pid-format.js and output-format.js. */
(function(root) {
  'use strict';

  function client() { return root.WPClient; }
  function display(text, prefs) {
    var isLocal = root.WPStudio.toplevel && root.WPStudio.toplevel.isLocalNode;
    return client().pidFormat.formatDisplayText(text, !prefs || prefs.hideLocal, isLocal);
  }

  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.components.WpLogger = {
    name: 'WpLogger',
    props: {
      prefs: Object, runId: Number,
      entries: {type: Array, required: true},
      filters: {type: Array, required: true},
      visibleKinds: {type: Array, required: true}
    },
    emits: ['update-kinds', 'clear', 'review'],
    data: function() { return {pid: '', away: false, lastSeenStep: 0}; },
    watch: {
      runId: function(id) { if (id) this.latest(); },
      shown: function(rows, old) {
        var list = this.$refs.list;
        if (!list || !this.runId || !rows.length || rows[0] === old[0]) return;
        if (list.scrollTop <= 1) return;
        // Keep the first visible entry in place when new trace rows arrive.
        var top = list.getBoundingClientRect().top;
        var anchor = Array.from(list.children).find(el => el.getBoundingClientRect().bottom > top);
        if (!anchor) return;
        var y = anchor.getBoundingClientRect().top;
        this.$nextTick(() => {
          if (this.away && anchor.isConnected) list.scrollTop += anchor.getBoundingClientRect().top - y;
        });
      }
    },
    computed: {
      newestStep: function() {
        return this.entries.find(e => e.chart?.frame?.runId === this.runId)?.chart.frame.step || 0;
      },
      rows: function() {
        var previous;
        return this.shown.map(entry => {
          var frame = entry.chart?.frame;
          var heading = frame && (previous?.runId !== frame.runId || previous.step !== frame.step);
          previous = frame;
          return {entry, trace: this.trace(entry), heading, frame};
        });
      },
      shown: function() {
        var visible = this.visibleKinds;
        var pid = this.pid;
        return this.entries.filter(function(entry) {
          return (!pid || entry.message.includes(pid)) && visible.indexOf(client().logFormat.logFilterKind(entry)) >= 0;
        });
      }
    },
    methods: {
      scrolled: function(event) {
        if (!this.away) this.lastSeenStep = this.newestStep;
        this.away = event.target.scrollTop > 1;
      },
      latest: function() {
        this.away = false;
        this.pid = '';
        this.$nextTick(() => {
          if (this.$refs.list) this.$refs.list.scrollTop = 0;
        });
      },
      findPid: function(pid) {
        this.pid = pid;
        this.$nextTick(() => this.$refs.removePid?.focus());
      },
      clear: function() { this.pid = ''; this.$emit('clear'); },
      trace: function(entry) {
        if (entry.kind !== 'trace') return null;
        var match = /^(?:(.*?)\s*:\s*)?(In|Do|On|To|NoMatch|Invoked|Log):/.exec(entry.message);
        if (!match) return null;
        var labels = {In: 'State', Do: 'Action', On: 'Event', To: 'Transition', NoMatch: 'Unmatched', Invoked: 'Invoke', Log: 'Log'};
        return {actor: match[1], label: labels[match[2]], text: entry.message.slice(match[0].length - match[2].length - 1)};
      },
      kindLabel: function(entry) { return client().logFormat.logKindLabel(entry); },
      scopeLabel: function(entry) { return client().logFormat.logScopeLabel(entry); },
      // As the demonstrator's formatLoggerMessage.
      message: function(entry) {
        if (entry.kind === 'transport') return client().logFormat.formatTransportMessage(entry.message, text => display(text, this.prefs));
        if (entry.kind === 'error') return client().outputFormat.errorText(display(entry.message, this.prefs), this.prefs?.exceptions ? 'exception' : 'short');
        return display(entry.message, this.prefs);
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
    <div class="wps-network-views" role="group" aria-label="Log filters">\
      <button v-for="filter in filters" :key="filter.id" type="button" :aria-pressed="String(visibleKinds.includes(filter.id))" @click="toggle(filter.id, !visibleKinds.includes(filter.id))">{{ filter.label }}</button>\
    </div>\
    <button type="button" class="ui-button wps-logger-clear" aria-label="Clear log" title="Clear log" @click="clear"><wp-icon name="eraser"></wp-icon></button>\
  </div>\
  <div v-if="runId && away" class="wps-pid-filter"><button type="button" @click="latest">↑ Latest trace <span v-if="newestStep > lastSeenStep">({{ newestStep - lastSeenStep }} new)</span></button></div>\
  <div v-if="pid"  class="wps-pid-filter">Contains “{{ pid }}” · {{ shown.length }}<button type="button" ref="removePid" @click="pid = \'\'">Clear search</button></div>\
  <p v-if="!shown.length" class="hint wps-logger-empty">{{ entries.length ? "No entries match the filters." : "Run a query to see goals, answers and output here." }}</p>\
  <ol v-else ref="list" @scroll="scrolled" :class="{following: runId}" class="wps-logger-list" aria-label="Log entries, newest first">\
    <li v-for="{entry, trace, heading, frame} in rows" :key="entry.id" class="wps-logger-item" :class="[entry.kind, entry.direction]" :data-trace="trace?.label">\
      <div v-if="heading" class="wps-step">Step {{ frame.step }} · {{ frame.label }}</div>\
      <div class="wps-logger-meta"><strong>{{ trace ? trace.label : kindLabel(entry) }}</strong>\
        <span v-if="trace?.actor" class="wps-log-actor">{{ trace.actor }}</span>\
        <span v-else-if="entry.scope">{{ scopeLabel(entry) }}</span>\
        <span v-if="entry.direction">{{ entry.direction }}</span><time>{{ entry.time }}</time></div>\
      <button v-if="frame?.runId === runId" type="button" class="wps-logger-message wps-review" title="Inspect this point in the chart" @click="$emit(\'review\', frame)">{{ trace ? trace.text : message(entry) }}</button>\
      <div v-else class="wps-logger-message">{{ trace ? trace.text : message(entry) }}</div>\
    </li>\
  </ol>\
</div>'
  };
}(typeof window !== 'undefined' ? window : this));
