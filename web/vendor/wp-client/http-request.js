/* JSON requests to a node's HTTP API, as the demonstrator makes them: the
   node-relative path resolved against the configured node, GET parameters in
   the query, JSON or form bodies otherwise, the node's credentials mode, a
   logger line for each request, and errors that carry the HTTP status and the
   node's JSON reply. Moved from web/demonstrator.html (requestJson) with
   unchanged behaviour; see docs/EDITOR_UI_PLAN.md (phase 5). No DOM: the
   caller passes the host (TrinityHost), fetch, log and what to do when a
   static page's node answers 401.

   requestJson(path, options, context)
     options: method, params, jsonBody, logScope
     context: host, fetch, log(kind, message, scope, direction), onUnauthorized() */
(function(root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.WPClient = root.WPClient || {};
    root.WPClient.httpRequest = api;
  }
}(typeof window !== 'undefined' ? window : this, function() {
  'use strict';

  function requestJson(path, options, context) {
    var requestOptions = options || {};
    var method = requestOptions.method || "GET";
    var params = requestOptions.params || null;
    var jsonBody = requestOptions.jsonBody;
    var logScope = requestOptions.logScope || "http";
    var host = context.host;
    var url = host.endpoint(path);
    var headers = { Accept: "application/json" };
    var fetchOptions = { method: method, headers: headers, credentials: host.credentials };

    if (requestOptions.signal) fetchOptions.signal = requestOptions.signal;
    if (method === "GET" && params) {
      url += "?" + new URLSearchParams(params).toString();
    } else if (jsonBody !== undefined) {
      headers["Content-Type"] = "application/json; charset=UTF-8";
      fetchOptions.body = JSON.stringify(jsonBody);
    } else if (params) {
      headers["Content-Type"] = "application/x-www-form-urlencoded; charset=UTF-8";
      fetchOptions.body = new URLSearchParams(params).toString();
    }

    context.log("transport", method + " " + url + (method !== "GET" && params ? " body=" + new URLSearchParams(params).toString() : jsonBody !== undefined ? " body=" + JSON.stringify(jsonBody) : ""), logScope, "request");

    return context.fetch(url, fetchOptions).then(function(response) {
      if (response.status === 401 && host.isStatic && context.onUnauthorized) context.onUnauthorized();
      return response.text().then(function(text) {
        var parsed;
        var requestError;
        try {
          parsed = text === "" ? {} : JSON.parse(text);
        } catch (error) {
          requestError = new Error(text || (response.status + " " + response.statusText));
          requestError.status = response.status;
          throw requestError;
        }
        if (!response.ok) {
          requestError = new Error(parsed.data || parsed.message || text || (response.status + " " + response.statusText));
          requestError.status = response.status;
          requestError.json = parsed;
          throw requestError;
        }
        return parsed;
      });
    });
  }

  return {requestJson: requestJson};
}));
