/* Web Prolog Studio terminal: jquery.terminal, styled with the Studio look,
   running queries on the browser node (an ACTOR node in a Web Worker) or on
   the page's remote node: an ACTOR node over its WebSocket, an ISOTOPE node
   over HTTP, or an ISOBASE (or RELATION) node over its stateless /call API.
   The query loop is web/vendor/studio/js/toplevel.js; this component
   supplies its screen (jquery.terminal) and its session: SwiWasmNode.create
   from the pinned browser runtime, or web/vendor/wp-client/actor-session.js,
   isotope-session.js or isobase-session.js. The editor's program is loaded
   into a new session before a query when it has changed, as in the
   demonstrator; on ISOBASE it goes with every request. On a WORKBENCH node a
   Profile menu chooses the transport, as the demonstrator's does. A static
   page's node that answers 401 disconnects the terminal until Reconnect.
   Statechart traces go to the logger, as in the demonstrator, and to the
   page as statechart-trace events ({text, pid}), for the diagram; sendEvent
   types `Pid ! Event.` into the terminal, for the diagram's transitions. */
(function(root) {
  'use strict';

  var STATE_LABELS = {
    waiting: 'Waiting for the node…',
    starting: 'Starting the browser node…',
    query: 'Ready',
    running: 'Running…',
    more: 'More answers: ; or space for the next, Enter to stop',
    prompt: 'Waiting for input',
    unsupported: 'Not available yet',
    disconnected: 'Disconnected: choose Reconnect in the node menu'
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
  // An edited shared database reaches the runtime's Worker as a blob: URL.
  // The runtime's statechart inspection names the chart that sent each trace
  // (as SXML Studio's runner has it); the traces only it sends are for the
  // diagram, not the logger, which shows what the demonstrator's does.
  function browserNodeSession(onEvent, log, sharedDb, onTrace) {
    var host = root.TrinityHost;
    var assets = host && typeof host.runtimeAssets === 'function' ? host.runtimeAssets() : null;
    var sharedUrl = typeof sharedDb === 'string'
      ? root.URL.createObjectURL(new root.Blob([sharedDb], {type: 'text/plain'})) : null;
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
        var raw = client.outputFormat.renderOutputData(e.data);
        var trace = INSPECTION_ONLY.test(raw) ? '' : display(client.outputFormat.humanizeStatechartTrace(raw));
        if (trace) record('trace', client.pidFormat.formatPidDisplay('swi-wasm', true, root.WPStudio.toplevel.isLocalNode) + ': ' + trace, 'statechart');
        if (onTrace) onTrace(raw, e.actor);
      }
      onEvent(e);
    }
    node = root.SwiWasmNode.create(Object.assign({mode: 'worker', onEvent: event, statechartInspection: true}, assets || {},
      sharedUrl ? {sharedDatabaseUrl: sharedUrl} : {}));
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
      dispose: function() {
        node.dispose();
        if (sharedUrl) root.URL.revokeObjectURL(sharedUrl);
      }
    };
  }

  // A session on the page's remote ACTOR node, over its /ws WebSocket. Error
  // texts use the short detail, the demonstrator's default, until Settings
  // has the error detail setting.
  function actorNodeSession(onEvent, log, auth, onTrace) {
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
      traceText: traceText,
      onTrace: traceHook(onTrace)
    });
  }

  // A session's traces for the page, as text, with the chart's pid.
  function traceHook(onTrace) {
    return onTrace ? function(data, pid) { onTrace(root.WPClient.outputFormat.renderOutputData(data), pid); } : null;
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

  // The page's requests to its node, as the demonstrator's requestJson makes
  // them; on a static page a 401 calls onUnauthorized.
  function nodeRequest(log, onUnauthorized) {
    var client = root.WPClient;
    return function(path, options) {
      return client.httpRequest.requestJson(path, options, {
        host: root.TrinityHost,
        fetch: function(url, init) { return root.fetch(url, init); },
        log: log,
        onUnauthorized: onUnauthorized
      });
    };
  }

  // A session on the page's remote ISOTOPE node, over its HTTP API.
  function isotopeNodeSession(onEvent, log, onUnauthorized, onTrace) {
    var client = root.WPClient;
    return client.isotopeSession.create({
      request: nodeRequest(log, onUnauthorized),
      onEvent: onEvent,
      log: log,
      methods: root.SwiWasmNode.methods,
      outputFormat: client.outputFormat,
      describeError: function(event) { return client.outputFormat.describeJsonError(event, false); },
      traceText: traceText,
      onTrace: traceHook(onTrace)
    });
  }

  // Queries on the page's remote ISOBASE or RELATION node, over /call. A
  // RELATION node gets no program, as in the demonstrator.
  function isobaseNodeSession(log, profile, onUnauthorized) {
    var client = root.WPClient;
    return client.isobaseSession.create({
      request: nodeRequest(log, onUnauthorized),
      log: log,
      methods: root.SwiWasmNode.methods,
      describeError: function(json) { return client.outputFormat.describeJsonError(json, false); },
      loadsProgram: profile !== 'relation'
    });
  }

  function sessionFactory(node, log, onUnauthorized, onTrace) {
    if (node.browser) return function(onEvent, sharedDb) { return browserNodeSession(onEvent, log, sharedDb, onTrace); };
    if (node.transport === 'isotope') return function(onEvent) { return isotopeNodeSession(onEvent, log, onUnauthorized, onTrace); };
    if (node.transport === 'stateless') return function() { return isobaseNodeSession(log, node.profile, onUnauthorized); };
    return function(onEvent) { return actorNodeSession(onEvent, log, node.auth, onTrace); };
  }

  var PROFILE_MODES = ['actor', 'isotope', 'stateless'];
  // Traces the runtime sends only with statechart inspection on.
  var INSPECTION_ONLY = /^(?:transition_fired|guard_result|datamodel_snapshot|chart_invoked|macrostep_complete)\(/;
  // The demonstrator's TERMINAL_OUTPUT_FLUSH_MS and TERMINAL_OUTPUT_BATCH.
  var OUTPUT_FLUSH_MS = 50;
  var OUTPUT_BATCH = 500;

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
      // The SXML document for src_text(<editor>); without it, the program.
      chart: {type: Function, default: null},
      visible: {type: Boolean, default: true},
      // From WPStudio.node.describe(), with auth; null until the node is known.
      node: {type: Object, default: null},
      // The shared database the browser node starts with; null for its own.
      sharedDb: {type: String, default: null}
    },
    // shared-db-applied: the shared database the browser node now runs (null: its own).
    // statechart-trace: {text, pid}, a chart's trace for the diagram.
    emits: ['status', 'state-text', 'log', 'choose-transport', 'unauthorized', 'shared-db-applied', 'statechart-trace'],
    data: function() {
      return {state: 'waiting', profileOpen: false};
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
      canRestart: function() { return !this.stateless && ['waiting', 'starting', 'unsupported', 'disconnected'].indexOf(this.state) < 0; },
      // As the demonstrator: a WORKBENCH node lets the visitor choose the transport.
      profileChoices: function() {
        var info = root.WPClient.nodeInfo;
        var node = this.node;
        if (!node || node.browser || node.profile !== 'workbench') return null;
        return PROFILE_MODES.map(function(mode) {
          return {mode: mode, label: info.transportModeLabel(mode), allowed: info.isTransportModeAllowed(mode, node.profile)};
        });
      },
      restartTitle: function() {
        if (this.stateless) return 'An ISOBASE node keeps no session to restart';
        return this.node && !this.node.browser ? 'Start a new session on the node' : 'Restart the browser node';
      }
    },
    watch: {
      // The page shows the state in its status bar.
      stateLabel: {immediate: true, handler: function(label) { this.$emit('state-text', label); }},
      // The node becomes known (again, after Reconnect), or its transport is chosen.
      node: function(node, previous) {
        if (!node) {
          if (this.toplevel) this.disconnect();
          this.setState('waiting');
          return;
        }
        // Before the terminal is mounted (its Teleport can mount it late),
        // mounting starts it.
        if (!this.term) return;
        if (!this.toplevel) {
          // Not while disconnected: only Reconnect starts again.
          if (this.state === 'waiting') this.start();
        } else if (previous && node.transport !== previous.transport) {
          this.switchTransport();
        }
      },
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
      // Output is written in batches, as the demonstrator's queueTerminalOutput
      // and flushTerminalOutput do (every OUTPUT_FLUSH_MS, at most OUTPUT_BATCH
      // pieces), so that a burst of output does not block the page. Anything
      // else shown writes the queue first, so the order is kept.
      var pending = [];
      var flushTimer = null;
      function queue(piece) {
        pending.push(piece);
        if (!flushTimer) flushTimer = root.setTimeout(function() { flush(false); }, OUTPUT_FLUSH_MS);
      }
      function flush(all) {
        var batch, lines = [], streamText = '';
        root.clearTimeout(flushTimer);
        flushTimer = null;
        batch = pending.splice(0, all === false ? OUTPUT_BATCH : pending.length);
        function writeLines() { if (lines.length) { echo(lines.join('\n')); lines = []; } }
        function writeStream() { if (streamText) { term.echo(escape(streamText), {newline: false, exec: false}); streamText = ''; } }
        batch.forEach(function(piece) {
          if (piece.kind === 'stream') { writeLines(); streamText += piece.text; return; }
          writeStream();
          if (piece.kind === 'line') { lines.push(piece.text); return; }
          writeLines();
          if (piece.kind === 'timing') echo(piece.text, 'wps-terminal-timing');
          else term.echo('');
        });
        writeLines();
        writeStream();
        if (pending.length) flushTimer = root.setTimeout(function() { flush(false); }, OUTPUT_FLUSH_MS);
      }
      function shown(write) { return function(text) { flush(true); write(text); }; }
      // What the program has written since the last command, for the input dialog's question.
      var recent = '';
      function heard(text) { recent = (recent + text).slice(-2000); }
      this.recentOutput = function() { return recent; };
      this.flushOutput = function() { flush(true); };
      this.screen = {
        echo: function(text) { heard(String(text) + '\n'); queue({kind: 'line', text: String(text)}); },
        command: shown(function(text) { recent = ''; echo(text, 'terminal-command', {convertLinks: false}); }),
        info: shown(function(text) { echo(text, 'terminal-system-info', {convertLinks: false}); }),
        error: shown(function(text) { echo(text, 'wps-terminal-error'); }),
        timing: function(text) { queue({kind: 'timing', text: String(text)}); },
        // Program output as a character stream, as the demonstrator's echoTerminalStream.
        stream: function(text) { heard(String(text)); queue({kind: 'stream', text: String(text)}); },
        endStream: function() { queue({kind: 'end'}); },
        setPrompt: shown(function(text) { prompt = String(text); term.set_prompt(escape(prompt)); }),
        getPrompt: function() { return prompt; },
        updateLast: shown(function(text) { term.update(-1, escape(text)); }),
        pause: function() { term.pause(); },
        resume: function() { flush(true); term.resume(); if (self.visible) term.focus(); },
        clear: function() { pending.length = 0; root.clearTimeout(flushTimer); flushTimer = null; term.clear(); },
        state: function(name) { self.setState(name); }
      };
      term.pause();
      this.onDocument = function(event) {
        if (!self.profileOpen) return;
        if (event.type === 'keydown' ? event.key === 'Escape' : !(self.$refs.profile && self.$refs.profile.contains(event.target))) {
          self.profileOpen = false;
        }
      };
      if (root.document) {
        root.document.addEventListener('pointerdown', this.onDocument);
        root.document.addEventListener('keydown', this.onDocument);
      }
      if (this.node) this.start();
    },
    beforeUnmount: function() {
      if (root.document) {
        root.document.removeEventListener('pointerdown', this.onDocument);
        root.document.removeEventListener('keydown', this.onDocument);
      }
      if (this.toplevel) this.toplevel.dispose();
      if (this.screen) this.screen.clear();
      if (this.term) this.term.destroy();
    },
    methods: {
      setState: function(name) { this.state = name; this.$emit('status', name); },
      // Once the node is known: greet (once; not again after Reconnect), then
      // run the loop on its session, or say why this node cannot run queries.
      start: function() {
        var node = this.node;
        this.flushOutput();
        if (!this.greeted) this.term.echo(greeting(node));
        this.greeted = true;
        if (!node.supported) {
          this.screen.info('% This node announces ' + node.nodeProfileLabel + '. Web Prolog Studio cannot run queries ' +
            'on it yet; the demonstrator runs this node.');
          this.setState('unsupported');
          return;
        }
        this.run();
      },
      run: function() {
        var self = this;
        var node = this.node;
        var log = this.log;
        var info = root.WPClient.nodeInfo;
        var host = root.TrinityHost;
        this.toplevel = root.Vue.markRaw(root.WPStudio.toplevel.create({
          program: function() { return self.program(); },
          chart: self.chart ? function() { return self.chart(); } : null,
          sharedDb: function() { return node.browser ? self.sharedDb : null; },
          createSession: sessionFactory(node, log, function() { self.$emit('unauthorized'); },
            function(text, pid) { self.$emit('statechart-trace', {text: text, pid: pid === undefined || pid === null ? null : String(pid)}); }),
          abortGraceMs: node.browser ? undefined : null,
          startError: node.browser ? undefined : function(message) { return message; },
          authHint: function(text) { return info.withAuthHint(text, node.auth, host.ownerLogin, host.loginUrl); },
          isLocal: root.WPStudio.toplevel.isLocalNode,
          log: log,
          screen: this.screen
        }));
        this.toplevel.start();
      },
      // A new transport on a WORKBENCH node, as the demonstrator's
      // handleTransportModeChange: the session ends and the next one uses it.
      switchTransport: function() {
        if (this.toplevel) this.toplevel.dispose();
        this.toplevel = null;
        this.log('ui', 'Profile set to ' + this.node.profileLabel + '.');
        this.screen.info('% Profile: ' + this.node.profileLabel);
        this.run();
      },
      chooseProfile: function(choice) {
        this.profileOpen = false;
        if (!choice.allowed) return;
        if (this.node && choice.mode !== this.node.transport) this.$emit('choose-transport', choice.mode);
        this.focus();
      },
      // The session ends until Reconnect: after Sign out, or when a static
      // page's node asks for sign-in.
      disconnect: function(message) {
        if (this.toplevel) this.toplevel.dispose();
        this.toplevel = null;
        if (message) this.screen.info('% ' + message);
        this.setState('disconnected');
      },
      focus: function() { if (this.term) this.term.focus(); },
      resize: function() { if (this.term) this.term.resize(); },
      next: function() { if (this.toplevel) this.toplevel.next(false); this.focus(); },
      stop: function() { if (this.toplevel) this.toplevel.command(''); this.focus(); },
      abort: function() { if (this.toplevel && this.canAbort) this.toplevel.abort(); },
      clear: function() {
        this.screen.clear();
        this.log('ui', 'Terminal cleared.');
        this.focus();
      },
      restart: function() {
        var question = this.node && !this.node.browser
          ? 'Start a new session on node ' + this.node.label + '? Its bindings are forgotten.'
          : 'Restart the browser node? Its actors are stopped and its bindings forgotten.';
        if (!this.toplevel || !this.canRestart || !root.confirm(question)) return;
        this.toplevel.restart();
      },
      // While the program waits for input: what it asks (the last line it wrote) and its prompt.
      inputRequest: function() {
        var lines = this.recentOutput ? this.recentOutput().split('\n').map(function(l) { return l.trim(); }).filter(Boolean) : [];
        if (this.state !== 'prompt' || !this.screen) return null;
        return {question: lines.length ? lines[lines.length - 1] : '', prompt: String(this.screen.getPrompt() || '').trim()};
      },
      // The dialog's answer, as if typed at the terminal's prompt.
      answer: function(text) {
        if (!this.toplevel || this.state !== 'prompt') return false;
        this.term.exec(String(text));
        return true;
      },
      // A transition chosen in the diagram: `Pid ! Event.`, typed into the
      // terminal so that it shows as any query does; only when it is ready.
      sendEvent: function(pid, event) {
        if (!this.toplevel || this.state !== 'query') return false;
        this.term.exec(pid + ' ! ' + String(event).trim().replace(/\.\s*$/, '') + '.');
        return true;
      },
      // The shared database pane's Apply: restart the browser node with it.
      applySharedDb: function(text, label) {
        var what = text === null ? 'its own shared database' : 'the shared database ' + label;
        if (!this.toplevel || !this.canRestart || !this.node.browser) return false;
        if (!root.confirm('Restart the browser node with ' + what + '? Its actors are stopped and its bindings forgotten.')) return false;
        this.toplevel.applySharedDb(text, label);
        this.$emit('shared-db-applied', text);
        this.focus();
        return true;
      }
    },
    template: '\
<div class="wps-terminal">\
  <div class="source-toolbar wps-terminal-toolbar" role="toolbar" aria-label="Query controls">\
    <div class="toolbar-group" role="group" aria-label="Answers">\
      <button id="terminal-next" type="button" class="ui-button icon-only" :disabled="state !== \'more\'"\
        aria-label="Next" title="Next answer (; or space)" @click="next">\
        <wp-icon name="next"></wp-icon><span class="ui-button-label">Next</span></button>\
      <button id="terminal-stop" type="button" class="ui-button icon-only" :disabled="state !== \'more\'"\
        aria-label="Stop" title="Stop asking for answers (Enter)" @click="stop">\
        <wp-icon name="stop"></wp-icon><span class="ui-button-label">Stop</span></button>\
      <button id="terminal-abort" type="button" class="ui-button icon-only" :disabled="!canAbort"\
        aria-label="Abort" title="Abort the running query" @click="abort">\
        <wp-icon name="abort"></wp-icon><span class="ui-button-label">Abort</span></button>\
    </div>\
    <div class="toolbar-group" role="group" aria-label="Terminal">\
      <button id="terminal-clear" type="button" class="ui-button icon-only" aria-label="Clear the terminal" title="Clear the terminal" @click="clear">\
        <wp-icon name="clear"></wp-icon><span class="ui-button-label">Clear the terminal</span></button>\
      <button id="terminal-restart" type="button" class="ui-button icon-only" :disabled="!canRestart" :aria-label="restartTitle" :title="restartTitle" @click="restart">\
        <wp-icon name="restart"></wp-icon><span class="ui-button-label">{{ restartTitle }}</span></button>\
    </div>\
    <div v-if="profileChoices" ref="profile" class="toolbar-group wps-profile" role="group" aria-label="Profile">\
      <button type="button" class="ui-button" aria-haspopup="menu" :aria-expanded="String(profileOpen)"\
        :title="\'Node announces \' + node.nodeProfileLabel" @click="profileOpen = !profileOpen">\
        <wp-icon name="node"></wp-icon><span class="ui-button-label">Profile: {{ node.profileLabel }}</span></button>\
      <div v-if="profileOpen" class="wps-menu" role="menu" aria-label="Profile">\
        <button v-for="choice in profileChoices" :key="choice.mode" type="button" role="menuitemradio"\
          :aria-checked="String(choice.mode === node.transport)" :disabled="!choice.allowed"\
          @click="chooseProfile(choice)">{{ choice.label }}</button>\
      </div>\
    </div>\
  </div>\
  <div ref="host" class="wps-terminal-host"></div>\
</div>'
  };
}(typeof window !== 'undefined' ? window : this));
