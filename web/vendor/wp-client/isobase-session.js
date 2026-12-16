/* Queries on a remote ISOBASE (or RELATION) node over its stateless /call
   API, following the demonstrator's fetchStatelessSlice: each answer is one
   GET /call with the goal, an offset and a limit of one, and the editor's
   program as src_text when there is one. The node keeps nothing between
   requests, so the next answer asks again with the next offset, Stop sends
   nothing, there is no remote session to abort or restart, and no input prompts.
   A RELATION node gets no program, as in the demonstrator.

   It offers the session interface of web/vendor/studio/js/toplevel.js, like
   actor-session.js and isotope-session.js: open, query, next, stop, abort,
   input, reload, quote and dispose. No DOM and no Vue; requests go through
   the caller's request function (http-request.js's requestJson with the
   page's host).

   options: request(path, options) -> Promise of the node's JSON reply,
            log(kind, message, scope, direction), methods (SwiWasmNode.methods),
            describeError(json) -> text, loadsProgram (false on RELATION) */
(function(root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.WPClient = root.WPClient || {};
    root.WPClient.isobaseSession = api;
  }
}(typeof window !== 'undefined' ? window : this, function() {
  'use strict';

  var LIMIT = 1;   // the demonstrator's solutionLimit

  function create(options) {
    var request = options.request;
    var methods = options.methods;
    var log = options.log || function() {};
    var loadsProgram = options.loadsProgram !== false;
    var source = '';
    var goal = null;
    var offset = 0;
    var pending = null;

    function slice() {
      var params = {goal: goal, format: 'json', offset: String(offset), limit: String(LIMIT)};
      if (loadsProgram && source !== '') params.src_text = source;
      var controller = new AbortController();
      pending = controller;
      return request('/call', {method: 'GET', params: params, signal: controller.signal}).then(function(json) {
        if (controller.signal.aborted) return {type: 'abort'};
        log('transport', JSON.stringify(json, null, 2), 'http', 'response');
        if (json.type === 'success') {
          return {type: 'success', data: Array.isArray(json.data) ? json.data : [], more: !!json.more};
        }
        if (json.type === 'failure') return {type: 'failure'};
        if (json.type === 'error') return {type: 'error', data: options.describeError(json)};
        return {type: 'error', data: 'Unexpected response from node.'};
      }, function(error) {
        if (controller.signal.aborted) return {type: 'abort'};
        return {type: 'error', data: 'Transport failure: ' + (error && error.message ? error.message : String(error))};
      }).finally(function() {
        if (pending === controller) pending = null;
      });
    }

    return {
      open: function(program) {
        source = String(program || '');
        return Promise.resolve();
      },
      query: function(text) {
        goal = text;
        offset = 0;
        return slice();
      },
      next: function() {
        if (goal === null) return Promise.resolve({type: 'error', data: 'No active query.'});
        offset += LIMIT;
        return slice();
      },
      stop: function() {
        goal = null;
        return Promise.resolve({type: 'stop'});
      },
      // A stateless node offers no server-side cancellation endpoint.
      abort: function() {
        if (pending) pending.abort();
        goal = null;
        return Promise.resolve();
      },
      // A stateless node never prompts for input.
      input: function() {},
      // There is no session to replace: the next request carries the program.
      reload: function(program) {
        source = String(program || '');
        return Promise.resolve(false);
      },
      quote: function(text) { return methods.prologQuotedText(text); },
      dispose: function() { if (pending) pending.abort(); goal = null; }
    };
  }

  return {create: create};
}));
