/* A toplevel session on a remote ACTOR node over its /ws WebSocket, following
   the demonstrator's WebSocket transport (ensureWsConnection, ensureWsSession,
   retireWsSession, handleWsEvent, askCurrentWs, nextSliceWs, stopPagingWs,
   respondToPromptWs and abortWs) with the same commands, timeouts and log
   lines. It offers the session interface of web/vendor/studio/js/toplevel.js:
   open, query, next, stop, abort, input, reload, quote and dispose, where
   query, next and stop resolve to the answer ({type: success|failure|error|
   abort|stop, data, more}). No DOM and no Vue; the caller passes the
   WebSocket class and the formatting, so it is tested under Node.

   As in the demonstrator, the toplevel is spawned for the first query, with
   the program loaded (src_text), and replaced by toplevel_halt and a new
   spawn when the program has changed.

   options: url, WebSocket, onEvent(event), log(kind, message, scope, direction),
            methods (SwiWasmNode.methods: option texts and quoting),
            logFormat, outputFormat,
            describeError(event) -> text, connectError() -> text,
            traceText(data, pid) -> text, setTimeout, clearTimeout;
            optionally onTrace(data, pid) and onDisconnect() for an unexpected close
            onActorEvent(frame) opts into local session events. null clears a retired session.
   events:  output {data, stdout, kind}, prompt {data}, session_replaced,
            actor_down {pid, reason} for another actor's abnormal exit */
