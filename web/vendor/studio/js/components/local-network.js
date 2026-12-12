/* Web Prolog Studio: the local Prolog Web as a network, in a side tab
   (docs/LOCAL_WEB_PLAN.md §11.6, slice 6).

   On a page whose node belongs to a local Prolog Web (TrinityHost.localWebHub),
   the Network tab draws the local hub's nodes, the browser node when this is
   the home node's Studio, and the traffic between them, with the hub page's
   script (local-web-network.js). Choosing a node shows a card with what the
   hub knows of it, and actions: insert its address at the terminal's cursor,
   open its shared database in the shared database pane (on the browser node),
   and open its Studio. Opened with the launcher's admin token, the tab also
   starts a new node in one click, and stops, starts, restarts a node and shows
   its log.

   The hub is asked with queries, as the hub page asks it: discovery is a
   query against the hub's stateless API. */
(function(root) {
  'use strict';

  var DIRECTORY = 'node_directory_row(Id,Status,Profile,Auth,_,_,Url,Implementation,Version,Description)';
  var PROVIDES = 'node_provides(Id,Predicate)';
  var LAUNCH_STATE = {
    running: {v: '--up', label: 'running'},
    starting: {v: '--maint', label: 'starting…'},
    stopping: {v: '--maint', label: 'stopping…'},
    stopped: {v: '--unknown', label: 'stopped'},
    exited: {v: '--down', label: 'exited'},
    failed: {v: '--down', label: 'could not start'},
    not_listed: {v: '--unreach', label: 'running, not listed'}
  };

  function unq(s) {
    if (s == null) return '';
    s = String(s);
    if (s.length >= 2 && (s[0] === '"' || s[0] === "'") && s[s.length - 1] === s[0]) s = s.slice(1, -1).replace(/\\(.)/g, '$1');
    return s;
  }

  function callJSON(hub, goal) {
    var qs = new URLSearchParams({goal: '(' + goal + ')', template: '(' + goal + ')', format: 'json', offset: '0', limit: '2000'});
    return root.fetch(hub + '/call?' + qs.toString(), {credentials: 'omit', cache: 'no-store', headers: {Accept: 'application/json'}})
      .then(function(response) { return response.ok ? response.json() : null; })
      .then(function(json) { return json && json.type === 'success' && Array.isArray(json.data) ? json.data : null; })
      .catch(function() { return null; });
  }

  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.components.WpLocalNetwork = {
    name: 'WpLocalNetwork',
    props: {
      hub: {type: String, required: true},
      visible: {type: Boolean, default: false},
      admin: {type: Boolean, default: false},   // opened with the launcher's admin token
      home: {type: Boolean, default: false}      // this is the home node's Studio: it runs the browser node
    },
    // insert: text for the terminal's cursor. open-shared: {label, url, credentials} for the
    // shared database pane. message: a line for the status line. launched: a node was started.
    emits: ['insert', 'open-shared', 'message', 'launched'],
    data: function() {
      return {rows: [], launched: [], answered: false, offline: false, selectedKey: '', tick: 0,
        busy: false, result: '', bad: false, log: '', logName: ''};
    },
    computed: {
      hubPage: function() { return this.hub + '/discovery-hub'; },
      summary: function() {
        var nodes = this.rows.filter(function(r) { return r.id !== 'n0'; });
        var up = nodes.filter(function(r) { return r.status === 'up'; }).length;
        if (!this.answered) return 'Asking the local hub…';
        if (this.offline) return 'The local hub does not answer.';
        return nodes.length + (nodes.length === 1 ? ' node' : ' nodes') + ' on this machine, ' + up + ' up';
      },
      card: function() {
        this.tick;   // recomputed when the rows or the launcher's answer change
        if (!this.selectedKey || !this.net) return null;
        var key = this.selectedKey;
        var point = this.net.points().pts.filter(function(p) { return p.key === key; })[0];
        return point ? this.cardFor(point) : null;
      },
      canOpenShared: function() { return !!this.card && this.card.node && this.home; },
      canAct: function() { return !!this.card && !!this.card.launched; },
      running: function() { return this.canAct && this.card.launched.running; },
      described: function() { return this.canAct && this.card.launched.described; }
    },
    watch: {
      visible: function(now) {
        var self = this;
        if (!now) return;
        this.refresh();
        this.$nextTick(function() { if (self.net) self.net.update(true); });
      },
      selectedKey: function() { this.log = ''; this.logName = ''; if (this.net) this.net.update(); }
    },
    mounted: function() {
      var self = this;
      var Net = root.LocalWebNetwork;
      if (!Net) return;
      this.net = root.Vue.markRaw(Net.create({
        stage: this.$refs.stage, svg: this.$refs.svg, traffic: this.$refs.traffic, count: this.$refs.count,
        rows: function() { return self.netRows(); },
        look: function(r) { return self.look(r); },
        statusOf: function(r, look, st) { return self.statusOf(r, look, st); },
        selected: function() { return self.selectedKey; },
        onSelect: function(point) { self.selectedKey = point ? point.key : ''; },
        trafficOn: function() { return self.visible; },
        trafficUrl: this.hub + '/local-web/traffic',
        home: Net.origin(this.hub),
        self: this.home,
        emptyText: function() { return self.offline ? 'The local hub does not answer.' : 'Asking the hub…'; },
        onChange: function() { self.tick++; }
      }));
      this.net.start();
      this.refresh();
    },
    beforeUnmount: function() {
      this.gone = true;
      root.clearTimeout(this.timer);
      if (this.net) this.net.stop();
    },
    methods: {
      // The hub's rows, and the launcher's nodes when the token is here.
      refresh: function() {
        var self = this;
        root.clearTimeout(this.timer);
        var asked = [callJSON(this.hub, DIRECTORY), callJSON(this.hub, PROVIDES)];
        if (this.admin) asked.push(root.WPStudio.localWebAdmin.request('status'));
        return Promise.all(asked).then(function(answers) {
          var directory = answers[0], provides = answers[1], status = answers[2];
          self.answered = true;
          self.offline = !directory;
          if (directory) {
            var byId = {};
            self.rows = directory.map(function(d) {
              var row = {id: unq(d.Id), status: unq(d.Status) || 'down', profile: unq(d.Profile), auth: unq(d.Auth),
                url: unq(d.Url).replace(/\/$/, ''), implementation: unq(d.Implementation), version: unq(d.Version),
                description: unq(d.Description), provides: []};
              byId[row.id] = row;
              return row;
            });
            (provides || []).forEach(function(d) { var r = byId[unq(d.Id)]; if (r) r.provides.push(unq(d.Predicate)); });
          }
          if (status && Array.isArray(status.nodes)) self.launched = status.nodes;
          self.tick++;
          if (self.net) self.net.update();
        }).then(function() {
          if (self.gone) return;
          self.timer = root.setTimeout(function() { self.refresh(); }, self.visible ? 3000 : 15000);
        });
      },
      launchedFor: function(id, r) {
        if (r && r._ln) return r._ln;
        return this.launched.filter(function(n) { return n.hub_id === id; })[0] || null;
      },
      // With the token, the nodes the launcher knows are drawn too, as on the hub page.
      netRows: function() {
        var rows = this.rows.slice(), listed = this.rows;
        if (!this.admin) return rows;
        this.launched.forEach(function(n) {
          if (n.hub_id && listed.some(function(r) { return r.id === n.hub_id; })) return;
          rows.push({id: n.name, url: n.url, status: n.state === 'exited' || n.state === 'failed' ? 'down' : 'unknown',
            profile: n.profile, description: n.description || '', implementation: '', version: '', provides: [], _ln: n});
        });
        return rows;
      },
      look: function(r) {
        if (r.browser) return '';
        var n = this.launchedFor(r.id, r);
        if (!n) return '';
        if (!n.described) return 'orphan';
        return n.running && r.status === 'up' ? '' : 'planned';
      },
      statusOf: function(r, look, st) {
        if (!look) return st;
        var n = this.launchedFor(r.id, r), lst = (LAUNCH_STATE[n.state] || {label: n.state}).label;
        return {v: st.v, label: look === 'orphan' ? st.label + ' (no longer described)' : r._ln ? lst : st.label + ' (' + lst + ')'};
      },
      cardFor: function(point) {
        var r = point.r, Net = root.LocalWebNetwork;
        if (r.browser) {
          return {key: point.key, title: r.home ? 'The browser node' : 'A browser page', status: r.quiet ? 'quiet' : 'talking',
            color: 'var(--link)', url: r.url, description: r.home ? 'SWI-Prolog in WebAssembly, in this tab: the terminal runs on it. ' +
              'Nothing can connect to it; its queries, spawns and messages go out to the nodes.' : r.description,
            node: false, provides: '', studio: '', launched: null, facts: ''};
        }
        var look = this.look(r), st = this.statusOf(r, look, Net.STATUS[r.status] || Net.STATUS.unknown);
        var n = this.launchedFor(r.id, r);
        var provides = (r.provides || []).slice().sort();
        return {key: point.key, title: point.hub ? r.id + ' · the local hub' : r.id, status: st.label, color: 'var(' + st.v + ')',
          url: r.url, description: r.description || '', node: true,
          facts: [r.profile ? String(r.profile).toUpperCase() : '', r.auth, [r.implementation, r.version].filter(Boolean).join(' ')]
            .filter(Boolean).join(' · '),
          provides: provides.length > 12 ? provides.slice(0, 12).join(', ') + ' and ' + (provides.length - 12) + ' more' : provides.join(', '),
          studio: r.url ? r.url + '/studio' : '', launched: this.admin ? n : null, name: n ? n.name : r.id};
      },
      say: function(text, bad) { this.result = text; this.bad = !!bad; if (text) this.$emit('message', text); },
      insertAddress: function() {
        if (this.card) this.$emit('insert', "'" + this.card.url + "'");
      },
      openShared: function() {
        if (this.card) this.$emit('open-shared', {label: this.card.name, url: this.card.url + '/', credentials: 'omit'});
      },
      newNode: function() {
        var self = this, admin = root.WPStudio.localWebAdmin;
        if (this.busy) return;
        this.busy = true;
        this.say('Starting a new node…');
        admin.request('create', {}).then(function(answer) {
          self.busy = false;
          if (answer && answer.answer === 'starting') {
            self.say('Starting ' + answer.name + ' on port ' + answer.port + '.');
            self.selectedKey = 'node:' + answer.name;
            self.$emit('launched', answer);
          } else self.say(admin.reason(answer || {reason: 'no answer'}), true);
          self.refresh();
        });
      },
      act: function(action) {
        var self = this, admin = root.WPStudio.localWebAdmin, name = this.card && this.card.launched && this.card.launched.name;
        if (!name || this.busy) return;
        this.busy = true;
        admin.request(action, {name: name}).then(function(answer) {
          self.busy = false;
          if (answer && answer.answer === 'refused') self.say(admin.reason(answer), true);
          else self.say({stop: 'Stopping ', start: 'Starting ', restart: 'Restarting '}[action] + name + '.');
          self.refresh();
        });
      },
      showLog: function() {
        var self = this, admin = root.WPStudio.localWebAdmin, name = this.card && this.card.launched && this.card.launched.name;
        if (!name) return;
        if (this.logName === name) { this.log = ''; this.logName = ''; return; }
        admin.request('log', {name: name}).then(function(answer) {
          if (answer && answer.answer === 'log') {
            self.logName = name;
            self.log = answer.log || '(the log is empty)';
          } else self.say(admin.reason(answer || {reason: 'no answer'}), true);
        });
      },
      close: function() { this.selectedKey = ''; }
    },
    template: '\
<div class="wps-network">\
  <div class="wps-network-bar">\
    <span class="wps-network-summary" id="network-summary">{{ summary }}</span>\
    <button v-if="admin" type="button" class="primary" id="network-new-node" :disabled="busy" @click="newNode"\
      title="Start a node on this machine with the next free name and port, and the ACTOR profile">New node</button>\
    <a :href="hubPage" target="_blank" rel="noopener" class="wps-network-hub" title="The hub page: the register, and the description of the local web">Hub page</a>\
  </div>\
  <div class="wps-network-stage" ref="stage">\
    <svg ref="svg" id="studio-network" class="lwn-net" role="group" aria-label="The local nodes, round the hub" hidden></svg>\
    <svg ref="traffic" id="studio-net-traffic" class="lwn-traffic" aria-hidden="true" hidden></svg>\
    <div ref="count" class="lwn-count" id="studio-net-count" aria-live="off" hidden></div>\
  </div>\
  <div class="wps-network-key" aria-hidden="true"><span><i class="up"></i>node (colour = status)</span>\
    <span><i class="spoke"></i>listed by the hub</span><span><i class="talk"></i>talking: violet out, green back</span></div>\
  <p class="wps-network-hint" v-if="!card">Choose a node for what the hub knows of it.</p>\
  <section class="wps-network-card" id="network-card" v-if="card" :aria-label="card.title">\
    <div class="wps-network-card-head"><b>{{ card.title }}</b>\
      <span class="wps-network-status" :style="{color: card.color}">{{ card.status }}</span>\
      <button type="button" class="wps-network-close" aria-label="Close" @click="close">✕</button></div>\
    <div class="wps-network-addr">{{ card.url }}</div>\
    <div class="wps-network-facts" v-if="card.facts">{{ card.facts }}</div>\
    <p v-if="card.description">{{ card.description }}</p>\
    <p v-if="card.provides" class="wps-network-provides">Provides <code>{{ card.provides }}</code></p>\
    <div class="wps-network-actions">\
      <button v-if="card.node" type="button" id="network-insert" @click="insertAddress"\
        title="Put this node\'s address at the terminal\'s cursor, for rpc/2 or a node/1 option">Insert address</button>\
      <button v-if="canOpenShared" type="button" id="network-shared" @click="openShared"\
        title="Open this node\'s shared database in the shared database pane">Shared database</button>\
      <a v-if="card.studio" :href="card.studio" target="_blank" rel="noopener" class="wps-network-link">Studio</a>\
      <button v-if="running" type="button" id="network-stop" :disabled="busy" @click="act(\'stop\')">Stop</button>\
      <button v-if="canAct" v-show="!running" type="button" id="network-start" :disabled="busy" @click="act(\'start\')">Start</button>\
      <button v-if="described" type="button" id="network-restart" :disabled="busy" @click="act(\'restart\')">Restart</button>\
      <button v-if="canAct" type="button" id="network-log" @click="showLog">{{ log ? \'Hide log\' : \'Log\' }}</button>\
    </div>\
    <pre v-if="log" class="wps-network-log" id="network-log-text">{{ log }}</pre>\
  </section>\
  <p class="wps-network-result" :class="{\'wps-network-bad\': bad}" aria-live="polite" v-if="result">{{ result }}</p>\
</div>'
  };
}(typeof window !== 'undefined' ? window : this));
