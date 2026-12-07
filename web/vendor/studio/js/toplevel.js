/* Web Prolog Studio toplevel: the terminal's query loop against a browser
   node session. It follows the demonstrator's terminal (handleTerminalCommand,
   startQuery, finishSuccess, finishFailure, finishError, stopPaging and the
   SWI-WASM worker shell messages) with the same texts: queries end with a full
   stop, `;` or space asks for the next answer and Enter stops, `$Var` refers
   to an earlier binding, src_text(<editor>) sends the SXML editor's text, and
   the editor's program is loaded into a new shell before a query when it has
   changed. No DOM, no jQuery and no Vue: the terminal component supplies a
   screen and a session, so the loop is tested under Node with fakes.

   screen:  echo(text), command(text), info(text), error(text), timing(text),
            setPrompt(text), getPrompt(), updateLast(text), pause(), resume(),
            clear(), state(name)
   session: open(source), query(goal), next(), stop(), abort(), input(text),
            reload(source), quote(text), dispose(); made by createSession(onEvent)
   program: () => {label, kind, text}, the editor's document
   log:     (kind, message, scope, direction), the demonstrator's log() */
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
    var screen = options.screen;
    var program = options.program;
    var setTimer = options.setTimeout || root.setTimeout;
    var clearTimer = options.clearTimeout || root.clearTimeout;
    var isLocal = options.isLocal || function() { return false; };
    var errorDetail = options.errorDetail || function() { return 'short'; };
    var log = options.log || function() {};
    var session = null;
    var generation = 0;
    var loadedSource = '';
    var abortTimer = null;
    var self = {
      state: 'starting',
      bindings: {},
      dollarVars: []
    };

    function setState(name) {
      self.state = name;
      if (screen.state) screen.state(name);
    }

    function display(text) {
      return m.pidFormat.formatDisplayText(text, true, isLocal);
    }

    function loadText() {
      var doc = program();
      return doc && doc.kind === 'prolog' ? m.queryText.stripCommentLines(String(doc.text || '')) : '';
    }

    function ready() {
      setState('query');
      screen.setPrompt(BASE_PROMPT);
      screen.resume();
    }

    function busy() {
      setState('running');
      screen.pause();
    }

    function fail(message) {
      var text = m.outputFormat.errorText(display(message), errorDetail());
      screen.error(text);
      log('error', text, 'query');
      ready();
    }

    function current(gen) { return gen === generation; }

    function openSession(source) {
      var gen = ++generation;
      if (session) session.dispose();
      session = options.createSession(function(event) {
        if (current(gen)) onEvent(event);
      });
      loadedSource = source;
      setState('starting');
      screen.pause();
      return Promise.resolve(session.open(source)).then(function() {
        if (current(gen)) ready();
      }, function(error) {
        if (current(gen)) fail('Could not start the browser node: ' + messageOf(error));
      });
    }

    function messageOf(error) {
      return error && error.message ? error.message : String(error);
    }

    function onEvent(event) {
      if (event.type === 'output') {
        echoOutput(event.data, event.source);
      } else if (event.type === 'prompt') {
        setState('prompt');
        screen.setPrompt(display(String(event.data || '')) + ' ');
        screen.resume();
      } else if (event.type === 'session_replaced') {
        self.bindings = {};
        self.dollarVars = [];
      }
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
        fail('Computation aborted.');
      } else if (message.type === 'stop') {
        ready();
      } else {
        fail(String(message.data || message.type || 'unknown error'));
      }
    }

    function rejected(gen, error) {
      if (!current(gen)) return;
      if (abortTimer) { clearTimer(abortTimer); abortTimer = null; }
      // A Worker shell that rejects a query (a syntax error ends it) is replaced.
      var text = m.outputFormat.errorText(display(messageOf(error)), errorDetail());
      screen.error(text);
      log('error', text, 'query');
      openSession(loadedSource);
    }

    function track(promise) {
      var gen = generation;
      return Promise.resolve(promise).then(function(message) { answer(gen, message); },
        function(error) { rejected(gen, error); });
    }

    function prepare(command) {
      var inspected = m.queryText.rewriteEditorLoadTextAware(command, 'src_text(<editor>)');
      var doc, label;
      if (inspected.invalidCount > 0) {
        screen.error('The <editor> placeholder is only valid as src_text(<editor>).');
        return null;
      }
      if (inspected.count === 0) return command;
      doc = program() || {};
      if (doc.kind !== 'statechart') {
        screen.error('src_text(<editor>) requires an active SXML editor.');
        return null;
      }
      if (!doc.text || String(doc.text).trim() === '') {
        screen.error('The active SXML editor is empty.');
        return null;
      }
      label = String(doc.label || '<scratch-buffer>').replace(/\s+/g, ' ').trim();
      screen.info('% <editor> expanded from "' + label.replace(/"/g, '\\"') + '".');
      return m.queryText.rewriteEditorLoadTextAware(command, 'src_text(' + session.quote(doc.text) + ')').text;
    }

    function startQuery(command) {
      var prepared = prepare(command);
      var gen, goal, missing, source, doc;
      if (prepared === null) return;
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
      goal = m.queryText.expandDollarVars(goal, self.bindings);
      source = loadText();
      busy();
      if (source === loadedSource) {
        track(session.query(goal));
        return;
      }
      doc = program() || {};
      gen = generation;
      Promise.resolve(session.reload(source)).then(function() {
        if (!current(gen)) return;
        loadedSource = source;
        screen.info('% Spawned new session and loaded ' + (doc.label || '<scratch-buffer>'));
        track(session.query(goal));
      }, function(error) {
        if (current(gen)) fail(messageOf(error));
      });
    }

    // Enter while an answer is shown: keep it, ended with a full stop.
    function stopPaging() {
      var shown = String(screen.getPrompt() || '').trim();
      if (shown !== '' && shown !== BASE_PROMPT.trim()) screen.updateLast(shown + '.');
      busy();
      track(session.stop());
    }

    self.start = function() {
      return openSession(loadText());
    };

    // One line typed at the terminal, as the demonstrator handles it.
    self.command = function(line) {
      var text = String(line === undefined || line === null ? '' : line);
      var trimmed = text.trim();
      if (self.state === 'running' || self.state === 'starting') return;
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

    // Abort a running query, restarting the browser node if the runtime does
    // not answer within ABORT_GRACE_MS. The demonstrator replaces only the
    // shell Worker there, which the runtime's session API does not offer.
    self.abort = function() {
      var gen = generation;
      if (self.state !== 'running' && self.state !== 'prompt') return;
      busy();
      Promise.resolve(session.abort()).catch(function() {});
      abortTimer = setTimer(function() {
        abortTimer = null;
        if (!current(gen)) return;
        screen.error('Computation aborted. The browser node did not respond, so it was restarted and its actors were stopped.');
        openSession(loadedSource);
      }, ABORT_GRACE_MS);
    };

    self.restart = function() {
      return openSession(loadedSource);
    };

    self.dispose = function() {
      generation++;
      if (abortTimer) { clearTimer(abortTimer); abortTimer = null; }
      if (session) session.dispose();
      session = null;
    };

    return self;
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

  return {
    isLocalNode: isLocalNode,
    BASE_PROMPT: BASE_PROMPT,
    HELP_TEXT: HELP_TEXT,
    ABORT_GRACE_MS: ABORT_GRACE_MS,
    create: create
  };
}));
