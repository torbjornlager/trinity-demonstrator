/* Web Prolog Studio: public discovery and the local Prolog Web in a side tab (docs/LOCAL_WEB_PLAN.md
   §11.6, slice 6; §11.10).

   Public pages read the N0 register only while the panel is open. They do
   not subscribe to hub traffic. They draw this tab’s terminal protocol,
   its opted-in native session actors or its browser actors.

   On a page whose node belongs to a local Prolog Web (TrinityHost.localWebHub),
   the Network tab lists the local hub's nodes, each with its port, name,
   profile and status, and draws their messages as a sequence diagram
   (local-web-sequence.js). Choosing a node shows a card with what the hub
   knows of it, and actions: insert its address at the terminal's cursor, open
   its shared database in the shared database pane (on the browser node), and
   open its Studio. Opened with the launcher's admin token, the tab also starts
   a new node in one click, and stops, starts, restarts a node and shows its log.

   The hub is asked with queries, as the hub page asks it: discovery is a
   query against the hub's stateless API. Find nodes (slice 7) shows it: its
   filters build a goal, the nodes that match it are marked in the list, and
   Run in terminal runs it there as an rpc/2 to the hub, so the answers are
   ordinary bindings a user can go on with.

   On the browser node, the diagram also draws the page's own actors, which
   swi-wasm-node reports in the page (local-web-actor-events.js), with no
   round trip through the hub. */
