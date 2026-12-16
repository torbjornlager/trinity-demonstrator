/* Example queries and chart events in the Terminal toolbar. */
(function(root) {
  'use strict';
  root.WPStudio.components.WpQueryMenu = {
    name: 'WpQueryMenu',
    props: {
      items: {type: Array, required: true},
      history: Boolean,
      reviewTarget: String,
      continuing: Boolean,
      spawnBlocked: Boolean,
      chartPid: {type: String, default: ''},
      ready: Boolean
    },
    emits: ['run', 'send-event', 'halt'],
    data: function() { return {open: false, position: {}}; },
    watch: {
      items: function() { this.close(); }
    },
    beforeUnmount: function() { this.close(); },
    methods: {
      disabled: function(item) {
        if (this.history) return !this.ready;
        if (item.spawn) return this.spawnBlocked || !!this.chartPid || !this.ready;
        return !!(item.event || item.halt) && (!this.chartPid || !this.ready);
      },
      title: function(item) {
        var detail = item.note;
        if (this.continuing && !this.disabled(item)) {
          detail = 'Keep this answer and run from the first answer again.' + (detail ? '\n' + detail : '');
        }
        if (item.event || item.halt) {
          detail = this.chartPid ? 'Target chart ' + this.chartPid : 'Choose statechart_spawn first.';
        } else if (item.spawn && this.chartPid) {
          detail = 'Halt the running chart first.';
        }
        return item.query + (detail ? '\n' + detail : '');
      },
      show: function(last) {
        if (!this.items.length) return;
        var rect = this.$refs.trigger.getBoundingClientRect();
        var width = Math.min(420, root.innerWidth - 16);
        this.position = {left: '8px',
          top: (rect.bottom + 5) + 'px', maxWidth: width + 'px', maxHeight: (root.innerHeight - rect.bottom - 16) + 'px'};
        this.open = true;
        root.document.addEventListener('pointerdown', this.outside, true);
        root.document.addEventListener('focusin', this.outside);
        root.addEventListener('resize', this.close);
        this.$nextTick(function() {
          if (!this.open) return;
          var size = this.$refs.menu.offsetWidth;
          var left = rect.left;
          this.position.left = Math.max(8, Math.min(left, root.innerWidth - size - 8)) + 'px';
          this.move(last ? 'End' : 'Home');
        });
      },
      close: function() {
        this.open = false;
        root.document.removeEventListener('pointerdown', this.outside, true);
        root.document.removeEventListener('focusin', this.outside);
        root.removeEventListener('resize', this.close);
      },
      outside: function(event) {
        if (!this.$refs.trigger.contains(event.target) && !this.$refs.menu?.contains(event.target)) this.close();
      },
      move: function(key) {
        var menu = this.$refs.menu;
        var buttons = Array.from(menu.querySelectorAll('button:enabled'));
        if (!buttons.length) { menu.focus(); return; }
        var index = buttons.indexOf(root.document.activeElement);
        if (key === 'Home') index = 0;
        else if (key === 'End') index = buttons.length - 1;
        else index = (index + (key === 'ArrowUp' ? -1 : 1) + buttons.length) % buttons.length;
        buttons[index].focus();
      },
      key: function(event) {
        if (event.key === 'Escape' || event.key === 'Tab') {
          if (event.key === 'Escape') event.preventDefault();
          this.close();
          this.$refs.trigger.focus();
        } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
          event.preventDefault();
          this.move(event.key);
        }
      },
      choose: function(item) {
        if (this.disabled(item)) return;
        this.close();
        if (item.halt) this.$emit('halt', {pid: this.chartPid, query: item.query});
        else if (item.event) this.$emit('send-event', {pid: this.chartPid, event: item.event});
        else this.$emit('run', item.query);
      }
    },
    template: `
      <button :id="history ? 'terminal-history' : 'terminal-queries'" :aria-label="history ? 'History' : 'Queries'" ref="trigger" class="ui-button icon-only" type="button" aria-haspopup="menu"
        :aria-controls="history ? 'history-menu' : 'query-menu'" :aria-expanded="String(open)" :disabled="!items.length || (history ? !ready : false)"
        :title="history ? 'History · recall a query for editing' : items.length ? 'Queries · run an example query' : 'No example queries in this program'" @click="open ? close() : show(false)"
        @keydown.down.prevent.stop="show(false)" @keydown.up.prevent.stop="show(true)">{{ history ? 'H' : '?-' }}</button>
      <Teleport to="body">
        <div v-if="open" role="region" aria-label="Terminal commands">
        <div class="wps-menu" :id="history ? 'history-menu' : 'query-menu'" ref="menu" tabindex="-1" role="menu"
          :aria-labelledby="history ? 'terminal-history' : 'terminal-queries'" :style="position" @keydown.stop="key">
          <div v-if="reviewTarget" class="wps-replay" id="query-live">Sends to live actor {{ chartPid }} · {{ reviewTarget }}</div>
          <div v-if="continuing"  class="wps-replay" id="query-replay">Choosing a query keeps this answer and starts a new search. Use Next to continue.</div>
          <button v-for="(item, i) in items" :aria-describedby="reviewTarget && (item.event || item.halt) ? 'query-live' : continuing ? 'query-replay' : null" :key="i" role="menuitem" type="button" tabindex="-1"
            :disabled="disabled(item)" @click="choose(item)"
            @keydown.enter.prevent.stop="choose(item)" @keydown.space.prevent.stop="choose(item)"
            :title="title(item)">
            <code>{{ item.query.split('\\n')[0].trim() }}</code>
          </button>
        </div>
        </div>
      </Teleport>`
  };
}(typeof window !== 'undefined' ? window : this));
