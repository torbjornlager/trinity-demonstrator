/* Web Prolog Studio: "Your first local Prolog Web", a lab in the Network tab
   (docs/LOCAL_WEB_PLAN.md §11.8, slice 8).

   Seven short steps, one at a time, below the network, so the network stays
   in view while a step runs. Each step says what it shows, gives a goal with
   the addresses of this machine's nodes, runs it in the terminal (the same
   path as Find nodes), and says what to watch in the network. The lab picks
   two ACTOR nodes that are up, alpha and beta if they are, otherwise the
   first two by port; with fewer it says how to get them. */
(function(root) {
  'use strict';

  function atom(url) { return "'" + String(url).replace(/'/g, "''") + "'"; }
  function portOf(url) { var m = /:(\d+)$/.exec(url || ''); return m ? Number(m[1]) : 0; }

  // Each step: a title, what it shows, the goal (from the two nodes and the hub),
  // and what to watch. A step that needs the admin token says how to do it without.
  var STEPS = [
    {id: 'ask', title: 'Ask a node',
      text: function(n) { return 'The terminal runs on the browser node, in this tab. rpc/2 sends a goal to another node and brings its answers back.'; },
      goal: function(n) { return 'rpc(' + atom(n.a.url) + ', X is 6*7).'; },
      watch: function(n) { return 'A violet dot from the browser node to ' + n.a.id + ', and a green one back.'; }},
    {id: 'program', title: 'Send a program with the call',
      text: function(n) { return 'A call can bring its own clauses. ' + n.a.id + ' uses them for this call only, and then forgets them. Press ; for the next answer.'; },
      goal: function(n) { return 'rpc(' + atom(n.a.url) + ', p(X), [src_list([p(a), p(b), p(c)])]).'; },
      watch: function(n) { return 'The same pair of dots: the program travels with the call.'; }},
    {id: 'hub', title: 'Ask the hub which nodes are up',
      text: function(n) { return 'The hub is a node too. Discovery is a query: its register is a set of relations. Find nodes, above, writes goals like this one.'; },
      goal: function(n) { return 'rpc(' + atom(n.hub) + ', (node_status(Id, up), node_url(Id, Url))).'; },
      watch: function(n) { return 'No dots: asking the hub is discovery, not traffic between nodes.'; }},
    {id: 'spawn', title: 'Spawn an actor on another node',
      text: function(n) { return 'An actor started on ' + n.b.id + ' from here, with its code sent along. It answers a ping with a pong.'; },
      goal: function(n) {
        return 'spawn(echo, Pid, [node(' + atom(n.b.url) + '), src_text("echo :- receive({ping(From) -> From ! pong, echo}).")]),\n' +
          '   self(Me), Pid ! ping(Me), receive({pong -> true}).';
      },
      watch: function(n) { return 'Dots both ways between the browser node and ' + n.b.id + ': the spawn, the ping, and the pong coming back.'; }},
    {id: 'relay', title: 'One node asks another',
      text: function(n) { return n.a.id + ' runs the inner rpc/2 itself: nodes talk to each other directly, not through the hub.'; },
      goal: function(n) { return 'rpc(' + atom(n.a.url) + ', rpc(' + atom(n.b.url) + ', X = hello)).'; },
      watch: function(n) { return 'A dot to ' + n.a.id + ', then a dashed link between ' + n.a.id + ' and ' + n.b.id + ' as they talk, and the answer back to you.'; }},
    {id: 'self', title: 'A node calls itself',
      text: function(n) { return 'A node may call its own address. There is no line from a node to itself, so the network draws a pulse instead.'; },
      goal: function(n) { return 'rpc(' + atom(n.a.url) + ', rpc(' + atom(n.a.url) + ', Y is 2+2)).'; },
      watch: function(n) { return 'A ring widening from ' + n.a.id + ': violet for the call, green for the answer.'; }},
    {id: 'gone', title: 'When a node goes away',
      text: function(n, admin) {
        return 'Stop ' + n.b.id + (admin ? ' (choose it in the network, then Stop in its card)' : ' on the hub page, with the admin link') +
          ', then ask it again. Start it again afterwards.';
      },
      goal: function(n) { return 'rpc(' + atom(n.b.url) + ', true).'; },
      watch: function(n) {
        return n.b.id + ' changes colour, and the call ends in an error: the browser could not reach that address, ' +
          'which the browser node reports as an error from JavaScript.';
      }}
  ];

  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.components.WpLocalLab = {
    name: 'WpLocalLab',
    props: {
      hub: {type: String, required: true},
      rows: {type: Array, default: function() { return []; }},   // the hub's rows, as the Network tab has them
      admin: {type: Boolean, default: false},
      browserNode: {type: Boolean, default: false}
    },
    emits: ['query'],
    // Open the first time; afterwards as the user left it.
    data: function() {
      var open = true;
      try { open = root.localStorage.getItem('wps.localLabOpen') !== '0'; } catch (error) { open = true; }
      return {step: 0, open: open, kept: null};
    },
    computed: {
      // The two nodes the lab uses. Once picked they are kept while the hub lists them, up or
      // not: the last step stops one of them.
      nodes: function() {
        var kept = this.kept, rows = this.rows;
        var find = function(id) { return rows.filter(function(r) { return r.id === id; })[0]; };
        if (kept && find(kept.a) && find(kept.b)) return {a: find(kept.a), b: find(kept.b), hub: this.hub};
        return this.picked;
      },
      // Two ACTOR nodes that are up: alpha and beta if they are, otherwise the first two by port.
      picked: function() {
        var hub = this.hub;
        var ok = this.rows.filter(function(r) {
          return r.id !== 'n0' && r.url && r.url !== hub && r.status === 'up' && String(r.profile).toLowerCase() === 'actor';
        }).sort(function(x, y) { return portOf(x.url) - portOf(y.url); });
        var named = function(id) { return ok.filter(function(r) { return r.id === id; })[0]; };
        var a = named('alpha') || ok[0], b = named('beta') || ok.filter(function(r) { return r !== a; })[0];
        return a && b ? {a: a, b: b, hub: hub} : null;
      },
      missing: function() {
        if (!this.browserNode) return 'The lab runs on the browser node: open the home node\'s Studio, or choose SWI-WASM in the node menu.';
        if (this.nodes) return '';
        return 'The lab needs two ACTOR nodes that are up. ' +
          (this.admin ? 'New node, above, starts one.' : 'Start them on the hub page, with the admin link.');
      },
      current: function() {
        var s = STEPS[this.step], n = this.nodes;
        return n ? {id: s.id, title: s.title, text: s.text(n, this.admin), goal: s.goal(n), watch: s.watch(n)} : null;
      },
      count: function() { return STEPS.length; },
      first: function() { return this.step === 0; },
      last: function() { return this.step === STEPS.length - 1; }
    },
    watch: {
      picked: {immediate: true, handler: function(now) {
        var kept = this.kept, rows = this.rows;
        var listed = kept && [kept.a, kept.b].every(function(id) { return rows.some(function(r) { return r.id === id; }); });
        if (now && !listed) this.kept = {a: now.a.id, b: now.b.id};
      }}
    },
    methods: {
      toggled: function(event) {
        this.open = event.target.open;
        try { root.localStorage.setItem('wps.localLabOpen', this.open ? '1' : '0'); } catch (error) { /* private mode */ }
      },
      go: function(by) { this.step = Math.max(0, Math.min(STEPS.length - 1, this.step + by)); },
      run: function() { if (this.current) this.$emit('query', this.current.goal); }
    },
    template: '\
<details class="wps-lab" id="network-lab" :open="open" @toggle="toggled">\
  <summary><b>First lab</b> <span class="wps-lab-sub">Your first local Prolog Web</span></summary>\
  <p v-if="missing" class="wps-lab-missing" id="network-lab-missing">{{ missing }}</p>\
  <div v-else-if="current" class="wps-lab-step" :data-step="current.id">\
    <div class="wps-lab-head"><span class="wps-lab-count" id="network-lab-count">Step {{ step + 1 }} of {{ count }}</span>\
      <b id="network-lab-title">{{ current.title }}</b></div>\
    <p>{{ current.text }}</p>\
    <pre class="wps-network-goal" id="network-lab-goal">?- {{ current.goal }}</pre>\
    <p class="wps-lab-watch"><b>Watch:</b> {{ current.watch }}</p>\
    <div class="wps-network-actions">\
      <button type="button" class="primary" id="network-lab-run" @click="run" title="Run this goal in the terminal">Run in terminal</button>\
      <button type="button" id="network-lab-back" :disabled="first" @click="go(-1)">Back</button>\
      <button type="button" id="network-lab-next" :disabled="last" @click="go(1)">Next</button>\
    </div>\
  </div>\
</details>'
  };
}(typeof window !== 'undefined' ? window : this));
