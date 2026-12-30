/* Trinity Studio terminal: jquery.terminal, styled with the Studio look,
   running queries on the browser node (an ACTOR node in a Web Worker) or on
   the page's remote node: an ACTOR node over its WebSocket, an ISOTOPE node
   over HTTP, or an ISOBASE (or RELATION) node over its stateless /call API.
   The query loop is web/vendor/studio/js/toplevel.js; this component
   supplies its screen (jquery.terminal) and its session: SwiWasmNode.create
   from the pinned browser runtime, or web/vendor/wp-client/actor-session.js,
   isotope-session.js or isobase-session.js. The editor's program is loaded
   into a new session before a query when it has changed, as in the
   demonstrator; on ISOBASE it goes with every request. On WORKBENCH nodes the user
   chooses the transport in Settings. A static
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
    more: 'More answers',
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
      'the [[b;;]' + node.profileLabel + (node.profile === 'workbench' ? '] mode on WORKBENCH node [[b;;]' : '] profile on node [[b;;]') + escapeFormatting(node.label) + ',]\n' +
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
  function browserNodeSession(onEvent, log, sharedDb, onTrace, language, prefs, mode) {
    var host = root.TrinityHost;
    var assets = host && typeof host.runtimeAssets === 'function' ? host.runtimeAssets() : null;
    var sharedUrl = typeof sharedDb === 'string'
      ? root.URL.createObjectURL(new root.Blob([sharedDb], {type: 'text/plain'})) : null;
    var client = root.WPClient;
    var record = log || function() {};
    var node, reported = false;
    async function reportReady() {
      if (reported || !host || !host.interactionLogging || !host.nodeBase ||
          new URL(host.nodeBase).origin !== root.location.origin) return;
      reported = true;
      await root.fetch(host.endpoint('/browser-node-ready'), {
        method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer',
        mode: 'same-origin', headers: {'X-Trinity-Browser':'swi-wasm'}
      });
    }
    function traffic(message, direction) {
      record('transport', client.logFormat.formatJavaScriptObject(message || {}), mode === 'main' ? 'wasm-main' : 'wasm-worker', direction,
        {operation: message && (direction === 'request' ? message.command : message.type)});
    }
    function display(text) {
      return client.pidFormat.formatDisplayText(text, prefs?.hideLocal !== false, root.WPStudio.toplevel.isLocalNode);
    }
    function command(name, fields) {
      var request = {command: name};
      if (node.swiWasm2ShellPid) request.pid = Number(node.swiWasm2ShellPid);
      traffic(Object.assign(request, fields || {}), 'request');
    }
    // Each remote write is delivered synchronously between its request
    // and acknowledgement. Keep the route only until that write arrives.
    var remoteWrite;
    function event(e) {
      if (e.type === 'output' && e.source === 'remote' && remoteWrite) {
        const route = remoteWrite;
        remoteWrite = null;
        route.output = client.outputFormat.renderOutputData(e.data);
        record('transport', route.operation, 'wasm-ws', 'response', route);
      }
      if (e.type === 'answer') traffic(e.message, 'response');
      else if (e.type === 'traffic') traffic(e.message, e.direction);
      else if (e.type === 'log') record(e.level, e.text, e.scope, e.direction);
      else if (e.type === 'prompt') traffic({type: 'prompt', data: e.data}, 'response');
      else if (e.type === 'output' && e.source === undefined) {
        traffic({type: 'output', data: e.data}, 'response');
        record('info', client.outputFormat.renderOutputData(e.data), 'output');
      }
      else if (e.type === 'statechart_trace') {
        var raw = client.outputFormat.renderOutputData(e.data);
        var trace = INSPECTION_ONLY.test(raw) ? '' : display(client.outputFormat.humanizeStatechartTrace(raw));
        if (trace) record('trace', client.pidFormat.formatPidDisplay(e.actor || 'swi-wasm', prefs?.hideLocal !== false, root.WPStudio.toplevel.isLocalNode) + ': ' + trace, 'statechart');
        if (onTrace) onTrace(raw, e.actor);
      }
      onEvent(e);
    }
    node = root.SwiWasmNode.create(Object.assign({mode: mode || 'worker', language: language, onEvent: event, statechartInspection: true,
      onTransport: function(origin, direction, operation, ioPid) {
        var route = {origin: origin, operation: operation, ioPid: ioPid};
        if (operation === 'io_request' && ioPid) {
          remoteWrite = route;
          return;
        }
        if (operation === 'browser_io_reply' && remoteWrite) {
          record('transport', remoteWrite.operation, 'wasm-ws', 'response', remoteWrite);
          remoteWrite = null;
        }
        record('transport', operation, 'wasm-ws', direction, route);
      },
      actorTracePair: ['https://n3.elfenbenstornet.se', 'https://n4.elfenbenstornet.se']}, assets || {},
      sharedUrl ? {sharedDatabaseUrl: sharedUrl} : {}));
    var unsubscribe = root.SwiWasmNode.listenActorEvents && root.SwiWasmNode.listenActorEvents(function(e) {
      if (e.type !== 'down') return;
      var local = /^(\d+)@localhost$/.exec(e.pid);
      if (local) onEvent({type: 'actor_exit', pid: local[1]});
    });
    return {
      open: function(source) {
        return node.open({source: source}).then(function(result) {
          // Reporting is optional. It cannot delay startup or send program text.
          reportReady().catch(function() {});
          return result;
        });
      },
      query: function(goal) {
        command('toplevel_call', {goal: goal, options: node.toplevelCallOptionsText({limit: 1})});
        return node.query(goal, {limit: 1});
      },
      next: function() { command('toplevel_next'); return node.next(); },
      stop: function() { command('toplevel_stop'); return node.stop(); },
      abort: function() { command('toplevel_abort'); return node.abort(); },
      input: function(text) { command('toplevel_respond', {input: String(text)}); node.input(text); },
      reload: function(source) { return node.replaceSwiWasm2Shell(source); },
      recoverShell: function(source) { return node.replaceSwiWasm2Shell(source); },
      quote: function(text) { return node.prologQuotedText(text); },
      dispose: function() {
        if (unsubscribe) unsubscribe();
        node.dispose();
        if (sharedUrl) root.URL.revokeObjectURL(sharedUrl);
      }
    };
  }

  // A session on the page's remote ACTOR node, over its /ws WebSocket. Error
  // detail follows the live preference without opening a new socket.
  function actorNodeSession(onEvent, log, auth, onTrace, inspection, onActorEvent, language, prefs) {
    var host = root.TrinityHost;
    var client = root.WPClient;
    return client.actorSession.create({
      url: languageUrl(host.websocket(), language),
      statechartInspection: inspection,
      onActorEvent: onActorEvent,
      WebSocket: root.WebSocket,
      onDisconnect: function() { onEvent({type: 'disconnected'}); },
      onEvent: onEvent,
      log: log,
      methods: root.SwiWasmNode.methods,
      logFormat: client.logFormat,
      outputFormat: client.outputFormat,
      describeError: function(event) { return client.outputFormat.describeJsonError(event, !!prefs?.exceptions); },
      connectError: function() {
        if (auth === 'private') return 'WebSocket connection failed. ' + client.nodeInfo.privateAuthHint(host.ownerLogin, host.loginUrl);
        if (auth === 'dev') return 'WebSocket connection failed. ' + client.nodeInfo.devAuthHint();
        return 'WebSocket error.';
      },
      traceText: traceText.bind(null, prefs),
      onTrace: traceHook(onTrace)
    });
  }

  // A session's traces for the page, as text, with the chart's pid.
  function traceHook(onTrace) {
    return onTrace ? function(data, pid) { onTrace(root.WPClient.outputFormat.renderOutputData(data), pid); } : null;
  }

  // As the demonstrator's formatStatechartTraceDisplay.
  function traceText(prefs, data, pid) {
    var client = root.WPClient;
    var isLocal = root.WPStudio.toplevel.isLocalNode;
    if (INSPECTION_ONLY.test(client.outputFormat.renderOutputData(data))) return "";
    var text = client.pidFormat.formatDisplayText(
      client.outputFormat.humanizeStatechartTrace(client.outputFormat.renderOutputData(data)), prefs?.hideLocal !== false, isLocal);
    if (!text) return '';
    return pid !== undefined && pid !== null && pid !== ''
      ? client.pidFormat.formatPidDisplay(pid, prefs?.hideLocal !== false, isLocal) + ': ' + text : text;
  }

  // The page's requests to its node, as the demonstrator's requestJson makes
  // them; on a static page a 401 calls onUnauthorized.
  function languageUrl(url, language) {
    if (language !== 'swi') return url;
    var target = new URL(url, root.location.href);
    target.searchParams.set('language', 'swi');
    return target.href;
  }
  function nodeRequest(language, log, onUnauthorized) {
    var client = root.WPClient;
    return function(path, options) {
      return client.httpRequest.requestJson(path, options, {
        host: root.TrinityHost,
        fetch: function(url, init) {
          // A query string on a form POST would hide its body from http_parameters/2.
          if (language === 'swi' && init.method === 'POST') {
            init.headers['X-Web-Prolog-Language'] = language;
            return root.fetch(url, init);
          }
          return root.fetch(languageUrl(url, language), init);
        },
        log: log,
        onUnauthorized: onUnauthorized
      });
    };
  }

  // A session on the page's remote ISOTOPE node, over its HTTP API.
  function isotopeNodeSession(onEvent, log, onUnauthorized, onTrace, language, prefs) {
    var client = root.WPClient;
    return client.isotopeSession.create({
      request: nodeRequest(language, log, onUnauthorized),
      onEvent: onEvent,
      log: log,
      methods: root.SwiWasmNode.methods,
      outputFormat: client.outputFormat,
      describeError: function(event) { return client.outputFormat.describeJsonError(event, !!prefs?.exceptions); },
      traceText: traceText.bind(null, prefs),
      onTrace: traceHook(onTrace)
    });
  }

  // Queries on the page's remote ISOBASE or RELATION node, over /call. A
  // RELATION node gets no program, as in the demonstrator.
  function isobaseNodeSession(log, profile, onUnauthorized, language, prefs) {
    var client = root.WPClient;
    return client.isobaseSession.create({
      request: nodeRequest(language, log, onUnauthorized),
      log: log,
      methods: root.SwiWasmNode.methods,
      describeError: function(json) { return client.outputFormat.describeJsonError(json, !!prefs?.exceptions); },
      loadsProgram: profile !== 'relation'
    });
  }

  function sessionFactory(prefs, node, log, onUnauthorized, onTrace, onActorEvent) {
    if (node.browser) return function(onEvent, sharedDb) { return browserNodeSession(onEvent, log, sharedDb, onTrace, node.language, prefs, node.browserMode); };
    if (node.transport === 'isotope') return function(onEvent) { return isotopeNodeSession(onEvent, log, onUnauthorized, onTrace, node.language, prefs); };
    if (node.transport === 'stateless') return function() { return isobaseNodeSession(log, node.profile, onUnauthorized, node.language, prefs); };
    return function(onEvent) { return actorNodeSession(onEvent, log, node.auth, onTrace, node.statechartInspection,
        node.sessionActorEvents && !root.TrinityHost.localWebHub ? onActorEvent : null, node.language, prefs); };
  }

  // Traces the runtime sends only with statechart inspection on.
  var INSPECTION_ONLY = /^(?:macrostep_complete$|(?:transition_fired|guard_result|datamodel_snapshot|chart_invoked|macrostep_complete)\()/;
  // The demonstrator's TERMINAL_OUTPUT_FLUSH_MS and TERMINAL_OUTPUT_BATCH.
  var OUTPUT_FLUSH_MS = 50;
  var OUTPUT_BATCH = 500;

  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.browserNodeSession = browserNodeSession;
  root.WPStudio.actorNodeSession = actorNodeSession;
  root.WPStudio.isotopeNodeSession = isotopeNodeSession;
  root.WPStudio.isobaseNodeSession = isobaseNodeSession;
  // Decorate rendered text only. Keep the original transcript, links and
  // command history intact, including literal terminal markup in output.
  // Let the browser reflow the display without changing saved terminal text.
  function wrapOutput(div) {
    var walker = root.document.createTreeWalker(div[0], root.NodeFilter.SHOW_TEXT);
    var nodes = [], node;
    while ((node = walker.nextNode())) nodes.push(node);
    nodes.forEach(function(text) {
      // jQuery Terminal uses non-breaking spaces for its fixed-column layout.
      var value = text.data.replace(/\u00a0/g, ' ');
      // Break after complete terms and list elements, not between p(a,b)'s arguments.
      var parts = [], start = 0, depth = 0;
      if (value.includes(',')) {
        for (var i = 0; i < value.length; i++) {
          var c = value[i];
          if (c === '(') depth++;
          if (c === ')' && depth) depth--;
          if (c === ',' && !depth && i + 1 < value.length && !/\s/.test(value[i + 1])) {
            parts.push(value.slice(start, i + 1));
            start = i + 1;
          }
        }
      }
      parts.push(value.slice(start));
      if (parts.length === 1) {
        if (value !== text.data) text.data = value;
        return;
      }
      var fragment = root.document.createDocumentFragment();
      parts.forEach(function(part, index) {
        if (index) fragment.append(root.document.createElement('wbr'));
        fragment.append(part);
      });
      text.replaceWith(fragment);
    });
  }

  function highlight(div) {
    var overlay = root.WPClient.webPrologOverlay?.overlay;
    if (!overlay || !root.CodeMirror?.StringStream || !div[0]) return;
    var walker = root.document.createTreeWalker(div[0], root.NodeFilter.SHOW_TEXT);
    var nodes = [], node;
    while ((node = walker.nextNode())) {
      if (!node.parentElement.closest('a, .wps-predicate')) nodes.push(node);
    }
    nodes.forEach(function(text) {
      var stream = new root.CodeMirror.StringStream(text.data);
      var fragment, offset = 0;
      while (!stream.eol()) {
        var start = stream.pos;
        if (!overlay.token(stream)) continue;
        if (!fragment) fragment = root.document.createDocumentFragment();
        var mark = root.document.createElement('span');
        mark.className = 'wps-predicate';
        mark.textContent = text.data.slice(start, stream.pos);
        fragment.append(text.data.slice(offset, start), mark);
        offset = stream.pos;
      }
      if (fragment) {
        fragment.append(text.data.slice(offset));
        text.replaceWith(fragment);
      }
    });
  }

  root.WPStudio.terminalGreeting = greeting;
  root.WPStudio.components.WpTerminal = {
    name: 'WpTerminal',
    props: {
      prefs: Object, chartPid: String, blocked: String, earlierProgram: Boolean,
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
    emits: ['session-event', 'chart-ended', 'halt-chart', 'load-problem', 'status', 'state-text', 'log', 'unauthorized', 'shared-db-applied', 'statechart-trace'],
    data: function() {
      return {recent: [], longRunning: false, draft: false, state: 'waiting'};
    },
    computed: {
      promptHint: function() {
        if (this.state === 'more') return this.earlierProgram
          ? 'Next uses the previous program. Run again to use your edits.'
          : 'Next (;) or Space for another answer · Stop (Enter) to keep this one';
        if (this.longRunning && this.state === 'running') return this.stateless
          ? 'Still running · Abort cancels the request. The server may continue.'
          : 'Still running · Abort cancels this query';
        return '';
      },
      stateLabel: function() {
        if (this.state === 'starting' && this.node && !this.node.browser) return 'Connecting…';
        return STATE_LABELS[this.state] || '';
      },
      // An ISOBASE node keeps no session: as in the demonstrator, there is
      // nothing to abort or restart.
      stateless: function() { return !!this.node && this.node.transport === 'stateless'; },
      haltTarget: function() { return this.state === 'query' ? this.chartPid : null; },
      canAbort: function() {
        return this.state === 'running' || this.state === 'prompt' || !!this.haltTarget;
      },
      abortTitle: function() {
        if (this.haltTarget) return 'Halt chart ' + this.haltTarget;
        return this.stateless ? 'Cancel the request (the server may continue computing)' : 'Abort the running query';
      },
      canRestart: function() { return !this.stateless && ['waiting', 'starting', 'unsupported', 'disconnected'].indexOf(this.state) < 0; },
      // One meaning per label: a remote node's New session forgets the
      // session's bindings; the browser node's Restart also stops its actors,
      // a running chart among them.
      restartTitle: function() {
        if (this.stateless) return 'An ISOBASE node keeps no session to restart';
        return this.remoteSession ? 'New session: start afresh on the node, forgetting this session\'s bindings'
          : 'Restart browser node: stop its actors and charts and forget its bindings';
      },
      restartLabel: function() { return this.remoteSession ? 'New session' : 'Restart browser node'; },
      remoteSession: function() { return !!(this.node && !this.node.browser); }
    },
    watch: {
      'prefs.links': function(enabled) {
        if (!this.term) return;
        this.term.settings().convertLinks = enabled;
        // The terminal caches link markup by text, including repeated queries.
        this.term.clear_cache();
      },
      // Avoid flashing a hint for short queries or guessing that a goal is blocked.
      state: function(state) {
        root.clearTimeout(this.hintTimer);
        this.longRunning = false;
        if (state === 'running') this.hintTimer = root.setTimeout(() => { this.longRunning = true; }, 1500);
      },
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
        const modeChanged = previous && node.browser && previous.browser && node.browserMode !== previous.browserMode;
        if (!this.toplevel) {
          // Not while disconnected: only Reconnect starts again.
          if (this.state === 'waiting' || modeChanged || (previous && node.language !== previous.language)) this.start();
        } else if (modeChanged || (previous && node.language !== previous.language)) {
          this.disconnect();
          this.term.set_command('');
          this.screen.info(modeChanged
            ? '% Browser execution: ' + (node.browserMode === 'main' ? 'Main thread' : 'Web Worker')
            : node.language === 'swi' ? '% Language: Native SWI-Prolog' : '% Language: Portable Web Prolog');
          this.start();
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
        var decorate = self.prefs?.highlight !== false;
        term.echo(escape(text), Object.assign({exec: false, convertLinks: self.prefs?.links !== false, finalize: function(div) {
          wrapOutput(div);
          if (className) div.addClass(className);
          if (decorate && (!className || className === 'terminal-command')) highlight(div);
        }}, extra || {}));
      };
      var term = $(this.$refs.host).terminal(function(command) {
        var query = command.trim();
        if (self.state === 'query' && query.endsWith('.') && query !== '.') {
          self.recent = [{query: query}].concat(self.recent.filter(function(entry) {
            return entry.query !== query;
          })).slice(0, 50);
        }
        if (self.toplevel) self.toplevel.command(command);
      }, {
        name: 'wps-terminal',
        wrap: false,
        onFlush: function() {
          // Late actor writes leave a partial line. Reset the command editor's
          // column count as well as the visible prompt margin in wp-studio.css.
          if (self.state === 'query' && self.term) self.term.cmd().__set_prompt_margin?.(0);
        },
        tabindex: 0,
        onCommandChange: function(value) { self.draft = !!value.trim(); },
        greetings: false,
        prompt: '',
        echoCommand: false,
        convertLinks: self.prefs?.links !== false,
        exit: false,
        completion: false,
        keypress: function(event) {
          if (self.toplevel && self.toplevel.state === 'more' && (event.which === 59 || event.which === 32)) {
            self.toplevel.next(false);
            return false;
          }
        },
        historyFilter: function(command) {
          return self.state === 'query' && command.trim() !== '' && command.trim() !== ';';
        }
      });
      this.term = root.Vue.markRaw(term);
      this.log = function(kind, message, scope, direction, transport) { self.$emit('log', kind, message, scope, direction, transport); };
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
        function writeStream() { if (streamText) { echo(streamText, null, {newline: false}); streamText = ''; } }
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
      this.flushOutput = function() { flush(true); };
      this.screen = {
        echo: function(text) { queue({kind: 'line', text: String(text)}); },
        command: shown(function(text) { echo(text, 'terminal-command'); }),
        info: shown(function(text) {
          if (self.prefs?.notices !== false) echo(text, 'terminal-system-info', {convertLinks: false});
        }),
        error: shown(function(text) { echo(text, 'wps-terminal-error'); }),
        timing: function(text) { queue({kind: 'timing', text: String(text)}); },
        // Program output as a character stream, as the demonstrator's echoTerminalStream.
        stream: function(text) { queue({kind: 'stream', text: String(text)}); },
        endStream: function() { queue({kind: 'end'}); },
        setPrompt: shown(function(text) { prompt = String(text); term.set_prompt(escape(prompt)); }),
        getPrompt: function() { return prompt; },
        updateLast: shown(function(text) { term.update(-1, escape(text)); }),
        pause: function() { term.pause(); },
        resume: function() {
          flush(true);
          var active = root.document && root.document.activeElement;
          var target = self.eventFocus;
          self.eventFocus = null;
          var navigating = target && self.state !== 'prompt' &&
            (active === target || active === root.document.body || self.$refs.host.contains(active));
          term.resume();
          if (navigating) {
            term.focus(false);
            target.focus({preventScroll: true});
          }
          else if (self.visible) term.focus();
        },
        clear: function() { pending.length = 0; root.clearTimeout(flushTimer); flushTimer = null; term.clear(); },
        state: function(name) { self.setState(name); }
      };
      term.pause();
      // A delayed caret update in jQuery Terminal can refocus its clipboard
      // after Tab has already entered the chart. Yield on explicit navigation
      // and on an input prompt, but keep a pending caret update out of the way.
      this.onChartFocus = function(event) {
        if (!self.$refs.host.contains(event.target)) {
          // A delayed clipboard focus must not steal an editor or Inspector edit.
          self.editFocus = event.target.closest('.wps-chart-area, .CodeMirror') ? event.target : null;
          if (term.enabled()) term.focus(false);
        } else if (self.editFocus && self.state === 'query' && event.target.matches('.cmd-clipboard') &&
                   event.relatedTarget === self.editFocus) {
          self.editFocus.focus({preventScroll: true});
        } else {
          self.editFocus = null;
          if (event.target.matches('.cmd-clipboard') && !term.enabled() &&
              ['query', 'more', 'prompt'].includes(self.state)) term.focus();
        }
      };
      this.onDocument = function(event) {
        if (event.type === 'pointerdown' || event.key === 'Tab') self.editFocus = null;
        // Let the browser move focus instead of inserting a tab in the prompt.
        if (event.key === 'Tab' && event.target.matches('.cmd-clipboard') && self.$refs.host.contains(event.target)) {
          event.stopImmediatePropagation();
          return;
        }
      };
      if (root.document) {
        root.document.addEventListener('focusin', this.onChartFocus);
        root.document.addEventListener('pointerdown', this.onDocument);
        root.document.addEventListener('keydown', this.onDocument, true);
      }
      if (this.node) this.start();
    },
    beforeUnmount: function() {
      root.clearTimeout(this.hintTimer);
      if (root.document) {
        root.document.removeEventListener('focusin', this.onChartFocus);
        root.document.removeEventListener('pointerdown', this.onDocument);
        root.document.removeEventListener('keydown', this.onDocument, true);
      }
      if (this.toplevel) this.toplevel.dispose();
      if (this.screen) this.screen.clear();
      if (this.term) this.term.destroy();
    },
    methods: {
      setState: function(name) {
        // A partial read/1 response must never become the next query.
        if (this.state === 'prompt' && name !== 'prompt' && this.term) this.term.set_command('');
        this.state = name;
        var host = this.$refs.host;
        var input = host && host.querySelector && host.querySelector('textarea');
        if (input) {
          input.setAttribute('aria-label', name === 'prompt' ? 'Prolog response' : name === 'more' ? 'Answer controls' : 'Prolog query');
          if (name === 'more') input.setAttribute('aria-describedby', 'terminal-hint');
          else input.removeAttribute('aria-describedby');
        }
        this.$emit('status', name);
      },
      // Once the node is known: greet (once; not again after Reconnect), then
      // run the loop on its session, or say why this node cannot run queries.
      start: function() {
        var node = this.node;
        this.flushOutput();
        if (node.announcementFailed) {
          this.disconnect('Could not read node capabilities. Check the node and sign-in, then choose Reconnect in the node menu.');
          return;
        }
        if (!this.greeted && this.prefs?.greeting !== false) this.term.echo(greeting(node), {finalize: wrapOutput});
        this.greeted = true;
        if (!node.supported) {
          this.screen.error('% This node announces ' + node.nodeProfileLabel + '. Trinity Studio cannot run queries ' +
            'on it yet; the demonstrator runs this node.');
          this.setState('unsupported');
          return;
        }
        if (node.language === 'swi' && !node.swiLanguage) {
          this.disconnect('SWI-Prolog mode is unavailable here. Choose Portable Web Prolog in Settings.');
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
          preserveSource: node.browser,
          followedPid: function() { return self.chartPid; },
          chartEnded: function(pid) { self.$emit('chart-ended', pid); },
          loadProblem: function(problem) { self.$emit('load-problem', problem); },
          restoreGoal: function(goal) {
            if (!self.term.get_command()) self.term.set_command(goal);
          },
          chart: self.chart ? function() { return self.chart(); } : null,
          sharedDb: function() { return node.browser ? self.sharedDb : null; },
          prefs: self.prefs,
          errorDetail: function() { return self.prefs?.exceptions ? 'exception' : 'short'; },
          createSession: sessionFactory(self.prefs, node, log, function() { self.$emit('unauthorized'); },
            function(text, pid) { self.$emit('statechart-trace', {text: text, pid: pid === undefined || pid === null ? null : String(pid)}); },
            function(event) { self.$emit('session-event', event); }),
          stateless: this.stateless,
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
        this.log('ui', 'Execution mode set to ' + this.node.profileLabel + '.');
        this.screen.info('% Execution mode: ' + this.node.profileLabel);
        this.run();
      },
      // The session ends until Reconnect: after Sign out, or when a static
      // page's node asks for sign-in.
      disconnect: function(message) {
        if (this.toplevel) this.toplevel.dispose();
        this.toplevel = null;
        if (this.term) this.term.pause();
        if (message) this.screen.error('% ' + message);
        this.setState('disconnected');
      },
      focus: function() { if (this.term) this.term.focus(); },
      resize: function() { if (this.term) this.term.resize(); },
      next: function() { if (this.toplevel) this.toplevel.next(false); this.focus(); },
      stop: function() { if (this.toplevel) this.toplevel.command(''); this.focus(); },
      runPrompt: function() {
        if (!this.term || this.state !== 'query') return;
        var line = this.term.get_command();
        if (line.trim()) {
          this.term.set_command('');
          this.term.exec(line);
          this.term.focus();
        }
      },
      recall: function(query) {
        this.term.set_command(query);
        this.term.focus();
      },
      abort: function() {
        if (!this.canAbort) return;
        if (this.haltTarget) this.$emit('halt-chart', this.haltTarget);
        else if (this.toplevel) this.toplevel.abort();
      },
      clear: function() {
        this.screen.clear();
        this.log('ui', 'Terminal cleared.');
        this.focus();
      },
      restart: async function() {
        var session = this.toplevel;
        if (!session || !this.canRestart) return;
        var remote = this.node && !this.node.browser;
        var accepted = remote
          ? await root.WPStudio.confirmAction('Start a new session?', 'The session on ' + this.node.label +
              ' will forget its variable bindings.', 'New session', 'Keep session')
          : await root.WPStudio.confirmAction('Restart the browser node?',
              'This stops all actors and statecharts on the browser node and clears variable bindings.',
              'Restart node', 'Keep running');
        if (accepted && this.toplevel === session && this.canRestart) session.restart();
      },
      // A transition chosen in the diagram: `Pid ! Event.`, typed into the
      // terminal so that it shows as any query does; only when it is ready.
      sendEvent: function(pid, event) {
        if (!this.toplevel || this.state !== 'query') return false;
        var active = root.document && root.document.activeElement;
        this.eventFocus = active && active.matches('.wps-chart-nav') ? active : null;
        this.term.exec(pid + ' ! ' + String(event).trim().replace(/\.\s*$/, '') + '.');
        return true;
      },
      // The shared database pane's Apply: restart the browser node with it.
      applySharedDb: async function(text, label) {
        var what = text === null ? 'its own shared database' : 'the shared database ' + label;
        if (!this.toplevel || !this.canRestart || !this.node.browser) return false;
        var session = this.toplevel;
        if (!await root.WPStudio.confirmAction('Apply and restart?', 'Restarting with ' + what +
          ' stops all browser actors and statecharts and clears variable bindings.', 'Apply and restart', 'Keep running')) return false;
        if (this.toplevel !== session || !this.canRestart) return false;
        this.toplevel.applySharedDb(text, label);
        this.$emit('shared-db-applied', text);
        this.focus();
        return true;
      }
    },
    template: '\
<div class="wps-terminal">\
  <div class="source-toolbar wps-terminal-toolbar" role="toolbar" aria-label="Query controls">\
    <div class="toolbar-group wps-terminal-actions" role="group" aria-label="Queries and history">\
      <slot name="actions"></slot>\
      <wp-query-menu history :items="recent" :ready="state === \'query\'" @run="recall"></wp-query-menu>\
    </div>\
    <div class="toolbar-group wps-answers" role="group" aria-label="Answers">\
      <button id="toolbar-run" type="button" class="ui-button icon-only" :disabled="state !== \'query\' || !draft"\
        aria-label="Run" title="Run the query at the prompt (Enter)" @click="runPrompt"><wp-icon name="play"></wp-icon></button>\
      <button id="terminal-next" type="button" class="ui-button icon-only" :disabled="state !== \'more\'"\
        aria-label="Next" title="Continue to the next answer (; or Space)" @click="next">\
        <wp-icon name="next"></wp-icon><span class="ui-button-label">Next</span></button>\
      <button id="terminal-stop" type="button" class="ui-button icon-only" :disabled="state !== \'more\'"\
        aria-label="Stop" title="Keep this answer and stop searching (Enter)" @click="stop">\
        <wp-icon name="stop"></wp-icon><span class="ui-button-label">Stop</span></button>\
      <button id="terminal-abort" type="button" class="ui-button icon-only" :disabled="!canAbort"\
        :aria-label="haltTarget ? \'Halt chart\' : \'Abort\'" :title="abortTitle" @click="abort">\
        <wp-icon name="abort"></wp-icon><span class="ui-button-label">Abort</span></button>\
    </div>\
    <div class="toolbar-group wps-maintenance" role="group" aria-label="Terminal">\
      <button id="terminal-flush" type="button" class="ui-button icon-only" :disabled="!!blocked || state !== \'query\'"\
        aria-label="Flush" title="Flush the mailbox (flush.)" @click="term.exec(\'flush.\')"><wp-icon name="flush"></wp-icon></button>\
      <button id="terminal-clear" type="button" class="ui-button icon-only" aria-label="Clear the terminal" title="Clear the terminal" @mousedown.prevent.stop @click.stop="clear">\
        <wp-icon name="eraser"></wp-icon><span class="ui-button-label">Clear the terminal</span></button>\
      <button id="terminal-restart" type="button" class="ui-button icon-only" :disabled="!canRestart" :aria-label="restartLabel" :title="restartTitle" @click="restart">\
        <wp-icon :name="remoteSession ? \'plus\' : \'restart\'"></wp-icon><span class="ui-button-label">{{ restartLabel }}</span></button>\
    </div>\
  </div>\
  <slot name="pending"></slot>\
  <div ref="host" class="wps-terminal-host" :data-state="state"></div>\
  <div v-if="promptHint" id="terminal-hint" role="status">{{ promptHint }}</div>\
</div>'
  };
}(typeof window !== 'undefined' ? window : this));
