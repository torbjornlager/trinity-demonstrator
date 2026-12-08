/* Web Prolog Studio terminal: jquery.terminal, styled with the Studio look,
   running queries on the browser node (an ACTOR node in a Web Worker) or on
   the page's remote node: an ACTOR node over its WebSocket, an ISOTOPE node
   over HTTP, or an ISOBASE (or RELATION) node over its stateless /call API.
   The query loop is web/vendor/studio/js/toplevel.js; this component
   supplies its screen (jquery.terminal) and its session: SwiWasmNode.create
   from the pinned browser runtime, or web/vendor/wp-client/actor-session.js,
   isotope-session.js or isobase-session.js. The editor's program is loaded
   into a new session before a query when it has changed, as in the
   demonstrator; on ISOBASE it goes with every request. */
(function(root) {
  'use strict';

  var STATE_LABELS = {
    waiting: 'Waiting for the node…',
    starting: 'Starting the browser node…',
    query: 'Ready',
    running: 'Running…',
    more: 'More answers: ; or space for the next, Enter to stop',
    prompt: 'Waiting for input',
    unsupported: 'Not available yet'
  };

  function escapeFormatting(text) {
    return String(text).replace(/[\[\]]/g, function(c) { return c === '[' ? '&#91;' : '&#93;'; });
  }

  // The demonstrator's greeting (terminalGreetingText) for the node described.
  function greeting(node) {
    return 'Welcome to [[b;;]Web Prolog], running\n' +
      'the [[b;;]' + node.profileLabel + '] profile on node [[b;;]' + escapeFormatting(node.label) + ',]\n' +
      'powered by [[!u;;;;' + node.runtimeUrl + ']' + escapeFormatting(node.runtimeName) + '].\n';
  }

  // The runtime's session API, with the shell replacement the demonstrator
  // uses to load a changed program without stopping running actors. The
  // logger gets what the demonstrator logs on the Worker boundary: the shell
  // commands and its replies, as JavaScript objects, the runtime's own log
  // lines and traffic, and statechart traces in the demonstrator's wording.
  function browserNodeSession(onEvent, log) {
    var host = root.TrinityHost;
    var assets = host && typeof host.runtimeAssets === 'function' ? host.runtimeAssets() : null;
    var client = root.WPClient;
    var record = log || function() {};
    var node;
    function traffic(message, direction) {
      record('transport', client.logFormat.formatJavaScriptObject(message || {}), 'wasm-worker', direction);
    }
    function display(text) {
      return client.pidFormat.formatDisplayText(text, true, root.WPStudio.toplevel.isLocalNode);
    }
    function command(name, fields) {
      traffic(Object.assign({command: name, pid: Number(node.swiWasm2ShellPid)}, fields || {}), 'request');
    }
    function event(e) {
      if (e.type === 'answer') traffic(e.message, 'response');
      else if (e.type === 'traffic') traffic(e.message, e.direction);
      else if (e.type === 'log') record(e.level, e.text, e.scope, e.direction);
      else if (e.type === 'prompt') traffic({type: 'prompt', data: e.data}, 'response');
      else if (e.type === 'output' && e.source === undefined) traffic({type: 'output', data: e.data}, 'response');
      else if (e.type === 'statechart_trace') {
        var trace = display(client.outputFormat.humanizeStatechartTrace(client.outputFormat.renderOutputData(e.data)));
        if (trace) record('trace', client.pidFormat.formatPidDisplay('swi-wasm', true, root.WPStudio.toplevel.isLocalNode) + ': ' + trace, 'statechart');
      }
      onEvent(e);
    }
    node = root.SwiWasmNode.create(Object.assign({mode: 'worker', onEvent: event}, assets || {}));
    return {
      open: function(source) { return node.open({source: source}); },
      query: function(goal) {
        command('toplevel_call', {goal: goal, options: node.toplevelCallOptionsText({limit: 1})});
        return node.query(goal, {limit: 1});
      },
      next: function() { command('toplevel_next'); return node.next(); },
      stop: function() { command('toplevel_stop'); return node.stop(); },
      abort: function() { command('toplevel_abort'); return node.abort(); },
      input: function(text) { command('toplevel_respond', {input: String(text)}); node.input(text); },
      reload: function(source) { return node.replaceSwiWasm2Shell(source); },
      quote: function(text) { return node.prologQuotedText(text); },
      dispose: function() { node.dispose(); }
    };
  }

  // A session on the page's remote ACTOR node, over its /ws WebSocket. Error
  // texts use the short detail, the demonstrator's default, until Settings
  // has the error detail setting.
  function actorNodeSession(onEvent, log, auth) {
    var host = root.TrinityHost;
    var client = root.WPClient;
    return client.actorSession.create({
      url: host.websocket(),
      WebSocket: root.WebSocket,
      onEvent: onEvent,
      log: log,
      methods: root.SwiWasmNode.methods,
      logFormat: client.logFormat,
      outputFormat: client.outputFormat,
      describeError: function(event) { return client.outputFormat.describeJsonError(event, false); },
      connectError: function() {
        if (auth === 'private') return 'WebSocket connection failed. ' + client.nodeInfo.privateAuthHint(host.ownerLogin, host.loginUrl);
        if (auth === 'dev') return 'WebSocket connection failed. ' + client.nodeInfo.devAuthHint();
        return 'WebSocket error.';
      },
      traceText: traceText
    });
  }

  // As the demonstrator's formatStatechartTraceDisplay.
  function traceText(data, pid) {
    var client = root.WPClient;
    var isLocal = root.WPStudio.toplevel.isLocalNode;
    var text = client.pidFormat.formatDisplayText(
      client.outputFormat.humanizeStatechartTrace(client.outputFormat.renderOutputData(data)), true, isLocal);
    if (!text) return '';
    return pid !== undefined && pid !== null && pid !== ''
      ? client.pidFormat.formatPidDisplay(pid, true, isLocal) + ': ' + text : text;
  }

  // A session on the page's remote ISOTOPE node, over its HTTP API.
  function isotopeNodeSession(onEvent, log) {
    var host = root.TrinityHost;
    var client = root.WPClient;
    return client.isotopeSession.create({
      request: function(path, options) {
        return client.httpRequest.requestJson(path, options, {
          host: host,
          fetch: function(url, init) { return root.fetch(url, init); },
          log: log
        });
      },
      onEvent: onEvent,
      log: log,
      methods: root.SwiWasmNode.methods,
      outputFormat: client.outputFormat,
      describeError: function(event) { return client.outputFormat.describeJsonError(event, false); },
      traceText: traceText
    });
  }

  // Queries on the page's remote ISOBASE or RELATION node, over /call. A
  // RELATION node gets no program, as in the demonstrator.
  function isobaseNodeSession(log, profile) {
    var host = root.TrinityHost;
    var client = root.WPClient;
    return client.isobaseSession.create({
      request: function(path, options) {
        return client.httpRequest.requestJson(path, options, {
          host: host,
          fetch: function(url, init) { return root.fetch(url, init); },
          log: log
        });
      },
      log: log,
      methods: root.SwiWasmNode.methods,
      describeError: function(json) { return client.outputFormat.describeJsonError(json, false); },
      loadsProgram: profile !== 'relation'
    });
  }

  function sessionFactory(node, log) {
    if (node.browser) return function(onEvent) { return browserNodeSession(onEvent, log); };
    if (node.transport === 'isotope') return function(onEvent) { return isotopeNodeSession(onEvent, log); };
    if (node.transport === 'stateless') return function() { return isobaseNodeSession(log, node.profile); };
    return function(onEvent) { return actorNodeSession(onEvent, log, node.auth); };
  }

  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.browserNodeSession = browserNodeSession;
  root.WPStudio.actorNodeSession = actorNodeSession;
  root.WPStudio.isotopeNodeSession = isotopeNodeSession;
  root.WPStudio.isobaseNodeSession = isobaseNodeSession;
  root.WPStudio.terminalGreeting = greeting;
  root.WPStudio.components.WpTerminal = {
    name: 'WpTerminal',
    props: {
      program: {type: Function, required: true},
      visible: {type: Boolean, default: true},
      // From WPStudio.node.describe(), with auth; null until the node is known.
      node: {type: Object, default: null}
    },
    emits: ['status', 'log'],
    data: function() {
      return {state: 'waiting'};
    },
    computed: {
      stateLabel: function() {
        if (this.state === 'starting' && this.node && !this.node.browser) return 'Connecting…';
        return STATE_LABELS[this.state] || '';
      },
      // An ISOBASE node keeps no session: as in the demonstrator, there is
      // nothing to abort or restart.
      stateless: function() { return !!this.node && this.node.transport === 'stateless'; },
      canAbort: function() { return !this.stateless && (this.state === 'running' || this.state === 'prompt'); },
      canRestart: function() { return !this.stateless && ['waiting', 'starting', 'unsupported'].indexOf(this.state) < 0; },
      restartTitle: function() {
        if (this.stateless) return 'An ISOBASE node keeps no session to restart';
        return this.node && !this.node.browser ? 'Start a new session on the node' : 'Restart the browser node';
      }
    },
    watch: {
      node: function(node) { if (node && !this.toplevel) this.start(); },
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
        if (self.toplevel) self.toplevel.command(command);
      }, {
        name: 'wps-terminal',
        greetings: false,
        prompt: '',
        echoCommand: false,
        convertLinks: true,
        exit: false,
        completion: false,
        keypress: function(event) {
          if (self.toplevel && self.toplevel.state === 'more' && (event.which === 59 || event.which === 32)) {
            self.toplevel.next(false);
            return false;
          }
        },
        historyFilter: function(command) {
          return command.trim() !== '' && command.trim() !== ';';
        }
      });
      this.term = root.Vue.markRaw(term);
      this.log = function(kind, message, scope, direction) { self.$emit('log', kind, message, scope, direction); };
      this.screen = {
        echo: function(text) { echo(text); },
        command: function(text) { echo(text, 'terminal-command', {convertLinks: false}); },
        info: function(text) { echo(text, 'terminal-system-info', {convertLinks: false}); },
        error: function(text) { echo(text, 'wps-terminal-error'); },
        timing: function(text) { echo(text, 'wps-terminal-timing'); },
        // Program output as a character stream, as the demonstrator's echoTerminalStream.
        stream: function(text) { term.echo(escape(text), {newline: false, exec: false}); },
        endStream: function() { term.echo(''); },
        setPrompt: function(text) { prompt = String(text); term.set_prompt(escape(prompt)); },
        getPrompt: function() { return prompt; },
        updateLast: function(text) { term.update(-1, escape(text)); },
        pause: function() { term.pause(); },
        resume: function() { term.resume(); if (self.visible) term.focus(); },
        clear: function() { term.clear(); },
        state: function(name) { self.setState(name); }
      };
      term.pause();
      if (this.node) this.start();
    },
    beforeUnmount: function() {
      if (this.toplevel) this.toplevel.dispose();
      if (this.term) this.term.destroy();
    },
    methods: {
      setState: function(name) { this.state = name; this.$emit('status', name); },
      // Once the node is known: greet, then run the loop on its session, or
      // say why this node cannot run queries here yet.
      start: function() {
        var self = this;
        var node = this.node;
        var log = this.log;
        this.term.echo(greeting(node));
        if (!node.supported) {
          this.screen.info('% This node announces ' + node.nodeProfileLabel + '. Web Prolog Studio cannot run queries ' +
            'on it yet; the demonstrator runs this node.');
          this.setState('unsupported');
          return;
        }
        this.toplevel = root.Vue.markRaw(root.WPStudio.toplevel.create({
          program: function() { return self.program(); },
          createSession: sessionFactory(node, log),
          abortGraceMs: node.browser ? undefined : null,
          startError: node.browser ? undefined : function(message) { return message; },
          isLocal: root.WPStudio.toplevel.isLocalNode,
          log: log,
          screen: this.screen
        }));
        this.toplevel.start();
      },
      focus: function() { if (this.term) this.term.focus(); },
      resize: function() { if (this.term) this.term.resize(); },
      next: function() { if (this.toplevel) this.toplevel.next(false); this.focus(); },
      stop: function() { if (this.toplevel) this.toplevel.command(''); this.focus(); },
      abort: function() { if (this.toplevel && this.canAbort) this.toplevel.abort(); },
      clear: function() {
        this.term.clear();
        this.log('ui', 'Terminal cleared.');
        this.focus();
      },
      restart: function() {
        var question = this.node && !this.node.browser
          ? 'Start a new session on node ' + this.node.label + '? Its bindings are forgotten.'
          : 'Restart the browser node? Its actors are stopped and its bindings forgotten.';
        if (!this.toplevel || !this.canRestart || !root.confirm(question)) return;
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
    <button type="button" class="ui-button icon-only" :disabled="!canRestart" :title="restartTitle" :aria-label="restartTitle" @click="restart">\
      <wp-icon name="restart"></wp-icon></button>\
  </div>\
  <div ref="host" class="wps-terminal-host"></div>\
</div>'
  };
}(typeof window !== 'undefined' ? window : this));
