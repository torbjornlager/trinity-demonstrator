/* Web Prolog Studio terminal: jquery.terminal, styled with the Studio look,
   running queries on the browser node (an ACTOR node in a Web Worker). The
   query loop is web/vendor/studio/js/toplevel.js; this component supplies its
   screen (jquery.terminal) and its session (SwiWasmNode.create from the
   pinned browser runtime). The editor's program is loaded into a new shell
   before a query when it has changed, as in the demonstrator. */
(function(root) {
  'use strict';

  var GREETING = 'Welcome to [[b;;]Web Prolog], running\n' +
    'the [[b;;]ACTOR] profile on node [[b;;]SWI-WASM,]\n' +
    'powered by [[!u;;;;https://www.swi-prolog.org/]SWI-Prolog].\n';

  var STATE_LABELS = {
    starting: 'Starting the browser node…',
    query: 'Ready',
    running: 'Running…',
    more: 'More answers: ; or space for the next, Enter to stop',
    prompt: 'Waiting for input'
  };

  // The runtime's session API, with the shell replacement the demonstrator
  // uses to load a changed program without stopping running actors.
  function browserNodeSession(onEvent) {
    var host = root.TrinityHost;
    var assets = host && typeof host.runtimeAssets === 'function' ? host.runtimeAssets() : null;
    var node = root.SwiWasmNode.create(Object.assign({mode: 'worker', onEvent: onEvent}, assets || {}));
    return {
      open: function(source) { return node.open({source: source}); },
      query: function(goal) { return node.query(goal, {limit: 1}); },
      next: function() { return node.next(); },
      stop: function() { return node.stop(); },
      abort: function() { return node.abort(); },
      input: function(text) { node.input(text); },
      reload: function(source) { return node.replaceSwiWasm2Shell(source); },
      quote: function(text) { return node.prologQuotedText(text); },
      dispose: function() { node.dispose(); }
    };
  }

  // Pids on this page's own node are shown without their node, as in the demonstrator.
  function isLocalNode(url) {
    var host = root.TrinityHost;
    try {
      return new URL(url).origin === new URL((host && host.nodeBase) || root.location.origin).origin;
    } catch (error) {
      return false;
    }
  }

  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.browserNodeSession = browserNodeSession;
  root.WPStudio.components.WpTerminal = {
    name: 'WpTerminal',
    props: {
      program: {type: Function, required: true},
      visible: {type: Boolean, default: true}
    },
    emits: ['status'],
    data: function() {
      return {state: 'starting'};
    },
    computed: {
      stateLabel: function() { return STATE_LABELS[this.state] || ''; },
      canAbort: function() { return this.state === 'running' || this.state === 'prompt'; }
    },
    watch: {
      visible: function(visible) {
        var self = this;
        if (visible) this.$nextTick(function() { self.resize(); self.focus(); });
      }
    },
    mounted: function() {
      var self = this;
      var $ = root.jQuery;
      var prompt = '';
      var escape = function(text) { return $.terminal.escape_brackets(String(text)); };
      var echo = function(text, className, extra) {
        term.echo(escape(text), Object.assign({exec: false, finalize: function(div) {
          if (className) div.addClass(className);
        }}, extra || {}));
      };
      var term = $(this.$refs.host).terminal(function(command) {
        self.toplevel.command(command);
      }, {
        name: 'wps-terminal',
        greetings: GREETING,
        prompt: '',
        echoCommand: false,
        convertLinks: true,
        exit: false,
        completion: false,
        keypress: function(event) {
          if (self.toplevel.state === 'more' && (event.which === 59 || event.which === 32)) {
            self.toplevel.next(false);
            return false;
          }
        },
        historyFilter: function(command) {
          return command.trim() !== '' && command.trim() !== ';';
        }
      });
      this.term = root.Vue.markRaw(term);
      this.toplevel = root.Vue.markRaw(root.WPStudio.toplevel.create({
        program: function() { return self.program(); },
        createSession: browserNodeSession,
        isLocal: isLocalNode,
        screen: {
          echo: function(text) { echo(text); },
          command: function(text) { echo(text, 'terminal-command', {convertLinks: false}); },
          info: function(text) { echo(text, 'terminal-system-info', {convertLinks: false}); },
          error: function(text) { echo(text, 'wps-terminal-error'); },
          timing: function(text) { echo(text, 'wps-terminal-timing'); },
          setPrompt: function(text) { prompt = String(text); term.set_prompt(escape(prompt)); },
          getPrompt: function() { return prompt; },
          updateLast: function(text) { term.update(-1, escape(text)); },
          pause: function() { term.pause(); },
          resume: function() { term.resume(); if (self.visible) term.focus(); },
          clear: function() { term.clear(); },
          state: function(name) { self.state = name; self.$emit('status', name); }
        }
      }));
      this.toplevel.start();
    },
    beforeUnmount: function() {
      if (this.toplevel) this.toplevel.dispose();
      if (this.term) this.term.destroy();
    },
    methods: {
      focus: function() { if (this.term) this.term.focus(); },
      resize: function() { if (this.term) this.term.resize(); },
      next: function() { this.toplevel.next(false); this.focus(); },
      stop: function() { this.toplevel.command(''); this.focus(); },
      abort: function() { this.toplevel.abort(); },
      clear: function() {
        this.term.clear();
        this.focus();
      },
      restart: function() {
        if (!root.confirm('Restart the browser node? Its actors are stopped and its bindings forgotten.')) return;
        this.toplevel.restart();
      }
    },
    template: '\
<div class="wps-terminal">\
  <div class="wps-terminal-toolbar" role="toolbar" aria-label="Query controls">\
    <button type="button" class="ui-button" :disabled="state !== \'more\'" title="Next answer (; or space)" @click="next">\
      <wp-icon name="next"></wp-icon><span class="ui-button-label">Next</span></button>\
    <button type="button" class="ui-button" :disabled="state !== \'more\'" title="Stop asking for answers (Enter)" @click="stop">\
      <wp-icon name="stop"></wp-icon><span class="ui-button-label">Stop</span></button>\
    <button type="button" class="ui-button" :disabled="!canAbort" title="Abort the running query" @click="abort">\
      <wp-icon name="abort"></wp-icon><span class="ui-button-label">Abort</span></button>\
    <span class="wps-terminal-state" role="status">{{ stateLabel }}</span>\
    <button type="button" class="ui-button icon-only" title="Clear the terminal" aria-label="Clear the terminal" @click="clear">\
      <wp-icon name="clear"></wp-icon></button>\
    <button type="button" class="ui-button icon-only" :disabled="state === \'starting\'" title="Restart the browser node" aria-label="Restart the browser node" @click="restart">\
      <wp-icon name="restart"></wp-icon></button>\
  </div>\
  <div ref="host" class="wps-terminal-host"></div>\
</div>'
  };
}(typeof window !== 'undefined' ? window : this));