(function(root) {
  'use strict';

  var DIRECTORY = 'node_directory_row(Id,Status,Profile,Auth,_,_,Url,Implementation,Version,Description)';
  var PROVIDES = 'node_provides(Id,Predicate)';
  var SERVICES = 'node_service(Id,Service)';
  var PROFILES = ['relation', 'isobase', 'isotope', 'actor'];

  // Public entries can be nominated by third parties. Only link to Studio
  // on the four origins where we serve it. Never contact a listed node here.
  function publicOrigin(value) {
    try {
      var u = new URL(value);
      if (u.protocol === 'https:' && !u.username && !u.password && u.pathname === '/' && !u.search && !u.hash) return u.origin;
    } catch (e) {}
    return '';
  }

  var LAUNCH_STATE = {
    running: {v: '--up', label: 'running'},
    starting: {v: '--maint', label: 'starting…'},
    stopping: {v: '--maint', label: 'stopping…'},
    stopped: {v: '--unknown', label: 'stopped'},
    exited: {v: '--down', label: 'exited'},
    failed: {v: '--down', label: 'could not start'},
    not_listed: {v: '--unreach', label: 'running, not listed'}
  };

  // A node's status, as the hub page shows it.
  var STATUS = {
    up:          {v: '--up',      label: 'up'},
    unreachable: {v: '--unreach', label: 'unreachable'},
    maintenance: {v: '--maint',   label: 'maintenance'},
    unknown:     {v: '--unknown', label: 'status unknown'},
    down:        {v: '--down',    label: 'down'}
  };
  function origin(url) { try { return new URL(url).origin; } catch (e) { return String(url || '').replace(/\/+$/, ''); } }
  function port(url) {
    try { var u = new URL(url); return u.port || (u.protocol === 'https:' ? '443' : u.protocol === 'http:' ? '80' : ''); } catch (e) { return ''; }
  }

  // The groups of messages the sequence diagram hides, as the reader last chose.
  function storedHidden() {
    try {
      var v = JSON.parse(root.localStorage.getItem('wps.networkSeqHidden') || '[]');
      return Array.isArray(v) ? v.filter(function(g) { return g === 'handshake' || g === 'io'; }) : [];
    } catch (e) { return []; }
  }

  // What the sequence diagram's lifelines are, nodes or actors, as the reader last chose.
  function storedMode() {
    try { return root.localStorage.getItem('wps.networkSeqMode') === 'nodes' ? 'nodes' : 'actors'; } catch (e) { return 'actors'; }
  }

  function unq(s) {
    if (s == null) return '';
    s = String(s);
    if (s.length >= 2 && (s[0] === '"' || s[0] === "'") && s[s.length - 1] === s[0]) s = s.slice(1, -1).replace(/\\(.)/g, '$1');
    return s;
  }

  function prologAtom(v) {
    return "'" + String(v).replace(/\\/g, '\\\\').replace(/'/g, "''").replace(/\n/g, '\\n') + "'";
  }

  // The filters as a conjunction of the hub's relations, as the hub page builds it.
  function filterGoal(f) {
    var conj = [];
    if (f.profile) conj.push('node_profile_at_least(Id, ' + f.profile + ')');
    if (f.status) conj.push('node_status(Id, ' + f.status + ')');
    if (f.provides) conj.push(f.provides.indexOf('/') >= 0 ? 'node_provides(Id, ' + prologAtom(f.provides) + ')'
      : 'node_service(Id, ' + prologAtom(f.provides) + ')');
    return conj;
  }

  function callJSON(hub, goal) {
    var qs = new URLSearchParams({goal: '(' + goal + ')', template: '(' + goal + ')', format: 'json', offset: '0', limit: '2000'});
    return root.fetch(hub + '/call?' + qs.toString(), {credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(10000), headers: {Accept: 'application/json'}})
      .then(function(response) { return response.ok ? response.json() : null; })
      .then(function(json) {
        if (json && json.type === 'failure') return [];   // no solutions
        return json && json.type === 'success' && !json.more && Array.isArray(json.data) &&
          json.data.every(function(row) { return row && typeof row.Id === 'string'; }) ? json.data : null;
      })
      .catch(function() { return null; });
  }

  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.components.WpLocalNetwork = {
    name: 'WpLocalNetwork',
    props: {
      hub: {type: String, required: true},
      local: {type: Boolean, default: false},
      visible: {type: Boolean, default: false},
      admin: {type: Boolean, default: false},   // opened with the launcher's admin token
      sessionActors: {type: Boolean, default: false},
      browserNode: {type: Boolean, default: false}   // this Studio runs on the browser node, whichever node served it
    },
    // insert: text for the terminal's cursor. open-shared: {label, url, credentials} for the
    // shared database pane. message: a line for the status line. launched: a node was started.
    // query: a goal to run in the terminal.
    emits: ['find-pid', 'insert', 'open-shared', 'message', 'launched', 'query'],
    data: function() {
      return {rows: [], launched: [], answered: false, offline: false, selectedKey: '', tick: 0,
        loading: false, busy: false, result: '', bad: false, log: '', logName: '',
        profile: '', status: '', provides: '', matches: null, matchError: false,
        seqHidden: storedHidden().filter(g => this.local || g === 'io'), seqMode: this.local ? storedMode() : (this.browserNode || this.sessionActors ? 'actors' : 'nodes'),
        findOpen: this.local ? storedMode() !== 'actors' : !(this.browserNode || this.sessionActors)};
    },
    computed: {
      localAdmin: function() { return this.local && this.admin; },
      filtering: function() { return filterGoal(this.filters).length > 0; },
      filters: function() { return {profile: this.profile, status: this.status, provides: this.provides.trim()}; },
      // What Run in terminal runs: the filters and each node's address, asked of the hub.
      query: function() {
        var conj = filterGoal(this.filters).concat(['node_url(Id, Url)']);
        return 'rpc(' + prologAtom(this.hub) + ', (' + conj.join(', ') + ')).';
      },
      provided: function() {
        var all = Object.create(null);
        this.rows.forEach(function(r) { (r.provides || []).concat(r.services || []).forEach(function(p) { all[p] = true; }); });
        return Object.keys(all).sort();
      },
      matchText: function() {
        if (!this.filtering) return 'No filter: every node the hub lists.';
        if (this.matchError || (this.offline && !this.rows.length)) return 'The hub could not answer this filter.';
        if (!this.matches) return 'Asking the hub…';
        return this.matches.length ? this.matches.length + (this.matches.length === 1 ? ' node matches: ' : ' nodes match: ') +
          this.matches.join(', ') : 'No node matches.';
      },
      summary: function() {
        if (!this.local) {
          if (!this.answered) return 'Asking N0…';
          if (this.offline) return this.rows.length ? 'N0 unavailable · showing last results' : 'N0 unavailable · retrying';
          return 'N0 · ' + this.rows.filter(function(r) { return r.status === 'up'; }).length + ' of ' + this.rows.length + ' nodes up';
        }
        var nodes = this.rows.filter(function(r) { return r.id !== 'n0'; });
        var up = nodes.filter(function(r) { return r.status === 'up'; }).length;
        if (!this.answered) return 'Asking the local hub…';
        if (this.offline) return 'The local hub does not answer.';
        return nodes.length + (nodes.length === 1 ? ' node' : ' nodes') + ' on this machine, ' + up + ' up';
      },
      // The nodes as listed: the hub first, then by port; each with how it looks and its status.
      nodes: function() {
        this.tick;   // recomputed when the rows or the launcher's answer change
        var self = this, lit = this.filtering && this.matches ? this.matches : null;
        return this.netRows().map(function(r) {
          var look = self.look(r), st = self.statusOf(r, look, STATUS[r.status] || STATUS.unknown);
          var prof = r.profile && r.profile !== 'unknown' ? String(r.profile).toUpperCase() : '';
          var name = r.id === 'n0' ? r.id + ' · hub' : r.id;
          return {key: 'node:' + r.id, r: r, hub: r.id === 'n0', name: name, port: self.local ? port(r.url) : '', profile: prof,
            status: st.label, color: 'var(' + st.v + ')', look: look,
            mark: !lit ? '' : lit.indexOf(r.id) >= 0 ? 'match' : 'dim',
            label: [r.id, st.label, prof].filter(Boolean).join(', '), address: r.url || null};
        }).sort(function(a, b) { return (b.hub - a.hub) || (+a.port || 0) - (+b.port || 0) || (a.r.id < b.r.id ? -1 : 1); });
      },
      card: function() {
        var key = this.selectedKey;
        var node = key ? this.nodes.filter(function(n) { return n.key === key; })[0] : null;
        return node ? this.cardFor(node) : null;
      },
      canOpenShared: function() { return !!this.card && this.card.node && this.browserNode && this.local; },
      canAct: function() { return !!this.card && !!this.card.launched; },
      running: function() { return this.canAct && this.card.launched.running; },
      described: function() { return this.canAct && this.card.launched.described; }
    },
    watch: {
      visible: function(now) {
        var self = this;
        if (!now) { if (!this.local) root.clearTimeout(this.timer); return; }
        this.refresh();
        this.$nextTick(function() { if (self.seq) self.seq.redraw(); });
      },
      selectedKey: function() { this.log = ''; this.logName = ''; },
      filters: function() { this.findMatches(); },
      rows: function() { if (this.seq) this.seq.redraw(); },
      seqHidden: function(v) {
        try { root.localStorage.setItem('wps.networkSeqHidden', JSON.stringify(v)); } catch (e) {}
        if (this.seq) this.seq.hide(v);
      },
      seqMode: function(v) {
        this.findOpen = v !== 'actors';
        if (this.local) {
          try { root.localStorage.setItem('wps.networkSeqMode', v); } catch (e) {}
        }
        if (this.seq) this.seq.mode(v);
      },
      sessionActors: function(enabled) {
        if (this.local || this.browserNode) return;
        if (enabled) this.seqMode = 'actors';
        else {
          this.clearSequence();
          this.seqMode = 'nodes';
        }
      },
      // The browser node's actors are this page's: they are drawn while the Studio runs on it.
      browserNode: function(browser) {
        if (!this.local) {
          this.clearSequence();
          this.seqMode = browser || this.sessionActors ? 'actors' : 'nodes';
        }
        this.listenActors();
      }
    },
    mounted: function() {
      var self = this;
      var Seq = root.LocalWebSequence;
      if (Seq) {
        this.seq = root.Vue.markRaw(Seq.create({
          box: this.$refs.stage,
          separateActors: !this.local,
          findPid: function(pid) { self.$emit('find-pid', pid); },
          label: function(ep) { return self.endpointLabel(ep); },
          empty: function() { return self.seqMode === 'actors' ? '' : self.local ? 'No node traffic.' : 'Run a query in the terminal to see requests and replies from this tab.'; },
          showActors: function() {
            self.seqMode = 'actors';
            self.$nextTick(() => self.$el.querySelector('#network-seq-actors')?.focus());
          },
          hidden: this.seqHidden,
          mode: this.seqMode,
          // The hub's own actors answer the pages' queries: they start folded into its lifeline.
          foldFirst: function(ep) { return self.rows.some(function(r) { return r.id === 'n0' && r.url && origin(r.url) === ep; }); },
          url: this.local ? this.hub + '/local-web/traffic' : '', actorHint: true,
          active: function() { return self.visible; }
        }));
      }
      this.listenActors();
      this.refresh();
    },
    beforeUnmount: function() {
      this.gone = true;
      root.clearTimeout(this.timer);
      root.clearTimeout(this.findTimer);
      if (this.unlistenActors) this.unlistenActors();
      if (this.seq) this.seq.stop();
    },
    methods: {
      recordActor: function(address, event) {
        if (!this.seq || !this.sessionActors || !address) return;
        if (!event) { this.clearSequence(); return; }
        var node = origin(address), kind = event.kind, text = event.text;
        if (!/^[0-9]+$/.test(event.from) || !/^[0-9]+$/.test(event.to)) return;
        // The reply and the remote exit can arrive on different sockets.
        // Align the nodes' timestamps to this page's clock for sorting.
        var now = Date.now(), time = now;
        if (Number.isFinite(event.time)) {
          if (this.actorRoot !== event.session) this.clockOffset = now - event.time * 1000;
          time = event.time * 1000 + this.clockOffset;
        }
        var from = event.from_node ? origin(event.from_node) : node;
        var to = event.to_node ? origin(event.to_node) : node;
        if (kind === 'send' && root.LocalWebActorEvents) text = root.LocalWebActorEvents.short(text);
        var item = {t: time, layer: 'actor', kind: kind, from: from, to: to,
          fromActor: event.from + '@' + from, toActor: event.to + '@' + to, what: text};
        if (kind === 'spawn' || kind === 'registered') item.name = text;
        if (kind === 'spawn' || kind === 'down' || kind === 'exit') item.what = kind + '(' + text + ')';
        if (!this.actorRoot || this.actorRoot !== event.session) {
          this.actorRoot = event.session;
          this.seq.add([{t: item.t, layer: 'actor', kind: 'registered', name: 'toplevel',
            from: node, to: node, fromActor: event.session + '@' + node}]);
        }
        this.seq.add([item]);
      },
      // Preserve the writer's node even when a peer relays its output.
      // Only display printed output, never input or query answers.
      recordIO: function(node, pid, kind, reply, output) {
        var match = /^(\d+)(?:@'([^']+)')?$/.exec(String(pid));
        if (!match) return;
        var writer = match[2] ? origin(match[2]) : node;
        if (!/^https?:\/\//.test(writer)) return;
        var terminal = 'studio:' + root.location.origin;
        var label = typeof output === 'string' ? output.trim().replace(/\s+/g, ' ') : '';
        if (label.length > 160) label = label.slice(0, 159) + '…';
        var item = {t: Date.now(), layer: 'actor', kind: kind, what: label || kind,
          from: reply ? terminal : writer, to: reply ? writer : terminal};
        item[reply ? 'toActor' : 'fromActor'] = match[1] + '@' + writer;
        this.seq.add([item]);
      },
      // Node arrows use protocol labels only. Never retain query text,
      // source, credentials, answers or prompt input in sequence history.
      recordBrowserTransport: function(transport, direction) {
        if (!this.seq || !this.browserNode || this.local) return;
        var op = transport.operation, outgoing = direction === 'request';
        if (!outgoing && direction !== 'response') return;
        if (typeof op !== 'string' || !/^[a-z_]{1,48}$/.test(op)) return;
        var worker = 'browser:' + root.location.origin;
        var start = transport.origin ? worker : 'studio:' + root.location.origin;
        var end = transport.origin ? origin(transport.origin) : worker;
        if (transport.ioPid && (op === 'io_request' || op === 'browser_io_reply')) {
          this.recordIO(end, transport.ioPid, op, outgoing, transport.output);
        }
        this.seq.add([{t: Date.now(), kind: op, what: op,
          from: outgoing ? start : end, to: outgoing ? end : start}]);
      },
      recordTransport: function(address, scope, direction, message) {
        if (!this.seq || this.local || this.browserNode || !address) return;
        if (scope !== 'ws' && scope !== 'http' && scope !== 'isotope') return;
        if (direction !== 'request' && direction !== 'response') return;
        var outgoing = direction === 'request', op;
        if (scope !== 'ws' && outgoing) {
          var match = /^(GET|POST) (?:https?:\/\/[^/ ]+)?\/([a-z_]+)(?:[? ]|$)/.exec(message);
          if (match) op = match[1] + ' /' + match[2];
        } else {
          try {
            var frame = JSON.parse(message);
            var name = outgoing ? frame.command : frame.type;
            if (this.sessionActors && scope === 'ws' &&
                (outgoing ? name === 'toplevel_respond' : name === 'output' || name === 'prompt')) {
              var printed = name === 'output' && !outgoing && frame.kind !== 'timing'
                ? frame.stdout ?? root.WPClient.outputFormat.renderOutputData(frame.data) : '';
              this.recordIO(origin(address), frame.pid, name, outgoing, printed);
            }
            if (typeof name === 'string' && /^[a-z_]{1,48}$/.test(name)) op = name;
          } catch (e) { /* An unrecognised frame gets a direction label. */ }
        }
        var page = 'browser:' + root.location.origin, node = origin(address);
        this.seq.add([{t: Date.now(), kind: op || direction, what: op || direction,
          from: outgoing ? page : node, to: outgoing ? node : page}]);
      },
      listenActors: function() {
        var seq = this.seq, Events = root.LocalWebActorEvents;
        if (this.unlistenActors) { this.unlistenActors(); this.unlistenActors = null; }
        if (this.browserNode && seq && Events) {
          this.unlistenActors = Events.listen(root.SwiWasmNode, root.location.origin, function(list) { seq.add(list); });
        }
      },
      // The hub's rows, and the launcher's nodes when the token is here.
      refresh: function() {
        if (!this.hub || (!this.local && (!this.visible || this.loading))) return;
        var self = this;
        root.clearTimeout(this.timer);
        if (!this.local && root.document.hidden) {
          this.timer = root.setTimeout(function() { self.refresh(); }, 30000);
          return;
        }
        var asked = [callJSON(this.hub, DIRECTORY), callJSON(this.hub, PROVIDES)];
        if (!this.local) { this.loading = true; asked.push(callJSON(this.hub, SERVICES)); }
        if (this.localAdmin) asked.push(root.WPStudio.localWebAdmin.request('status'));
        return Promise.all(asked).then(function(answers) {
          self.loading = false;
          var directory = answers[0], provides = answers[1], status = self.local ? answers[2] : null;
          var services = self.local ? [] : answers[2];
          if (!self.local && (!provides || !services)) directory = null;
          self.answered = true;
          self.offline = !directory;
          if (directory) {
            var byId = Object.create(null);
            self.rows = directory.map(function(d) {
              var row = {id: unq(d.Id), status: unq(d.Status) || 'down', profile: unq(d.Profile), auth: unq(d.Auth),
                url: unq(d.Url).replace(/\/$/, ''), implementation: unq(d.Implementation), version: unq(d.Version),
                description: unq(d.Description), provides: [], services: []};
              if (!self.local) row.url = publicOrigin(row.url);
              byId[row.id] = row;
              return row;
            });
            (provides || []).forEach(function(d) { var r = byId[unq(d.Id)]; if (r) r.provides.push(unq(d.Predicate)); });
            services.forEach(function(d) { var r = byId[unq(d.Id)]; if (r) r.services.push(unq(d.Service)); });
            if (!self.local) self.findMatches();
          }
          if (status && Array.isArray(status.nodes)) self.launched = status.nodes;
          self.tick++;
        }).then(function() {
          if (self.gone || (!self.local && !self.visible)) return;
          self.timer = root.setTimeout(function() { self.refresh(); }, self.local ? (self.visible ? 3000 : 15000) : 30000);
        });
      },
      launchedFor: function(id, r) {
        if (r && r._ln) return r._ln;
        return this.launched.filter(function(n) { return n.hub_id === id; })[0] || null;
      },
      // With the token, the nodes the launcher knows are listed too, as the hub page draws them.
      netRows: function() {
        var rows = this.rows.slice(), listed = this.rows;
        if (!this.localAdmin) return rows;
        this.launched.forEach(function(n) {
          if (n.hub_id && listed.some(function(r) { return r.id === n.hub_id; })) return;
          rows.push({id: n.name, url: n.url, status: n.state === 'exited' || n.state === 'failed' ? 'down' : 'unknown',
            profile: n.profile, description: n.description || '', implementation: '', version: '', provides: [], _ln: n});
        });
        return rows;
      },
      look: function(r) {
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
      cardFor: function(node) {
        var r = node.r, n = this.launchedFor(r.id, r);
        var provides = (r.provides || []).slice().sort();
        return {key: node.key, title: node.hub ? r.id + (this.local ? ' · the local hub' : ' · Discovery Hub') : r.id, status: node.status, color: node.color,
          url: r.url, description: r.description || '', node: true,
          facts: [r.profile ? String(r.profile).toUpperCase() : '', r.auth, [r.implementation, r.version].filter(Boolean).join(' ')]
            .filter(Boolean).join(' · '),
          services: (r.services || []).join(', '), predicateCount: provides.length,
          provides: this.local && provides.length > 12 ? provides.slice(0, 12).join(', ') + ' and ' + (provides.length - 12) + ' more' : provides.join(', '),
          studio: r.url && (this.local || /^https:\/\/n[1-4]\.elfenbenstornet\.se$/.test(r.url)) ? r.url + '/studio' : '',
          launched: this.localAdmin ? n : null, name: n ? n.name : r.id};
      },
      say: function(text, bad) { this.result = text; this.bad = !!bad; if (text) this.$emit('message', text); },
      insertAddress: function() {
        if (this.card && this.card.url) this.$emit('insert', prologAtom(this.card.url));
      },
      openShared: function() {
        if (this.canOpenShared) this.$emit('open-shared', {label: this.card.name, url: this.card.url + '/', credentials: 'omit'});
      },
      newNode: function() {
        var self = this, admin = root.WPStudio.localWebAdmin;
        if (!this.localAdmin || this.busy) return;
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
      choose: function(node) { this.selectedKey = this.selectedKey === node.key ? '' : node.key; },
      close: function() { this.selectedKey = ''; },
      // The nodes the filters match, asked of the hub, marked in the list.
      findMatches: function() {
        var self = this, conj = filterGoal(this.filters), asked;
        root.clearTimeout(this.findTimer);
        this.findAsked = null;
        this.matches = null; this.matchError = false;
        if (!conj.length) return;
        // Match the N0 register locally. Never send partial search text.
        if (!this.local) {
          var f = this.filters;
          if (!this.answered || (this.offline && !this.rows.length)) return;
          this.matches = this.rows.filter(function(r) {
            return (!f.profile || PROFILES.indexOf(r.profile) >= PROFILES.indexOf(f.profile)) &&
              (!f.status || r.status === f.status) &&
              (!f.provides || r.provides.includes(f.provides) || r.services.includes(f.provides));
          }).map(function(r) { return r.id; });
          return;
        }
        this.findTimer = root.setTimeout(function() {
          asked = self.findAsked = conj.join(', ');
          callJSON(self.hub, asked).then(function(rows) {
            if (asked !== self.findAsked) return;   // the filters changed meanwhile
            self.matchError = !rows;
            self.matches = rows ? rows.map(function(d) { return unq(d.Id); })
              .filter(function(id, i, all) { return all.indexOf(id) === i; }) : [];
          });
        }, 250);
      },
      // Public node names remain stable even when discovery is offline.
      endpointLabel: function(ep) {
        if (ep.indexOf('studio:') === 0 || (!this.local && !this.browserNode && ep.indexOf('browser:') === 0)) return {main: 'Studio', sub: 'this tab'};
        if (!this.local && ep.indexOf('browser:') === 0) return {main: 'SWI-WASM', sub: 'browser'};
        var known = root.LocalWebActorEvents && root.LocalWebActorEvents.publicNode(ep);
        if (known) return {main: known, sub: this.seqMode === 'actors' ? '' : 'node'};
        var pt = port(ep.replace(/^browser:/, ''));
        if (ep.indexOf('browser:') === 0) return {main: 'browser node', sub: pt ? 'page on :' + pt : ''};
        var r = this.rows.filter(function(r) { return r.url && origin(r.url) === ep; })[0];
        if (!r && !this.local && /^https?:\/\/(localhost|127\.0\.0\.1):\d+$/.test(ep)) return {main: ':' + pt, sub: 'node'};
        if (!this.local) return {main: r ? r.id.toUpperCase() : ep, sub: 'node'};
        return {main: pt ? ':' + pt : ep, sub: r ? (r.id === 'n0' ? 'hub' : r.id) : ''};
      },
      clearSequence: function() { this.actorRoot = null; if (this.seq) this.seq.clear(); },
      seqShows: function(group) { return this.seqHidden.indexOf(group) < 0; },
      toggleSeqGroup: function(group) {
        this.seqHidden = this.seqShows(group) ? this.seqHidden.concat([group]) :
          this.seqHidden.filter(function(g) { return g !== group; });
      },
      clearFilters: function() { this.profile = ''; this.status = ''; this.provides = ''; },
      runQuery: function() { this.$emit('query', this.query); }
    },
    template: '\
<div class="wps-network" :class="{publicNetwork: !local}">\
  <template v-if="hub">\
  <div class="wps-network-bar">\
    <span class="wps-network-summary" id="network-summary">{{ summary }}</span>\
    <button v-if="localAdmin" type="button" class="primary" id="network-new-node" :disabled="busy" @click="newNode"\
      title="Start a node on this machine with the next free name and port, and the ACTOR profile">New node</button>\
  </div>\
  <ul class="wps-network-nodes" id="network-nodes" aria-label="Nodes">\
    <li v-for="n in nodes" :key="n.key">\
      <button type="button" class="wps-network-node" :class="[n.look, n.mark, {sel: n.key === selectedKey, hub: n.hub}]"\
        :data-key="n.key" :aria-label="n.label" :aria-description="n.address" :title="n.address" :aria-pressed="n.key === selectedKey ? \'true\' : \'false\'" :style="{\'--c\': n.color}" @click="choose(n)">\
        <i aria-hidden="true"></i><span v-if="local" class="port">{{ n.port ? \':\' + n.port : \'\' }}</span><span class="name">{{ n.name }}</span>\
        <span class="prof">{{ n.profile }}</span><span class="st">{{ n.status }}</span></button></li>\
    <li v-if="!nodes.length" class="wps-network-none">{{ answered && !offline ? \'No nodes listed.\' : offline ? \'The hub does not answer.\' : \'Asking the hub…\' }}</li>\
  </ul>\
  <section class="wps-network-card" id="network-card" v-if="card" :aria-label="card.title">\
    <div class="wps-network-card-head"><b>{{ card.title }}</b>\
      <span class="wps-network-status" :style="{color: card.color}">{{ card.status }}</span>\
      <button type="button" class="wps-network-close" aria-label="Close" @click="close">✕</button></div>\
    <div class="wps-network-addr">{{ card.url }}</div>\
    <div class="wps-network-facts" v-if="card.facts">{{ card.facts }}</div>\
    <p v-if="card.description">{{ card.description }}</p>\
    <p v-if="card.services">Services <code>{{ card.services }}</code></p>\
    <details v-if="!local && card.provides" :key="card.key" class="wps-network-provides">\
      <summary>Predicates ({{ card.predicateCount }})</summary><code>{{ card.provides }}</code>\
    </details>\
    <p v-if="local && card.provides" class="wps-network-provides">Provides <code>{{ card.provides }}</code></p>\
    <div class="wps-network-actions">\
      <button v-if="card.url" type="button" id="network-insert" @click="insertAddress"\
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
  </template>\
  <div class="wps-network-viewbar" role="group" aria-label="Messages">\
    <b class="wps-network-messages">{{ local ? \'Messages\' : browserNode ? \'Browser messages\' : sessionActors ? \'This session\' : \'Terminal messages · this tab\' }}</b>\
    <span v-if="local || browserNode || sessionActors" class="wps-network-show">\
    \
    <span class="wps-network-views" role="group" aria-label="Lifelines">\
      <button type="button" id="network-seq-nodes" :aria-pressed="seqMode === \'nodes\' ? \'true\' : \'false\'" @click="seqMode = \'nodes\'"\
        title="A lifeline for each node and browser page, with what crosses between them">Nodes</button>\
      <button type="button" id="network-seq-actors" :aria-pressed="seqMode === \'actors\' ? \'true\' : \'false\'" @click="seqMode = \'actors\'"\
        :title="local ? \'Actor messages on one node or across nodes\' : \'Messages in this session, including actors on its trusted peer\'">Actors</button>\
    </span>\
    \
    <span class="wps-network-views" role="group" aria-label="Show">\
      <button v-if="local" type="button" id="network-seq-handshake" :aria-pressed="seqShows(\'handshake\') ? \'true\' : \'false\'" @click="toggleSeqGroup(\'handshake\')"\
        title="Show or hide the handshake a browser node makes with each node it first talks to (transport_hello, transport_welcome)">Handshake</button>\
      <button type="button" id="network-seq-io" :aria-pressed="seqShows(\'io\') ? \'true\' : \'false\'" @click="toggleSeqGroup(\'io\')"\
        title="Show or hide terminal I/O arrows">I/O</button>\
    </span>\
    </span>\
    <button type="button" id="network-seq-clear" @click="clearSequence" class="ui-button" aria-label="Clear messages" title="Clear messages"><wp-icon name="eraser"></wp-icon></button>\
  </div>\
  <div class="wps-network-stage" ref="stage"></div>\
  <section v-if="hub" class="wps-network-find" aria-labelledby="network-find-title">\
    <div class="wps-network-find-head"><button type="button" id="network-find-title" :aria-expanded="String(findOpen)" aria-controls="network-search" @click="findOpen = !findOpen">Find nodes</button>\
      <button v-if="filtering" type="button" class="wps-network-clear" id="network-clear" @click="clearFilters">Clear</button></div>\
    <div id="network-search" v-show="findOpen">\
    <div class="wps-network-filters">\
      <label>Profile<select id="network-profile" v-model="profile"><option value="">any</option>\
        <option value="isobase">ISOBASE or more</option><option value="isotope">ISOTOPE or more</option><option value="actor">ACTOR</option></select></label>\
      <label>Status<select id="network-status" v-model="status"><option value="">any</option><option value="up">up</option>\
        <option value="down">down</option></select></label>\
      <label class="wide">Provides<input id="network-provides" v-model="provides" type="text" list="network-provided"\
        placeholder="a predicate, e.g. human/1, or a service" autocomplete="off" spellcheck="false"></label>\
      <datalist id="network-provided"><option v-for="p in provided" :key="p" :value="p"></option></datalist>\
    </div>\
    <pre v-if="local" class="wps-network-goal" id="network-goal">?- {{ query }}</pre>\
    <div class="wps-network-actions"><button v-if="local" type="button" class="primary" id="network-run" @click="runQuery"\
      title="Run this goal in the terminal: an rpc/2 to the hub, whose answers are the nodes and their addresses">Run in terminal</button>\
      <span class="wps-network-matches" id="network-matches" aria-live="polite">{{ matchText }}</span></div>\
    </div>\
  </section>\
</div>'
  };
}(typeof window !== 'undefined' ? window : this));
