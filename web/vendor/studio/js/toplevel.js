/* Web Prolog Studio toplevel: the terminal's query loop against a node
   session, on the browser node or on a remote ACTOR node. It follows the demonstrator's terminal (handleTerminalCommand,
   startQuery, finishSuccess, finishFailure, finishError, stopPaging and the
   SWI-WASM worker shell messages) with the same texts: queries end with a full
   stop, `;` or space asks for the next answer and Enter stops, `$Var` refers
   to an earlier binding, src_text(<editor>) sends the SXML editor's text, and
   the editor's program is loaded into a new shell before a query when it has
   changed. On the browser node, applySharedDb restarts the node with
   another shared database; Restart and a new shell keep the one it runs.
   No DOM, no jQuery and no Vue: the terminal component supplies a
   screen and a session, so the loop is tested under Node with fakes.

   screen:  echo(text), command(text), info(text), error(text), timing(text),
            setPrompt(text), getPrompt(), updateLast(text), pause(), resume(),
            clear(), state(name); optionally stream(text) and endStream() to
            write program output as a character stream, as the demonstrator's
            echoTerminalStream and endTerminalStream do (without them, whole
            lines are echoed)
   session: open(source), query(goal), next(), stop(), abort(), input(text),
            reload(source), quote(text), dispose(); made by
            createSession(onEvent, sharedDb), with the shared database the
            browser node is to run (null for its own).
            reload resolves false when there was no session to replace yet.
   program: () => {label, kind, text}, the editor's document
   chart:   () => {label, kind, text}, the SXML document that
            src_text(<editor>) sends; without it, the program is used
   sharedDb: () => text, the shared database the browser node starts with,
            or null for the node's own (the default)
   log:     (kind, message, scope, direction), the demonstrator's log()
   abortGraceMs: how long Abort waits before restarting the node; null never
            restarts (remote nodes, as in the demonstrator)
   startError: (message) => text, when the session cannot start
   authHint: (text) => text, an error text with the node's sign-in hint, as
            the demonstrator's formatErrorDisplay adds it */
