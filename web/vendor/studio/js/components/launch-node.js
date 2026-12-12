/* Web Prolog Studio: start a node with the shared database (docs/LOCAL_WEB_PLAN.md
   §7, slice 3 of the local Prolog Web).

   On the home node of a local Prolog Web, opened with the admin token
   (/studio?token=…, a link the hub page's launcher panel gives), the browser
   node's shared database pane offers "Start a node with this database". This
   dialog then either starts a new node with the document as its shared
   database, or restarts a node the launcher already describes with it. The
   launcher keeps the document as <folder>/nodes/<name>/shared_db.pl, so a
   node's shared database stays fixed for the node's lifetime and a change is
   a restart (plan §7).

   localWebAdmin takes the token out of the address bar and keeps it for this
   tab only, as the hub page does, and sends the launcher's admin requests
   (POST /local-web/admin/<action>), which the home node accepts only from its
   own pages. */
(function(root) {
  'use strict';

  var TOKEN_KEY = 'localWebToken';

  var token = (function() {
    var t = null;
    try { t = new URLSearchParams(root.location.search).get('token'); } catch (error) { t = null; }
    try {
      if (t) {
        root.sessionStorage.setItem(TOKEN_KEY, t);
        var url = new URL(root.location.href);
        url.searchParams.delete('token');
        root.history.replaceState(root.history.state, '', url.pathname + url.search + url.hash);
      } else {
        t = root.sessionStorage.getItem(TOKEN_KEY);
      }
    } catch (error) { /* no storage: the token lasts for this page */ }
    return t || '';
  }());

  var REASONS = {
    name_taken: 'Another node here has that name.',
    bad_name: 'A name is a lower-case letter, then up to 31 lower-case letters, digits, _ or -, and not n followed by digits only.',
    bad_port: 'The port must be a number.',
    port_out_of_range: 'The port must be in the launcher\'s range.',
    port_taken: 'Another node here has that port.',
    port_in_use: 'Something on this machine already listens on that port.',
    no_free_port: 'No port in the launcher\'s range is free.',
    bad_profile: 'The profile must be ISOBASE, ISOTOPE or ACTOR.',
    bad_description: 'A description is one line of at most 160 characters.',
    shared_db_too_large: 'The shared database is too large to send.',
    bad_shared_db: 'The shared database could not be sent.',
    hub_not_running: 'The local hub is not running.',
    cannot_start: 'The process could not be started; the home node\'s console says why.',
    no_such_node: 'There is no such node here.',
    invalid_description: 'The description of the local web has errors; open the hub page to fix them.',
    bad_token: 'The admin link has expired: open the Studio again from the hub page\'s launcher panel.'
  };

  var admin = {
    // On the home node, with the token.
    available: function(host) {
      try {
        return !!token && !!host.localWebHub && new URL(host.localWebHub).origin === root.location.origin;
      } catch (error) {
        return false;
      }
    },
    request: function(action, body) {
      return root.fetch('/local-web/admin/' + action, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-Local-Web-Token': token},
        body: JSON.stringify(body || {})
      }).then(function(response) {
        return response.json().catch(function() { return {answer: 'refused', reason: 'HTTP ' + response.status}; });
      }).catch(function(error) {
        return {answer: 'refused', reason: error.message || String(error)};
      });
    },
    reason: function(answer) {
      return REASONS[answer.reason] || 'Refused: ' + answer.reason;
    }
  };

  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.localWebAdmin = admin;
  root.WPStudio.components.WpLaunchNode = {
    name: 'WpLaunchNode',
    // message: a line for the editor's status line. launched: a node was started.
    emits: ['message', 'launched'],
    data: function() {
      return {
        text: '', documentName: '', target: '', nodes: [], next: null, ports: [0, 0],
        name: '', port: '', profile: 'actor', description: '',
        busy: false, result: '', bad: false, started: null
      };
    },
    computed: {
      isNew: function() { return this.target === ''; },
      startedUrl: function() { return this.started ? this.started.url + '/studio' : ''; },
      namePlaceholder: function() { return this.next ? this.next.name : ''; },
      portPlaceholder: function() { return this.next && this.next.port ? String(this.next.port) : ''; }
    },
    beforeUnmount: function() { root.clearTimeout(this.timer); },
    methods: {
      // change: {text, name}, the shared database document.
      open: function(change) {
        var self = this;
        this.text = change.text;
        this.documentName = change.name || 'the shared database';
        this.result = ''; this.bad = false; this.started = null; this.busy = false;
        root.clearTimeout(this.timer);
        return admin.request('status').then(function(answer) {
          if (!answer || !Array.isArray(answer.nodes)) {
            self.$emit('message', admin.reason(answer || {reason: 'no answer'}));
            return;
          }
          self.nodes = answer.nodes.filter(function(node) { return node.described; });
          self.next = answer.next;
          self.ports = answer.ports;
          self.target = '';
          self.name = ''; self.port = ''; self.profile = 'actor'; self.description = '';
          if (!self.$refs.dialog.open) self.$refs.dialog.showModal();
          self.$nextTick(function() { if (self.$refs.name) self.$refs.name.focus(); });
        });
      },
      close: function() { this.$refs.dialog.close(); },
      say: function(text, bad) { this.result = text; this.bad = !!bad; },
      submit: function() {
        var self = this, body, action, was = null;
        if (this.busy) return;
        if (this.isNew) {
          action = 'create';
          body = {shared_db_text: this.text, profile: this.profile};
          if (this.name.trim()) body.name = this.name.trim();
          if (String(this.port).trim()) body.port = Number(this.port);
          if (this.description.trim()) body.description = this.description.trim();
        } else {
          action = 'update_db';
          body = {name: this.target, text: this.text};
          was = (this.nodes.filter(function(node) { return node.name === self.target; })[0] || {}).pid || null;
        }
        this.busy = true;
        this.say(this.isNew ? 'Starting a node…' : 'Restarting ' + this.target + '…');
        admin.request(action, body).then(function(answer) {
          var name;
          if (answer.answer === 'refused') {
            self.busy = false;
            self.say(admin.reason(answer), true);
            return;
          }
          name = answer.name;
          self.say((self.isNew ? 'Starting ' : 'Restarting ') + name + ' with ' + self.documentName + '…');
          self.watch(name, was, 120);
        });
      },
      // Until the hub lists the node's new process (not the one it replaces, was), or it fails.
      watch: function(name, was, tries) {
        var self = this;
        admin.request('status').then(function(answer) {
          var node = answer && Array.isArray(answer.nodes) ? answer.nodes.filter(function(n) { return n.name === name; })[0] : null;
          if (node && node.state === 'running' && node.hub_id && node.pid !== was) {
            self.busy = false;
            self.started = node;
            self.say(name + ' runs on port ' + node.port + ' with ' + self.documentName + ', and the local hub lists it.');
            self.$emit('message', 'Node ' + name + ' runs with ' + self.documentName);
            self.$emit('launched', node);
          } else if (node && (node.state === 'exited' || node.state === 'failed' || node.state === 'not_listed')) {
            self.busy = false;
            self.say(name + ': ' + node.state.replace('_', ' ') + (node.detail ? ' (' + node.detail + ')' : '') +
              '. The hub page shows its log.', true);
          } else if (tries > 0) {
            self.timer = root.setTimeout(function() { self.watch(name, was, tries - 1); }, 500);
          } else {
            self.busy = false;
            self.say(name + ' has not started yet; the hub page shows its log.', true);
          }
        });
      }
    },
    template: '\
<dialog id="launch-node" ref="dialog" aria-labelledby="launch-node-title">\
  <form id="launch-node-form" @submit.prevent="submit">\
    <h2 id="launch-node-title">Start a node with this database</h2>\
    <p class="wps-launch-lede">A node on this machine, started by the home node with <b>{{ documentName }}</b> as its shared database.\
      Its shared database stays fixed while it runs; to change it, restart the node with a new version.</p>\
    <label for="launch-node-target">Node</label>\
    <select id="launch-node-target" v-model="target" :disabled="busy">\
      <option value="">A new node</option>\
      <option v-for="node in nodes" :key="node.name" :value="node.name">Restart {{ node.name }} (port {{ node.port }}) with it</option>\
    </select>\
    <div v-if="isNew" class="wps-launch-grid">\
      <label>Name<input id="launch-node-name" ref="name" v-model="name" type="text" maxlength="32" autocomplete="off"\
        autocapitalize="off" spellcheck="false" :placeholder="namePlaceholder" :disabled="busy"></label>\
      <label>Port<input id="launch-node-port" v-model="port" type="number" :min="ports[0]" :max="ports[1]"\
        :placeholder="portPlaceholder" :disabled="busy"></label>\
      <label>Profile<select id="launch-node-profile" v-model="profile" :disabled="busy">\
        <option value="actor">ACTOR</option><option value="isotope">ISOTOPE</option><option value="isobase">ISOBASE</option></select></label>\
      <label class="wide">Description<input id="launch-node-description" v-model="description" type="text" maxlength="160"\
        autocomplete="off" :disabled="busy"></label>\
    </div>\
    <p id="launch-node-result" class="wps-launch-result" :class="{\'wps-launch-bad\': bad}" aria-live="polite">{{ result }}\
      <a v-if="started" :href="startedUrl" target="_blank" rel="noopener">Open its Studio</a></p>\
    <div><button id="launch-node-cancel" type="button" @click="close">{{ started ? \'Close\' : \'Cancel\' }}</button>\
      <button id="launch-node-go" type="submit" class="primary" :disabled="busy">{{ isNew ? \'Start the node\' : \'Restart the node\' }}</button></div>\
  </form>\
</dialog>'
  };
}(typeof window !== 'undefined' ? window : this));
