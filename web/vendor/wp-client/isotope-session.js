/* A toplevel session on a remote ISOTOPE node over its HTTP API, following
   the demonstrator's ISOTOPE transport (ensureIsotopeSession,
   spawnIsotopeSession, replaceIsotopeSession, askCurrentIsotope,
   runIsotopeCall, handleIsotopeEvent, pollIsotope, nextSliceIsotope,
   stopPagingIsotope, respondToPromptIsotope, abortIsotopeComputation,
   forgetIsotopeSession and resetIsotopeTransport) with the same requests,
   query generations, prompt references and log lines. As there, a node's
   `timeout` ends only one HTTP wait: the goal keeps running, so the session
   polls again and Abort stays available; a `down` or `session_lost` means the
   node ended the session, so the next query spawns a new one.

   It offers the session interface of web/vendor/studio/js/toplevel.js, like
   actor-session.js: open, query, next, stop, abort, input, reload, quote and
   dispose. No DOM and no Vue; requests go through the caller's request
   function (http-request.js's requestJson with the page's host).

   options: request(path, options) -> Promise of the node's JSON event,
            onEvent(event), log(kind, message, scope, direction),
            methods (SwiWasmNode.methods), outputFormat,
            describeError(event) -> text, traceText(data, pid) -> text;
            optionally onTrace(data, pid) for every statechart trace
   events:  output {data, stdout, kind}, prompt {data}, session_replaced */
