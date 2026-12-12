/* Web Prolog Studio node menu, in the header: what the node announces, and the
   demonstrator header's node links (the browser node, the Discovery Hub and
   N1 to N4, opened as their /studio pages), the node's shared database, the
   admin console for an admin, and on a static page Sign in, Sign out and
   Reconnect. On the home node of a local Prolog Web the nodes are the ones
   the local hub lists, and the menu says when it opens, so the page can
   ask the hub again. The links come from WPStudio.node.links().
   On a local Prolog Web (slice 7) each local node shows its status, port and
   profile; the menu opens the Network tab, and with the launcher's admin
   token starts a new node, or one with the shared database. */
(function(root) {
  'use strict';
  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.components.WpNodeMenu = {
    name: 'WpNodeMenu',
    props: {
      label: {type: String, required: true},
      // WPStudio.node.links(); null until the node is known.
      links: {type: Object, default: null},
      // Lines such as "Node: ACTOR", "Principal: anonymous", "Auth: OPEN".
      notes: {type: Array, default: function() { return []; }},
      admin: {type: Boolean, default: false},
      // On a local Prolog Web: the page has a Network tab; launcher: the admin token is here.
      network: {type: Boolean, default: false},
      launcher: {type: Boolean, default: false}
    },
    emits: ['sign-out', 'reconnect', 'open', 'show-network', 'new-node', 'launch-db'],
    data: function() { return {open: false}; },
    computed: {
      // Templates avoid "&&": the page's Vue build decodes entities in such attributes.
      menuOpen: function() { return this.open && !!this.links; },
      adminLink: function() { return this.admin && this.links ? this.links.admin : ''; },
      sessionControls: function() { return !!this.links && !!(this.links.signIn || this.links.signOut); }
    },
    mounted: function() {
      var self = this;
      this.onDocument = function(event) {
        if (!self.open) return;
        if (event.type === 'keydown' && event.key !== 'Escape') return;
        if (event.type !== 'keydown' && self.$el.contains(event.target)) return;
        self.open = false;
      };
      root.document.addEventListener('pointerdown', this.onDocument);
      root.document.addEventListener('keydown', this.onDocument);
    },
    beforeUnmount: function() {
      root.document.removeEventListener('pointerdown', this.onDocument);
      root.document.removeEventListener('keydown', this.onDocument);
    },
    methods: {
      toggle: function() {
        this.open = !this.open;
        if (this.open) this.$emit('open');
      },
      close: function() { this.open = false; },
      signOut: function() { this.close(); this.$emit('sign-out'); },
      reconnect: function() { this.close(); this.$emit('reconnect'); },
      emitClose: function(name) { this.close(); this.$emit(name); },
      nodeLabel: function(node) {
        return 'Open ' + node.label + ' in Web Prolog Studio' + (node.status ? ', ' + node.status : '') +
          (node.port ? ', port ' + node.port : '') + (node.profile ? ', ' + node.profile.toUpperCase() : '');
      },
      nodeFacts: function(node) {
        return [node.port ? ':' + node.port : '', node.profile ? node.profile.toUpperCase() : ''].filter(Boolean).join(' · ');
      }
    },
    template: '\
<div class="wps-node-menu">\
  <button type="button" id="node-menu" class="ui-button wps-header-link" aria-haspopup="menu" :aria-expanded="String(open)"\
    aria-controls="node-menu-list" :title="\'Node: \' + label" @click="toggle">\
    <wp-icon name="node"></wp-icon><span class="ui-button-label">{{ label }}</span></button>\
  <div v-if="menuOpen" id="node-menu-list" class="wps-menu" role="menu" aria-labelledby="node-menu">\
    <p v-for="note in notes" :key="note" class="wps-menu-note">{{ note }}</p>\
    <div class="wps-menu-title">Browser node</div>\
    <a role="menuitem" :href="links.browser.href" :aria-current="links.browser.active ? \'page\' : null"\
      @click="close">{{ links.browser.label }}</a>\
    <div class="wps-menu-title">{{ links.local ? \'Local nodes\' : \'Remote SWI nodes\' }}</div>\
    <a role="menuitem" :href="links.discoveryHub" target="_blank" rel="noopener noreferrer" @click="close">{{ links.local ? \'Local hub\' : \'Discovery Hub\' }}</a>\
    <p v-if="links.local ? !links.nodes.length : false" class="wps-menu-note">No other nodes yet</p>\
    <a v-for="node in links.nodes" :key="node.label" role="menuitem" :href="node.href" target="_blank"\
      rel="noopener noreferrer" :aria-current="node.active ? \'page\' : null" :aria-label="nodeLabel(node)"\
      @click="close"><span v-if="node.status" class="wps-menu-dot" :class="\'wps-menu-dot-\' + node.status" aria-hidden="true"></span>\
      <span class="wps-menu-node">{{ node.label }}</span><span v-if="node.status" class="wps-menu-facts">{{ nodeFacts(node) }}</span></a>\
    <template v-if="network">\
      <button type="button" role="menuitem" id="node-menu-network" @click="emitClose(\'show-network\')">Show the network</button>\
      <button v-if="launcher" type="button" role="menuitem" id="node-menu-new-node" @click="emitClose(\'new-node\')">New node</button>\
      <button v-if="launcher" type="button" role="menuitem" id="node-menu-launch-db" @click="emitClose(\'launch-db\')">Start a node with this database…</button>\
    </template>\
    <div class="wps-menu-separator" role="separator"></div>\
    <a role="menuitem" :href="links.sharedDb" target="_blank" rel="noopener noreferrer" @click="close">Shared DB</a>\
    <a v-if="adminLink" role="menuitem" :href="adminLink" @click="close">Admin console</a>\
    <template v-if="sessionControls">\
      <div class="wps-menu-separator" role="separator"></div>\
      <a v-if="links.signIn" role="menuitem" :href="links.signIn" target="_blank" rel="noopener noreferrer" @click="close">Sign in to node</a>\
      <a v-if="links.signOut" role="menuitem" :href="links.signOut" target="_blank" rel="noopener noreferrer" @click="signOut">Sign out</a>\
      <button type="button" role="menuitem" @click="reconnect">Reconnect</button>\
    </template>\
  </div>\
</div>'
  };
}(typeof window !== 'undefined' ? window : this));
