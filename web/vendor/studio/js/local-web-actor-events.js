/* The browser node's own actors in the Studio's sequence diagram
   (docs/LOCAL_WEB_PLAN.md §11.12).

   The native nodes report their actors' events to the home node, and the
   diagram asks the home node for them. The browser node runs its actors as
   Web Workers in this page, and swi-wasm-node reports what they do with
   SwiWasmNode.listenActorEvents, in the vocabulary of swi-prolog-node's node
   events (spawned, sent, undelivered, exit_sent, down, registered). This maps
   each event to the diagram's own, as Deployment/local_web_traffic.pl maps the
   native ones, and the Studio adds it to its diagram directly: no round trip
   through the hub.

   The browser node is the endpoint 'browser:<page origin>', as the nodes
   report a page, and its actor Id is 'Id@browser:<page origin>', as a native
   actor is 'Id@<node origin>'. A pid in a label is shortened as the nodes
   shorten it, using pid@browser, pid@N4 or a local port such as pid@:3097. */
(function(root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LocalWebActorEvents = api;
}(typeof window !== 'undefined' ? window : this, function() {
  'use strict';

  var MAX_TEXT = 160;

  // The arguments of a compound written as Name(A,B,...), split at its top-level commas.
  function args(text) {
    var open = text.indexOf('(');
    if (open < 0 || text.charAt(text.length - 1) !== ')') return null;
    var out = [], depth = 0, quote = '', start = open + 1;
    for (var i = start; i < text.length - 1; i++) {
      var c = text.charAt(i);
      if (quote) {
        if (c === '\\') i++;
        else if (c === quote) quote = '';
      } else if (c === "'" || c === '"' || c === '`') quote = c;
      else if (c === '(' || c === '[' || c === '{') depth++;
      else if (c === ')' || c === ']' || c === '}') depth--;
      else if (c === ',' && depth === 0) { out.push(text.slice(start, i)); start = i + 1; }
    }
    out.push(text.slice(start, text.length - 1));
    return {name: text.slice(0, open), args: out};
  }

  // A goal without its module, as the runtime writes it: :(user,pong) or user:pong.
  function plainGoal(goal) {
    var text = String(goal || '').trim(), c = /^:\(/.test(text) ? args(text) : null;
    if (c && c.args.length === 2) return c.args[1].trim();
    var m = /^[a-z][A-Za-z0-9_]*:(.+)$/.exec(text);
    return m ? m[1] : text;
  }

  // An actor's name, by its goal: the toplevel (whose goal runs its protocol, ptcp/3), or the
  // goal's functor.
  function goalName(goal) {
    var plain = plainGoal(goal), m = /^([a-z][A-Za-z0-9_]*|'(?:[^'\\]|\\.|'')*')/.exec(plain);
    if (!m) return 'actor';
    var name = m[1].charAt(0) === "'" ? m[1].slice(1, -1) : m[1];
    return name === 'ptcp' || name.indexOf('toplevel') >= 0 ? 'toplevel' : name;
  }

  // The goal's first argument, when it is a short atom, string or number: what may tell actors of
  // the same name apart (philosopher('Kant', ...)). As the reporter of the native nodes does.
  function goalArg(goal) {
    var c = args(plainGoal(goal)), a = c && c.args.length ? c.args[0].trim() : '', m;
    if ((m = /^'((?:[^'\\]|\\.|'')*)'$/.exec(a)) || (m = /^"((?:[^"\\]|\\.)*)"$/.exec(a))) a = m[1];
    else if (!/^[a-z][A-Za-z0-9_]*$/.test(a) && !/^-?[0-9]+(\.[0-9]+)?$/.test(a)) return '';
    return a.length <= 24 ? a : '';
  }

  function originOf(url) { try { return new URL(url).origin; } catch (e) { return ''; } }
  function publicNode(url) {
    var m = /^https:\/\/(n\d+)\.elfenbenstornet\.se\/?$/i.exec(url);
    return m ? m[1].toUpperCase() : '';
  }
  function pidLabel(url) {
    try {
      var u = new URL(url);
      return 'pid@' + (publicNode(u.origin) || (/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && u.port ? ':' + u.port : u.host));
    } catch (e) { return 'pid'; }
  }

  function short(text) {
    var t = String(text)
      .replace(/@\(\s*(?:[1-9][0-9]*|main)\s*,\s*localhost\s*\)/g, 'pid@browser')
      .replace(/\b(?:[1-9][0-9]{9}|main)@localhost\b/g, 'pid@browser')
      .replace(/@\(\s*[0-9]+\s*,\s*'([^']+)'\s*\)/g, function(_, url) { return pidLabel(url); })
      .replace(/\b[0-9]+@'([^']+)'/g, function(_, url) { return pidLabel(url); });
    return t.length > MAX_TEXT ? t.slice(0, MAX_TEXT - 1) + '…' : t;
  }

  // An end of an event: an actor ({ep, actor}), a node ({ep}) or the page itself.
  function pidEnd(pid, browser) {
    var text = String(pid || '').trim(), m;
    if ((m = /^@\(\s*([0-9]+|main)\s*,\s*(localhost|'[^']+')\s*\)$/.exec(text))) text = m[1] + '@' + m[2];   // canonical
    if ((m = /^([1-9][0-9]{9}|main)@localhost$/.exec(text))) return {ep: browser, actor: m[1] + '@' + browser};
    if ((m = /^([0-9]+)@'([^']+)'$/.exec(text)) && originOf(m[2])) return {ep: originOf(m[2]), actor: m[1] + '@' + originOf(m[2])};
    return null;
  }
  // Who did something: an actor, or else the browser node itself (system, none).
  function fromEnd(pid, browser) { return pidEnd(pid, browser) || {ep: browser}; }

  function note(e, from, to, kind, dir, what, extra) {
    var out = {t: e.time, from: from.ep, to: to.ep, kind: kind, dir: dir, what: what, layer: 'actor'};
    if (from.actor) out.fromActor = from.actor;
    if (to.actor) out.toActor = to.actor;
    for (var k in extra || {}) out[k] = extra[k];
    return out;
  }

  // The diagram's event for one of swi-wasm-node's actor events, or null for one it does not draw.
  // origin is the page's origin.
  function toDiagram(e, origin) {
    if (!e || typeof e.time !== 'number') return null;
    var browser = 'browser:' + origin, to;
    switch (e.type) {
      case 'spawned':
        to = pidEnd(e.pid, browser);
        if (!to) return null;
        var name = goalName(e.goal), arg = name === 'toplevel' ? '' : goalArg(e.goal);
        return note(e, fromEnd(e.parent, browser), to, 'spawn', 'req',
          name === 'toplevel' ? 'spawn(toplevel)' : short('spawn(' + plainGoal(e.goal) + ')'), arg ? {name: name, arg: arg} : {name: name});
      case 'sent':
        var c = e.from === 'system' && /^down\(/.test(String(e.message)) ? args(String(e.message)) : null;
        if (c && c.args.length === 3) {
          var dead = pidEnd(c.args[0].trim(), browser);
          to = pidEnd(e.pid, browser);
          if (!dead || !to) return null;
          return note(e, dead, to, 'down', 'rep', short('down(' + c.args[2].trim() + ')'));
        }
        if ((to = pidEnd(e.pid, browser))) return note(e, fromEnd(e.from, browser), to, 'send', 'req', short(e.message));
        // A message to Name@Node goes to that node's lifeline: the browser node does not know the pid.
        var service = /^([a-z][A-Za-z0-9_]*|'(?:[^'\\]|\\.)*')\s*@\s*'([^']+)'$/.exec(String(e.to || ''));
        if (service && originOf(service[2])) {
          return note(e, fromEnd(e.from, browser), {ep: originOf(service[2])}, 'send', 'req', short(service[1] + ' ! ' + e.message));
        }
        return null;
      case 'exit_sent':
        to = pidEnd(e.to, browser);
        return to ? note(e, fromEnd(e.from, browser), to, 'exit', 'req', short('exit(' + e.reason + ')')) : null;
      case 'down':
        to = pidEnd(e.pid, browser);
        return to ? note(e, to, to, 'exited', 'rep', short(e.reason)) : null;
      case 'registered':
        to = pidEnd(e.pid, browser);
        return to ? note(e, to, to, 'registered', 'rep', String(e.name), {name: String(e.name)}) : null;
      case 'undelivered':
        var from = fromEnd(e.from, browser);
        return note(e, from, from, 'undelivered', 'rep', short(e.pid + ' ! ' + e.message));
      default:
        return null;   // unregistered, and what a later swi-wasm-node adds
    }
  }

  // Listen to the page's actor events while the returned function is not called, adding each to
  // the diagram (add(list)). Nothing, if this swi-wasm-node does not report its actors.
  function listen(SwiWasmNode, origin, add) {
    if (!SwiWasmNode || typeof SwiWasmNode.listenActorEvents !== 'function') return function() {};
    return SwiWasmNode.listenActorEvents(function(e) {
      var d = toDiagram(e, origin);
      if (d) add([d]);
    });
  }

  return {publicNode: publicNode, toDiagram: toDiagram, listen: listen, goalName: goalName, short: short};
}));