(function(root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.WPStudio = root.WPStudio || {components: {}};
    root.WPStudio.toplevel = api;
  }
}(typeof window !== 'undefined' ? window : this, function(root) {
  'use strict';

  var BASE_PROMPT = '?- ';
  var HELP_TEXT = ':help\n:clear\n<goal>.\n;\nsrc_text(<editor>)  snapshot the active SXML editor\n';
  // The runtime's Abort reaches ordinary goals, including loops with no I/O
  // (tests/wasm/studio_toplevel_runtime.cjs). If no answer comes within this
  // long, the browser node is restarted instead, as a safety net.
  var ABORT_GRACE_MS = 2000;
  var TIMING_LINE = /^% \d+(?:\.\d+)? seconds elapsed$/;

  function modules(options) {
    var client = options.client || (root.WPClient || {});
    return {
      queryText: client.queryText,
      pidFormat: client.pidFormat,
      outputFormat: client.outputFormat
    };
  }

  function normalizeMarkdownUrlLiterals(text) {
    return String(text || '').replace(
      /(['"])\[(https?:\/\/[^\]]+)\]\((https?:\/\/[^)]+)\)\1/g,
      function(_match, quote, _label, target) { return quote + target + quote; }
    );
  }

  function create(options) {
    var m = modules(options);
    var program = options.program;
    var chart = options.chart || program;
    var setTimer = options.setTimeout || function(fn, ms) { return setTimeout(fn, ms); };
    var clearTimer = options.clearTimeout || function(timer) { clearTimeout(timer); };
    var isLocal = options.isLocal || function() { return false; };
    var errorDetail = options.errorDetail || function() { return 'short'; };
    var log = options.log || function() {};
    var abortGraceMs = options.abortGraceMs === undefined ? ABORT_GRACE_MS : options.abortGraceMs;
    var startError = options.startError || function(message) { return 'Could not start the browser node: ' + message; };
    var authHint = options.authHint || function(text) { return text; };
    var session = null;
    var generation = 0;
    var loadedSource = '';
    var sharedDb = function() {
      var text = options.sharedDb ? options.sharedDb() : null;
      return typeof text === 'string' ? text : null;
    };
    var runningSharedDb = null;
    var abortTimer = null;
    var self = {
      state: 'starting',
      bindings: {},
      dollarVars: []
    };
    // Program output from a remote node is a character stream: write(a),
    // write(b) is "ab". An open line is ended before anything else is shown.
    var streamOpen = false;
    var partialLine = '';
    var screen = streamingScreen(options.screen);

    function streamingScreen(raw) {
      var wrapped = {};
      Object.keys(raw).forEach(function(name) {
        wrapped[name] = ['echo', 'command', 'info', 'error', 'timing', 'updateLast'].indexOf(name) >= 0
          ? function(text) { endStream(); return raw[name](text); }
          : raw[name];
      });
      wrapped.stream = function(text) {
        if (raw.stream) {
          raw.stream(text);
          streamOpen = !/\n$/.test(text);
          return;
        }
        var lines = (partialLine + text).split('\n');
        partialLine = lines.pop();
        lines.forEach(function(line) { raw.echo(line); });
        streamOpen = partialLine !== '';
      };
      return wrapped;
    }

    function endStream() {
      var raw = options.screen;
      if (!streamOpen) return;
      streamOpen = false;
      if (raw.stream) {
        if (raw.endStream) raw.endStream();
        else raw.echo('');
      } else {
        raw.echo(partialLine);
        partialLine = '';
      }
    }

    function setState(name) {
      if (name !== 'running' && name !== 'starting') endStream();
      self.state = name;
      if (screen.state) screen.state(name);
    }

    function display(text) {
      return m.pidFormat.formatDisplayText(text, options.prefs?.hideLocal !== false, isLocal);
    }

    function loadText(doc) {
      doc = doc || program();
      if (!doc || doc.kind !== 'prolog') return '';
      // Keep original line numbers for SWI's file/4 diagnostics in the browser.
      var text = String(doc.text || '');
      return options.preserveSource ? text : m.queryText.stripCommentLines(text);
    }

    function ready() {
      if (self.state === 'running' && options.prefs?.spacing) screen.echo('');
      setState('query');
      screen.setPrompt(BASE_PROMPT);
      screen.resume();
    }

    function busy() {
      setState('running');
      screen.pause();
    }

    function fail(message) {
      var text = authHint(m.outputFormat.errorText(display(message), errorDetail()));
      screen.error(text);
      log('error', text, 'query');
      ready();
    }

    // Worker diagnostics use file/4. Native sessions report the line in
    // the comment-stripped source, so retain the submitted editor snapshot.
    function loadFailed(error, source, command) {
      var raw = messageOf(error);
      var location = /file\('\/worker_user_code\.pl',(\d+),/.exec(raw);
      var syntax = /syntax_error\(([^()]*)\)/.exec(raw);
      var native = /^Session load failed: Syntax error: line (\d+):\s*(.*)$/i.exec(raw);
      var line = location ? Number(location[1]) : 0;
      var detail = syntax ? 'Syntax error (' + syntax[1].replace(/_/g, ' ') + ')' : raw.replace(/^web_prolog_exception:|^Session load failed: /, '');
      if (native) {
        var mapping = {lineOffset: 0};
        if (!options.preserveSource) m.queryText.stripCommentLines(source, mapping);
        line = Number(native[1]) + mapping.lineOffset;
        detail = 'Syntax error (' + native[2].replace(/_/g, ' ') + ')';
      }
      var text = 'Program load failed' + (line ? ' at line ' + line : '') + '. ' + detail +
        (command ? '. Query not run.' : '.');
      screen.error(text);
      log('error', text, 'query');
      if (options.loadProblem) options.loadProblem({source: source, message: text, line: line, fatal: true, severity: 'error'});
    }

    function current(gen) { return gen === generation; }

    // A new session, with the shared database the node runs now unless one
    // is given.
    function openSession(source, shared) {
      var gen = ++generation;
      if (session) session.dispose();
      self.bindings = {};
      self.dollarVars = [];
      if (abortTimer) { clearTimer(abortTimer); abortTimer = null; }
      if (shared !== undefined) runningSharedDb = shared;
      session = options.createSession(function(event) {
        if (current(gen)) onEvent(event);
      }, runningSharedDb);
      loadedSource = source;
      setState('starting');
      screen.pause();
      return Promise.resolve(session.open(source)).then(function() {
        if (current(gen)) ready();
      }, function(error) {
        if (!current(gen)) return;
        if (source && /web_prolog_exception:/.test(messageOf(error))) {
          loadFailed(error, source);
          // A recovered, invalid document must still leave a usable prompt.
          return openSession('');
        }
        loadedSource = null;
        fail(startError(messageOf(error)));
      });
    }

    function messageOf(error) {
      return error && error.message ? error.message : String(error);
    }

    function onEvent(event) {
      if (event.type === 'disconnected') {
        // Invalidate pending replies before they can return a dead session to Ready.
        var lost = 'Connection lost. Choose Reconnect in the node menu.';
        if (self.state === 'running' || self.state === 'prompt') lost += ' The query outcome is unknown.';
        self.dispose();
        self.bindings = {};
        self.dollarVars = [];
        screen.error(lost);
        log('error', lost, 'transport');
        setState('disconnected');
        screen.pause();
      } else if (event.type === 'output') {
        nodeOutput(event);
      } else if (event.type === 'prompt') {
        setState('prompt');
        screen.setPrompt(display(String(event.data || '')) + ' ');
        screen.resume();
      } else if (event.type === 'session_replaced') {
        self.bindings = {};
        self.dollarVars = [];
      } else if (event.type === 'actor_exit' || event.type === 'actor_down') {
        if (options.chartEnded) options.chartEnded(display(String(event.pid)));
        if (event.type === 'actor_exit') return;
        // Another actor ended abnormally, as the demonstrator reports it.
        var text = 'Actor ' + event.pid + ' exited: ' +
          m.outputFormat.describeDownReason(event.reason, errorDetail() === 'exception');
        screen.error(text);
        log('error', text, 'actor');
      }
    }

    // As the demonstrator's queueNodeOutput: a remote node's stdout is a
    // character stream, except a time/1 report, which stays a timing line.
    function nodeOutput(event) {
      if (typeof event.stdout !== 'string') {
        echoOutput(event.data, event.source);
        return;
      }
      var concise = m.outputFormat.conciseSwiWasmOutput(m.outputFormat.renderOutputData(event.stdout));
      var timing = event.kind === 'timing' || /^%\s+\d+(?:\.\d+)? seconds elapsed\s*$/.test(concise);
      if (timing) echoOutput(concise.trimEnd(), 'terminal');
      else screen.stream(display(event.stdout.replace(/\r\n/g, '\n')));
    }

    function echoOutput(data, source) {
      var text = source === 'terminal'
        ? display(String(data))
        : display(m.outputFormat.conciseSwiWasmOutput(m.outputFormat.renderOutputData(data)));
      if (!text) return;
      text.split('\n').forEach(function(line) {
        if (TIMING_LINE.test(line)) screen.timing(line);
        else screen.echo(line);
      });
    }

    function captureBindings(rows) {
      var row = Array.isArray(rows) && rows.length ? rows[0] : null;
      var fresh = {};
      var names;
      if (!row || typeof row !== 'object') return;
      Object.keys(row).forEach(function(key) { fresh[key] = String(row[key]); });
      names = Object.keys(fresh);
      if (names.length === 0) return;
      // Earlier bindings that mention a variable bound now take its new value.
      Object.keys(self.bindings).forEach(function(key) {
        var value = String(self.bindings[key]);
        names.forEach(function(name) {
          value = value.replace(new RegExp('\\b' + name + '\\b', 'g'), String(fresh[name]));
        });
        self.bindings[key] = value;
      });
      names.forEach(function(key) { self.bindings[key] = fresh[key]; });
    }

    function answerText(rows) {
      return !Array.isArray(rows) || rows.length === 0 ? 'true ' : m.pidFormat.formatBindingsRow(rows[0]);
    }

    function answer(gen, message) {
      if (!current(gen)) return;
      if (abortTimer) { clearTimer(abortTimer); abortTimer = null; }
      if (!message) return;
      if (message.type === 'success') {
        captureBindings(message.data);
        if (message.more === true) {
          setState('more');
          screen.setPrompt(display(answerText(message.data)));
          log('success', answerText(message.data).trim(), 'query');
          screen.resume();
          return;
        }
        screen.echo(display(answerText(message.data)).trim() + '.');
        log('success', answerText(message.data).trim() + '.', 'query');
        ready();
      } else if (message.type === 'failure') {
        screen.echo('false.');
        log('failure', 'false.', 'query');
        ready();
      } else if (message.type === 'abort') {
        fail(options.stateless ? 'Request cancelled.' : 'Computation aborted.');
      } else if (message.type === 'stop') {
        ready();
      } else {
        fail(String((options.prefs?.exceptions && message.details) || message.data || message.type || 'unknown error'));
      }
    }

    function restore(command) {
      if (command && options.restoreGoal) options.restoreGoal(command);
    }

    function querySyntax(message, submission) {
      if (!submission) return false;
      var match = /^(?:Syntax error:|(?:The SWI-WASM worker toplevel actor stopped: exception\(error\()?syntax_error\()/i.exec(message);
      if (!match) return false;
      var reason = /syntax_error\(([^()]+)\)/.exec(message);
      var detail = reason ? reason[1].replace(/_/g, ' ') : message.replace(/^Syntax error:\s*/i, '').replace(/operator_/g, 'operator ');
      var text = 'Query syntax error (' + detail + ').';
      screen.error(errorDetail() === 'exception' ? message : text);
      log('error', message, 'query');
      return true;
    }

    function rejected(gen, error, submission) {
      if (!current(gen)) return;
      if (abortTimer) { clearTimer(abortTimer); abortTimer = null; }
      // A Worker shell that rejects a query (a syntax error ends it) is replaced.
      if (querySyntax(messageOf(error), submission)) {
        // Replace only the failed browser shell. Linked actors may already have exited.
        if (session.recoverShell) {
          self.bindings = {};
          self.dollarVars = [];
          return session.recoverShell(loadedSource).then(function() {
            if (!current(gen)) return;
            screen.info('% New Prolog session. Previous variable bindings were cleared.');
            if (submission.chartPid && options.followedPid() !== submission.chartPid) {
              screen.info('% No longer following chart PID ' + submission.chartPid + '. Check the Logger before spawning again.');
            }
            ready();
            restore(submission.command);
          }, function(failure) {
            if (!current(gen)) return;
            loadedSource = null;
            fail('Could not restore the Prolog session. ' + messageOf(failure));
            restore(submission.command);
          });
        }
        var restarting = openSession(loadedSource);
        var replacement = generation;
        return restarting.then(function() {
          if (current(replacement) && self.state === 'query') restore(submission.command);
        });
      }
      var text = authHint(m.outputFormat.errorText(display(messageOf(error)), errorDetail()));
      screen.error(text);
      log('error', text, 'query');
      openSession(loadedSource);
    }

    function failedQueryLoad(error, submission) {
      loadedSource = null;
      loadFailed(error, submission.source, submission.command);
      ready();
      if (options.restoreGoal) options.restoreGoal(submission.command);
    }

    function track(promise, goal, submission) {
      // A compound goal succeeding does not prove that a halt ran.
      var halt = goal && goal.startsWith("statechart_halt") && /^statechart_halt\s*\(\s*(\d+)\s*,\s*(?:[A-Z_]\w*|true|stopped|killed)\s*(?:,\s*\d+(?:\.\d+)?\s*)?\)$/.exec(display(goal));
      var gen = generation;
      return Promise.resolve(promise).then(function(message) {
        // ACTOR and ISOTOPE can defer spawning until the first query.
        if (current(gen) && submission && message && message.type === 'error' &&
            /^Session load failed: /.test(message.data)) {
          failedQueryLoad(message.data, submission);
          return;
        }
        if (current(gen) && message && message.type === 'error' && querySyntax(String(message.data), submission)) {
          if (abortTimer) { clearTimer(abortTimer); abortTimer = null; }
          ready();
          restore(submission.command);
          return;
        }
        if (halt && current(gen) && message && message.type === 'success' && options.chartEnded) options.chartEnded(halt[1]);
        answer(gen, message);
      },
        function(error) { rejected(gen, error, submission); });
    }

    function prepare(command) {
      var inspected = m.queryText.rewriteEditorLoadTextAware(command, 'src_text(<editor>)');
      var doc, label;
      if (inspected.invalidCount > 0) {
        screen.error('The <editor> placeholder is only valid as src_text(<editor>).');
        return null;
      }
      if (inspected.count === 0) return command;
      doc = chart() || {};
      if (doc.kind !== 'statechart') {
        screen.error('src_text(<editor>) requires an active SXML editor.');
        return null;
      }
      if (!doc.text || String(doc.text).trim() === '') {
        screen.error('The active SXML editor is empty.');
        return null;
      }
      if (doc.problem && /\bstatechart_spawn\s*\(/.test(command)) {
        var problem = 'Chart error' + (doc.problem.line ? ' at line ' + doc.problem.line : '') +
          '. ' + doc.problem.message.replace(/[.\s]+$/, '') + '. Query not run.';
        screen.error(problem);
        log('error', problem, 'query');
        return null;
      }
      label = String(doc.label || '<scratch-buffer>').replace(/\s+/g, ' ').trim();
      screen.info('% <editor> expanded from "' + label.replace(/"/g, '\\"') + '".');
      return m.queryText.rewriteEditorLoadTextAware(command, 'src_text(' + session.quote(doc.text) + ')').text;
    }

    function startQuery(command) {
      var prepared = prepare(command);
      var gen, goal, missing, source, doc;
      if (prepared === null) { restore(command); return; }
      goal = m.queryText.escapeNestedPrologNegation(normalizeMarkdownUrlLiterals(prepared.replace(/\s*\.\s*$/, '')));
      self.dollarVars = m.queryText.extractDollarVars(goal);
      missing = m.queryText.unresolvedDollarVars(self.dollarVars, self.bindings);
      if (missing.length > 0) {
        var text = missing.length === 1
          ? 'No previous binding for $' + missing[0] + '.'
          : 'No previous bindings for ' + missing.map(function(name) { return '$' + name; }).join(', ') + '.';
        screen.error(text);
        log('warn', text);
        return;
      }
      log('info', '?- ' + command.trim(), 'goal');
      goal = m.queryText.expandDollarVars(goal, self.bindings);
      doc = program() || {};
      var submission = {command: command, chartPid: options.followedPid && options.followedPid(), source: doc.kind === 'prolog' ? String(doc.text || '') : ''};
      source = loadText(doc);
      busy();
      if (options.loadProblem) options.loadProblem(null);
      if (source === loadedSource) {
        track(session.query(goal), goal, submission);
        return;
      }
      gen = generation;
      Promise.resolve(session.reload(source)).then(function(replaced) {
        if (!current(gen)) return;
        loadedSource = source;
        if (replaced !== false) screen.info('% Spawned new session and loaded ' + (doc.label || '<scratch-buffer>'));
        track(session.query(goal), goal, submission);
      }, function(error) {
        if (!current(gen)) return;
        failedQueryLoad(error, submission);
      });
    }

    // Enter while an answer is shown: keep it, ended with a full stop.
    function stopPaging() {
      var shown = String(screen.getPrompt() || '').trim();
      if (shown !== '' && shown !== BASE_PROMPT.trim()) screen.updateLast(shown + '.');
      busy();
      track(session.stop());
    }

    self.programChanged = function(text) {
      return loadedSource !== (options.preserveSource ? text : m.queryText.stripCommentLines(text));
    };

    self.start = function() {
      return openSession(loadText(), sharedDb());
    };

    // One line typed at the terminal, as the demonstrator handles it.
    self.command = function(line) {
      var text = String(line === undefined || line === null ? '' : line);
      var trimmed = text.trim();
      if (self.state === 'running' || self.state === 'starting' || self.state === 'disconnected') return;
      screen.command(String(screen.getPrompt() || BASE_PROMPT) + text);
      if (self.state === 'prompt') {
        busy();
        screen.setPrompt(BASE_PROMPT);
        session.input(text);
        return;
      }
      if (self.state === 'more') {
        if (trimmed === ';') self.next(true);
        else if (trimmed === '') stopPaging();
        else screen.error('Type ; for the next solution, or press Enter to stop.');
        return;
      }
      if (!trimmed) return;
      if (trimmed === ':help') {
        screen.echo(HELP_TEXT);
        log('ui', 'Terminal help requested.');
        return;
      }
      if (trimmed === ':clear') {
        screen.clear();
        ready();
        return;
      }
      if (!trimmed.endsWith('.')) {
        screen.error('Queries must end with a full stop in the terminal.');
        log('warn', 'Rejected terminal input without trailing full stop.');
        restore(text);
        return;
      }
      startQuery(text);
    };

    // The next answer; echoed is true when the terminal already showed the `;`.
    self.next = function(echoed) {
      if (self.state !== 'more') return;
      if (!echoed) screen.command(String(screen.getPrompt() || '') + ';');
      busy();
      track(session.next());
    };

    // Abort a running query. On the browser node, restart it if the runtime
    // does not answer within ABORT_GRACE_MS. The demonstrator replaces only
    // the shell Worker there, which the runtime's session API does not offer.
    self.abort = function() {
      var gen = generation;
      if (abortTimer || (self.state !== 'running' && self.state !== 'prompt')) return;
      busy();
      Promise.resolve(session.abort()).catch(function() {});
      if (abortGraceMs === null) return;
      abortTimer = setTimer(function() {
        abortTimer = null;
        if (!current(gen)) return;
        screen.error('Computation aborted. The browser node did not respond, so it was restarted and its actors were stopped.');
        openSession(loadedSource);
      }, abortGraceMs);
    };

    self.restart = function() {
      return openSession(loadedSource);
    };

    // Restart the browser node with a shared database (null: its own) and
    // the program. Its actors stop and its bindings are forgotten.
    self.applySharedDb = function(shared, label) {
      var text = typeof shared === 'string' ? shared : null;
      var source = loadText();
      var doc = program() || {};
      var started = openSession(source, text);
      var gen = generation;
      var what = text === null ? 'its own shared database' : 'the shared database ' + (label || '<shared-buffer>');
      self.bindings = {};
      self.dollarVars = [];
      return started.then(function() {
        if (!current(gen) || self.state !== 'query' || loadedSource !== source) return;
        screen.info('% Restarted the browser node with ' + what +
          (source ? ' and loaded ' + (doc.label || '<scratch-buffer>') : ''));
        log('ui', 'Browser node restarted with ' + what + '.');
      });
    };

    self.dispose = function() {
      generation++;
      if (abortTimer) { clearTimer(abortTimer); abortTimer = null; }
      if (session) session.dispose();
      session = null;
    };

    return self;
  }

  // Pids on this page's own node are shown without their node, as in the
  // demonstrator: its configured node or origin, and the address it announces
  // as self_url (window.webPrologNodeSelfUrl, set by the page as there).
  function isLocalNode(url) {
    var host = root.TrinityHost;
    var nodeInfo = root.WPClient && root.WPClient.nodeInfo;
    if (nodeInfo) {
      return nodeInfo.isLocalNode(url, (host && host.nodeBase) || root.location.origin, root.webPrologNodeSelfUrl || '');
    }
    try {
      return new URL(url).origin === new URL((host && host.nodeBase) || root.location.origin).origin;
    } catch (error) {
      return false;
    }
  }

  return {
    isLocalNode: isLocalNode,
    BASE_PROMPT: BASE_PROMPT,
    HELP_TEXT: HELP_TEXT,
    ABORT_GRACE_MS: ABORT_GRACE_MS,
    create: create
  };
}));