(function(root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.WPClient = root.WPClient || {};
    root.WPClient.isotopeSession = api;
  }
}(typeof window !== 'undefined' ? window : this, function() {
  'use strict';

  var SCOPE = 'isotope';

  function create(options) {
    var request = options.request;
    var methods = options.methods;
    var onEvent = options.onEvent || function() {};
    var log = options.log || function() {};
    var pid = null;
    var generation = 0;
    var runningNoticeGeneration = null;
    var pending = null;    // resolves the current query, next or input
    var prompt = null;     // {pid, ref, data}
    var source = '';

    function post(path, params) {
      return request(path, {method: 'POST', logScope: SCOPE, params: params});
    }

    function stale(gen) { return gen !== generation; }

    function settle(message) {
      var resolve = pending;
      pending = null;
      if (resolve) resolve(message);
    }

    function waitForAnswer() {
      settle({type: 'error', data: 'The query was replaced.'});
      return new Promise(function(resolve) { pending = resolve; });
    }

    function failed(error) {
      return {type: 'error', data: error && error.message ? error.message : String(error)};
    }

    function spawn(gen, text) {
      return request('/toplevel_spawn', {
        method: 'POST',
        logScope: SCOPE,
        jsonBody: {options: methods.toplevelSpawnOptionsText(text, true)}
      }).then(function(event) {
        log('transport', JSON.stringify(event, null, 2), SCOPE, 'response');
        if (stale(gen)) {
          throw new Error('stale isotope session');
        }
        if (event.type === 'error' && event.data) {
          throw new Error('Session load failed: ' + options.describeError(event));
        }
        if (event.type !== 'spawned' || !event.pid) {
          throw new Error('Failed to spawn ISOTOPE session.');
        }
        pid = event.pid;
        prompt = null;
        onEvent({type: 'session_replaced'});
        log('session', 'ISOTOPE session spawned: ' + event.pid, SCOPE);
        return pid;
      });
    }

    function halt(retiringPid) {
      if (!retiringPid) return Promise.resolve(null);
      return post('/toplevel_halt', {pid: retiringPid, format: 'json'});
    }

    function forget(endedPid) {
      if (endedPid && pid && String(endedPid) !== String(pid)) return;
      if (pid) log('session', 'ISOTOPE session ended: ' + pid, SCOPE);
      pid = null;
      prompt = null;
    }

    // A request whose reply is a node event, handled unless a newer request owns the query.
    function exchange(path, params, gen) {
      post(path, params).then(function(event) {
        if (stale(gen)) return;
        handle(event, gen);
      }, function(error) {
        if (stale(gen)) return;
        settle(failed(error));
      });
    }

    function poll(gen) {
      if (pid === null) {
        settle({type: 'error', data: 'No active ISOTOPE session.'});
        return;
      }
      exchange('/toplevel_poll', {pid: pid, format: 'json'}, gen);
    }

    function handle(event, gen) {
      var text;
      if (stale(gen)) return;
      log('transport', JSON.stringify(event, null, 2), SCOPE, 'response');
      if (event.type === 'responded') {
        poll(gen);
        return;
      }
      if (event.type === 'output') {
        log(event.kind === 'timing' ? 'timing' : 'info', options.outputFormat.renderOutputData(event.data), SCOPE);
        onEvent({type: 'output', data: event.data, stdout: event.stdout, kind: event.kind});
        poll(gen);
        return;
      }
      if (event.type === 'statechart_trace') {
        text = options.traceText(event.data, event.pid || pid);
        if (text) log('trace', text, 'statechart');
        if (options.onTrace) options.onTrace(event.data, event.pid || pid);
        poll(gen);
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
        // The node's timeout bounds only this HTTP wait. The goal keeps
        // running until it ends, the session's time limit stops it, or the
        // user aborts it, so keep the query active and wait again.
        if (runningNoticeGeneration !== gen) {
          runningNoticeGeneration = gen;
          log('info', 'Still running. Press Abort to interrupt it.', SCOPE);
        }
        poll(gen);
        return;
      }
      if (event.type === 'down' || (event.type === 'error' && event.code === 'session_lost')) {
        // The node ended the session, e.g. at the per-visitor CPU allowance
        // or the idle limit. Its pid is dead: forget it, so that the next
        // query spawns a new session with the current program.
        text = event.type === 'down'
          ? 'The node ended this session, for example at its resource limit. Its private database is gone; the next query starts a new session.'
          : 'The node no longer has this session (it ended or expired). The next query starts a new session.';
        forget(event.pid);
        settle({type: 'error', data: text});
        return;
      }
      if (event.type === 'abort') {
        prompt = null;
        settle({type: 'abort'});
        return;
      }
      if (event.type === 'error') {
        settle({type: 'error', data: options.describeError(event)});
        return;
      }
      settle({type: 'error', data: 'Unexpected response from node.'});
    }

    return {
      // The session is spawned for the first query, as in the demonstrator.
      open: function(program) {
        source = String(program || '');
        return Promise.resolve();
      },
      query: function(goal) {
        var gen = ++generation;
        var answer = waitForAnswer();
        var ready = pid !== null ? Promise.resolve(pid) : spawn(gen, source);
        ready.then(function(current) {
          exchange('/toplevel_call', {pid: current, goal: goal, limit: '1', format: 'json'}, gen);
        }, function(error) {
          if (stale(gen)) return;
          settle(failed(error));
        });
        return answer;
      },
      next: function() {
        if (pid === null) return Promise.resolve({type: 'error', data: 'No active ISOTOPE session.'});
        var answer = waitForAnswer();
        exchange('/toplevel_next', {pid: pid, format: 'json'}, generation);
        return answer;
      },
      stop: function() {
        var gen;
        if (pid === null) return Promise.resolve({type: 'stop'});
        gen = ++generation;
        return post('/toplevel_stop', {pid: pid, format: 'json'}).then(function() {
          if (stale(gen)) return {type: 'stop'};
          log('session', 'ISOTOPE paging stopped.', SCOPE);
          return {type: 'stop'};
        }, function(error) {
          return stale(gen) ? {type: 'stop'} : failed(error);
        });
      },
      // The reply to /toplevel_abort is the query's last event.
      abort: function() {
        if (!pid) return Promise.resolve();
        exchange('/toplevel_abort', {pid: pid, format: 'json'}, ++generation);
        return Promise.resolve();
      },
      input: function(text) {
        var target = (prompt && prompt.pid) || pid;
        var inputTerm = String(text).trim() === '' ? "''" : String(text).trim();
        var gen = generation;
        var params;
        if (!target) {
          settle({type: 'error', data: 'No active prompt session.'});
          return;
        }
        params = {pid: target, input: inputTerm, format: 'json'};
        if (prompt && prompt.ref !== null) params.prompt_ref = prompt.ref;
        post('/toplevel_respond', params).then(function(event) {
          if (stale(gen)) return;
          handle(event, gen);
        }, function(error) {
          if (stale(gen)) return;
          // A node refuses a reply whose reference is not the current
          // prompt's. The prompt is still pending there, so keep it open.
          if (error && error.json && error.json.type === 'error' && error.json.code === 'invalid_prompt_ref') {
            log('warn', 'Input rejected: invalid or missing prompt reference.', SCOPE);
            if (prompt) onEvent({type: 'prompt', data: prompt.data});
            return;
          }
          settle(failed(error));
        });
      },
      // The replacement is live before the old session is retired. A node
      // that predates /toplevel_halt may return 404 there; that must not
      // discard the replacement. Resolves false when there was no session yet.
      reload: function(program) {
        var retiringPid = pid;
        var text = String(program || '');
        if (pid === null) {
          source = text;
          return Promise.resolve(false);
        }
        return spawn(++generation, text).then(function() {
          source = text;
          halt(retiringPid).then(function(event) {
            if (!event || event.type !== 'halted') {
              log('warn', 'Could not confirm retirement of ISOTOPE session ' + retiringPid + '.', SCOPE);
            }
          }).catch(function(error) {
            log('warn', 'Could not retire ISOTOPE session ' + retiringPid +
              "; the node's idle-session cleanup will reclaim it. " + error.message, SCOPE);
          });
          return true;
        });
      },
      quote: function(text) { return methods.prologQuotedText(text); },
      // As resetIsotopeTransport: the session is halted, best effort.
      dispose: function() {
        if (pid) log('session', 'ISOTOPE session reset: ' + pid, SCOPE);
        generation++;
        halt(pid).catch(function() {});
        pid = null;
        prompt = null;
        settle({type: 'stop'});
      },
      get pid() { return pid; }
    };
  }

  return {create: create};
}));