(function(root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.WPClient = root.WPClient || {};
    root.WPClient.actorSession = api;
  }
}(typeof window !== 'undefined' ? window : this, function(root) {
  'use strict';

  var SPAWN_TIMEOUT_MS = 5000;
  var RETIRE_TIMEOUT_MS = 5000;
  var OPEN = 1;

  function create(options) {
    var WebSocketClass = options.WebSocket || root.WebSocket;
    var methods = options.methods;
    var onEvent = options.onEvent || function() {};
    var log = options.log || function() {};
    var setTimer = options.setTimeout || function(fn, ms) { return setTimeout(fn, ms); };
    var clearTimer = options.clearTimeout || function(timer) { clearTimeout(timer); };
    var ws = null;
    var socketGeneration = 0;
    var connectPromise = null;
    var pid = null;
    var spawn = null;      // {promise, resolve, reject, timer}
    var retire = null;     // {pid, promise, resolve, timer}
    var pending = null;    // resolves the current query, next or stop
    var prompt = null;     // {pid, ref, data}
    var source = '';
    var disposed = false;

    function forgetSession() {
      if (pid !== null && options.onActorEvent) options.onActorEvent(null);
      pid = null;
    }

    function send(command) {
      if (ws && ws.readyState === OPEN) {
        var ordered = options.logFormat.sortProtocolLogValue(command);
        log('transport', JSON.stringify(ordered, null, 2), 'ws', 'request');
        ws.send(JSON.stringify(ordered));
      }
    }

    function settle(message) {
      var resolve = pending;
      pending = null;
      if (resolve) resolve(message);
    }

    function waitForAnswer() {
      settle({type: 'error', data: 'The query was replaced.'});
      return new Promise(function(resolve) { pending = resolve; });
    }

    function endSpawn() {
      var current = spawn;
      if (current && current.timer) clearTimer(current.timer);
      spawn = null;
      return current;
    }

    function closeSocket() {
      var current;
      socketGeneration++;
      if (retire) {
        if (retire.timer) clearTimer(retire.timer);
        retire.resolve(false);
        retire = null;
      }
      endSpawn();
      if (ws) {
        current = ws;
        ws = null;
        try { current.close(); } catch (error) { /* already closed */ }
      }
      forgetSession();
      prompt = null;
      connectPromise = null;
    }

    function connect() {
      var generation, socket, connected = false;
      if (ws && ws.readyState === OPEN) return Promise.resolve();
      if (connectPromise) return connectPromise;
      closeSocket();
      generation = socketGeneration;
      connectPromise = new Promise(function(resolve, reject) {
        socket = new WebSocketClass(options.url);
        ws = socket;
        socket.onopen = function() {
          if (generation !== socketGeneration) { socket.close(); return; }
          connectPromise = null;
          connected = true;
          log('session', 'ACTOR socket connected.', 'actor');
          resolve();
        };
        socket.onmessage = function(message) {
          var event;
          if (generation !== socketGeneration) return;
          try {
            event = JSON.parse(message.data);
          } catch (error) {
            return;
          }
          if (event.type === 'actor_event') {
            if (options.onActorEvent && pid !== null && String(event.session) === String(pid)) options.onActorEvent(event);
            return;
          }
          log('transport', JSON.stringify(event, null, 2), 'ws', 'response');
          handle(event);
        };
        socket.onerror = function() {
          if (generation !== socketGeneration) return;
          connectPromise = null;
          reject(new Error(options.connectError()));
        };
        socket.onclose = function() {
          var current;
          if (generation !== socketGeneration) return;
          log('session', 'ACTOR socket closed.', 'actor');
          ws = null;
          forgetSession();
          prompt = null;
          connectPromise = null;
          // The demonstrator leaves these waiting; here they end with the socket.
          current = endSpawn();
          if (current) current.reject(new Error('ACTOR socket closed.'));
          settle({type: 'error', data: 'ACTOR socket closed.'});
          if (connected && options.onDisconnect) options.onDisconnect();
        };
      });
      return connectPromise;
    }

    function ensureSession() {
      if (pid !== null) return Promise.resolve(pid);
      if (spawn) return spawn.promise;
      return connect().then(function() {
        var current;
        if (pid !== null) return pid;
        if (spawn) return spawn.promise;
        current = {};
        current.promise = new Promise(function(resolve, reject) {
          current.resolve = resolve;
          current.reject = reject;
        });
        spawn = current;
        var command = {command: 'toplevel_spawn', options: methods.toplevelSpawnOptionsText(source, true)};
        if (options.onActorEvent) command.session_actor_events = true;
        if (options.statechartInspection) command.statechart_inspection = true;
        send(command);
        current.timer = setTimer(function() {
          current.timer = null;
          if (spawn === current) spawn = null;
          current.reject(new Error('Failed to spawn WebSocket toplevel.'));
        }, SPAWN_TIMEOUT_MS);
        return current.promise;
      });
    }

    function completeRetirement(exitedPid) {
      var current = retire;
      if (!current || String(exitedPid) !== String(current.pid)) return false;
      if (current.timer) clearTimer(current.timer);
      retire = null;
      forgetSession();
      prompt = null;
      onEvent({type: 'session_replaced'});
      current.resolve(true);
      return true;
    }

    // Halt the toplevel, if there is one; resolves true when the node confirms.
    function retireSession() {
      var current;
      if (pid === null) return Promise.resolve(true);
      if (retire) return retire.promise;
      current = {pid: pid};
      current.promise = new Promise(function(resolve) {
        current.resolve = resolve;
        send({command: 'toplevel_halt', pid: current.pid});
        current.timer = setTimer(function() {
          current.timer = null;
          log('warn', 'Timed out retiring ACTOR session ' + current.pid + '; reconnecting the socket.', 'actor');
          retire = null;
          closeSocket();
          onEvent({type: 'session_replaced'});
          resolve(false);
        }, RETIRE_TIMEOUT_MS);
      });
      retire = current;
      return current.promise;
    }

    function handle(event) {
      var current, text, reason;
      if ((event.type === 'halted' || event.type === 'down') && completeRetirement(event.pid)) return;
      // A node refuses a reply whose reference is not the current prompt's.
      // The prompt is still pending there, so it stays open for another try.
      if (event.type === 'error' && event.code === 'invalid_prompt_ref') {
        log('warn', 'Input rejected: invalid or missing prompt reference.', 'actor');
        if (prompt) onEvent({type: 'prompt', data: prompt.data});
        return;
      }
      if (event.type === 'spawned') {
        pid = event.pid;
        log('session', 'ACTOR session spawned: ' + event.pid, 'actor');
        current = endSpawn();
        if (current) current.resolve(pid);
        return;
      }
      if (event.type === 'responded' || event.type === 'stop') return;
      if (event.type === 'output') {
        log(event.kind === 'timing' ? 'timing' : 'info', options.outputFormat.renderOutputData(event.data), 'actor');
        onEvent({type: 'output', data: event.data, stdout: event.stdout, kind: event.kind});
        return;
      }
      if (event.type === 'statechart_trace') {
        text = options.traceText(event.data, event.pid || pid);
        if (text) log('trace', text, 'statechart');
        if (options.onTrace) options.onTrace(event.data, event.pid || pid);
        return;
      }
      if (event.type === 'prompt') {
        prompt = {
          pid: event.pid || pid,
          ref: event.prompt_ref === undefined || event.prompt_ref === null ? null : String(event.prompt_ref),
          data: event.data
        };
        onEvent({type: 'prompt', data: event.data});
        return;
      }
      if (event.type === 'success') {
        prompt = null;
        settle({type: 'success', data: Array.isArray(event.data) ? event.data : [], more: !!event.more});
        return;
      }
      if (event.type === 'failure') {
        prompt = null;
        settle({type: 'failure'});
        return;
      }
      if (event.type === 'timeout') {
        settle({type: 'error', data: 'Timeout exceeded'});
        return;
      }
      if (event.type === 'abort') {
        prompt = null;
        settle({type: 'abort'});
        return;
      }
      if (event.type === 'down') {
        if (event.pid === pid) {
          text = 'Toplevel exited: ' + (event.reason || 'terminated');
          log('down', text, 'actor');
          forgetSession();
          prompt = null;
          settle({type: 'error', data: text});
        } else {
          reason = String(event.reason || 'terminated');
          if (reason !== 'true' && reason !== 'normal') onEvent({type: 'actor_down', pid: event.pid, reason: reason});
        }
        return;
      }
      if (event.type === 'error') {
        text = options.describeError(event);
        current = endSpawn();
        if (current) current.reject(new Error('Session load failed: ' + text));
        else settle({type: 'error', data: text});
      }
    }

    function failed(error) {
      return {type: 'error', data: error && error.message ? error.message : String(error)};
    }

    return {
      // The toplevel is spawned for the first query, as in the demonstrator.
      open: function(program) {
        source = String(program || '');
        return Promise.resolve();
      },
      query: function(goal) {
        var answer = waitForAnswer();
        // Abort, replacement or disposal may settle this call while the
        // socket is opening or the node is spawning its first toplevel.
        var request = pending;
        ensureSession().then(function(current) {
          if (pending !== request) return;
          send({command: 'toplevel_call', pid: current, goal: goal,
            options: methods.toplevelCallOptionsText({limit: 1})});
        }, function(error) {
          if (pending === request) settle(failed(error));
        });
        return answer;
      },
      next: function() {
        if (pid === null) return Promise.resolve({type: 'error', data: 'No active WebSocket toplevel.'});
        var answer = waitForAnswer();
        send({command: 'toplevel_next', pid: pid});
        return answer;
      },
      stop: function() {
        settle({type: 'stop'});
        if (pid !== null) {
          send({command: 'toplevel_stop', pid: pid});
          log('session', 'ACTOR paging stopped.', 'actor');
        }
        return Promise.resolve({type: 'stop'});
      },
      abort: function() {
        if (pid === null) settle({type: 'abort'});
        else send({command: 'toplevel_abort', pid: pid});
        return Promise.resolve();
      },
      input: function(text) {
        var target = (prompt && prompt.pid) || pid;
        var trimmed = String(text).trim();
        var reply;
        if (!target) {
          settle({type: 'error', data: 'No active prompt session.'});
          return;
        }
        reply = {command: 'toplevel_respond', pid: target, input: trimmed === '' ? "''" : trimmed};
        if (prompt && prompt.ref !== null) reply.prompt_ref = prompt.ref;
        send(reply);
      },
      // Resolves false when there was no toplevel to replace, so nothing was reloaded yet.
      reload: function(program) {
        var hadSession = pid !== null;
        return retireSession().then(function() {
          source = String(program || '');
          if (!hadSession) return false;
          return ensureSession().then(function() { return true; });
        });
      },
      quote: function(text) { return methods.prologQuotedText(text); },
      dispose: function() {
        disposed = true;
        settle({type: 'stop'});
        closeSocket();
      },
      get pid() { return pid; },
      get disposed() { return disposed; }
    };
  }

  return {SPAWN_TIMEOUT_MS: SPAWN_TIMEOUT_MS, RETIRE_TIMEOUT_MS: RETIRE_TIMEOUT_MS, create: create};
}));
