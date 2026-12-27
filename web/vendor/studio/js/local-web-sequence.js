/* The local Prolog Web's traffic as a sequence diagram (docs/LOCAL_WEB_PLAN.md
   §10 thread 3, §11.9): a lifeline for each endpoint that talked, the browser
   nodes first and then the nodes by port, and an arrow for each message the
   nodes report, in the order of their times, labelled with what it carries
   as the node reported it (spawned(pid@:3098), pid@:3098 ! pong), cut to
   the arrow's length; its tooltip has all of it.
   An arrow's style says what the message is, by its kind, whichever side
   sends it: a request that starts something (spawn, send, rpc, exit, a
   prompt for input, ...) is violet and solid; a reply to an earlier message
   (spawned, answer, success, browser_io_reply, transport_welcome, ...) green
   and dashed; a notice that answers nothing (down, output, halted) blue and
   dotted. A kind not listed here is drawn as a request. Colour and line say
   the same, so the diagram reads without colour, and a key below it says
   which is which. A node calling itself is a loop on its lifeline. A pause of more
   than 200 ms between two messages is shown with its length.
   Two groups of messages can be hidden, to leave the protocol's own picture:
   the handshake a browser node makes with each node it first talks to, and
   terminal I/O (output, prompts and their acknowledgements). A hidden
   message is not drawn, nor counted in a pause, nor a lifeline's reason
   to be there.

   The lifelines can be chosen, hidden and moved, as in Erlang's et viewer.
   Clicking a lifeline's heading chooses it: while any are chosen, only
   the messages to or from a chosen one are drawn. Its × hides the lifeline
   and every message to or from it. Dragging a heading moves the lifeline
   (Alt+Left and Alt+Right from the keyboard; Delete hides it). A line at
   the end of the key lists the hidden lifelines, each of which a click shows
   again, and puts every lifeline back as it was. These choices last as long
   as the page: ports change from one web to the next.

   Lifelines are nodes or actors. With nodes (the default), a lifeline is a
   node or a browser page, and the arrows are what the nodes see cross
   their boundaries. With actors, where the nodes report their actors'
   events (layer actor, Deployment/local_web_traffic.pl), a lifeline is an
   actor: it begins at the arrow that spawns it, or at the top if that came
   earlier, and ends with a cross where the actor stopped, labelled with its
   reason. An actor is named by its registered name, `toplevel`, or its
   goal's functor, with its node below. Messages between actors on one node
   are drawn too. What no actor sends or gets (a browser page, a node's
   rpc) keeps the page's or the node's own lifeline, and an actor's message
   the nodes also report as theirs (send, exit, down) is drawn once, as the
   actor's, where the sender's node reports its actors. A remote spawn goes
   from the actor to the node asked, which spawns the new actor, and its
   reply goes back to the actor that asked. Above the actors, each node's name spans its actors; a
   click folds them into one lifeline for the node, and unfolds it again; what
   a folded node's actors do among themselves is not drawn.
   Some nodes' actors start folded (foldFirst, such as the hub's own, which
   answer the pages' queries). An actor that only starts and ends, sending and
   getting nothing (a node's own protocol messages, named with a $, do not
   count) and spawning no actor that does, is left out with its
   spawn and its end, as are the many a node starts for its own work; the
   key's line counts them and shows them on request.

   It asks the home node for the events (/local-web/traffic, every half
   second while it is wanted), as the hub page's network drawing does. Events
   come from several nodes, each posting its own every quarter second, so they
   are kept sorted by time as they arrive. On the first answer only the last
   half minute's are kept: the home node remembers more.

   No framework. It brings its own styles, in the page's colour variables:
   --link, --accent, --maint, --panel, --fg, --muted, --line, --font-ui. */
(function(root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LocalWebSequence = api;
}(typeof window !== 'undefined' ? window : this, function(root) {
  'use strict';

  var MAX = 500, ROW = 29, HEAD = 36, PAD = 10, GAP_MS = 200, RECENT_MS = 30000, SPAN = 0.75;

  // The groups of messages a reader can hide, by the protocol's names for them.
  var GROUPS = {
    handshake: ['transport_hello', 'transport_welcome'],
    io: ['browser_io_request', 'browser_io_reply', 'io_request', 'io_reply', 'output', 'prompt',
         'toplevel_respond', 'responded']
  };
  // What a message is, by its kind: a reply to an earlier message, a notice that answers
  // nothing, or else a request that starts something. Which side sends it does not matter.
  var REPLIES = ['spawned', 'answer', 'success', 'failure', 'error', 'timeout', 'transport_welcome', 'transport_error',
    'browser_io_reply', 'browser_io_result', 'io_reply', 'toplevel_respond', 'toplevel_reply', 'responded'];
  var NOTICES = ['down', 'toplevel_down', 'output', 'halted', 'statechart_trace', 'exited', 'undelivered'];
  // What a node reports as its own that its actors' events say already: a message, an exit
  // signal or a down notice that an actor sends. (A remote spawn is not: the node asked
  // spawns the actor, and its reply goes back to the actor that asked.)
  var COVERED = ['send', 'exit', 'down'];
  var GROUP_ROW = 18;
  // An arrow's label, before the Studio's font size setting (--ui-font-scale) scales it.
  var LABEL_PX = 11.5;
  function classOf(kind) {
    kind = String(kind);
    return REPLIES.indexOf(kind) >= 0 ? 'rep' : NOTICES.indexOf(kind) >= 0 ? 'note' : 'req';
  }
  function groupOf(kind) {
    for (var g in GROUPS) if (GROUPS[g].indexOf(String(kind)) >= 0) return g;
    return null;
  }

  var CSS = [
    '.lws{position:absolute;inset:0;display:flex;flex-direction:column}',
    '.lws[hidden]{display:none}',
    '.lws-head{position:relative;flex:0 0 ' + HEAD + 'px;border-bottom:1px solid var(--line)}',
    '.lws-col{position:absolute;top:2px;transform:translateX(-50%);text-align:center;white-space:nowrap;line-height:1.2}',
    '.lws-col b{display:block;overflow:hidden;text-overflow:ellipsis;font:650 12px var(--font-ui);color:var(--fg);font-variant-numeric:tabular-nums}',
    '.lws-col b.lws-apart{display:flex;justify-content:center;white-space:pre}',
    '.lws-apart i,.lws-apart em{font-style:normal;min-width:0;overflow:hidden;text-overflow:ellipsis}',
    '.lws-apart i{flex-shrink:1000}',
    '.lws-col span{display:block;overflow:hidden;text-overflow:ellipsis;font:11px var(--font-ui);color:var(--muted)}',
    // A heading is a button that chooses its lifeline, and a handle to drag it by; its × hides it.
    '.lws-name{display:block;max-width:100%;margin:0;padding:2px 5px;border:0;border-radius:4px;background:none;color:inherit;' +
      'font:inherit;text-align:center;cursor:grab;touch-action:none}',
    '.lws-name:hover{background:color-mix(in srgb,var(--link) 9%,transparent)}',
    '.lws-name:focus-visible{outline:2px solid var(--link);outline-offset:1px}',
    '.lws-col.on .lws-name{background:color-mix(in srgb,var(--link) 17%,transparent)}',
    '.lws-col.on b{color:var(--link)}',
    '.lws-x{position:absolute;top:0;right:-13px;width:15px;height:15px;padding:0;border:0;border-radius:50%;background:none;' +
      'color:var(--muted);font:13px/15px var(--font-ui);cursor:pointer;opacity:0}',
    '.lws-x::before{content:"\\00d7"}',
    '.lws-col:hover .lws-x,.lws-x:focus-visible{opacity:1}',
    '.lws-x:hover{color:var(--fg);background:color-mix(in srgb,var(--fg) 10%,transparent)}',
    '.lws-x:focus-visible{outline:2px solid var(--link)}',
    '.lws-col.drag{z-index:2}',
    '.lws-col.drag .lws-name{cursor:grabbing;background:var(--panel);box-shadow:0 1px 5px rgba(0,0,0,.25)}',
    '.lws-col.drag .lws-x{display:none}',
    '.lws-drop{position:absolute;top:3px;bottom:3px;width:2px;margin-left:-1px;border-radius:1px;background:var(--link)}',
    '.lws-body{position:relative;flex:1;min-height:0;overflow-y:auto;overflow-x:hidden}',
    '.lws-body svg{display:block}',
    '.lws-life{stroke:var(--line);stroke-width:1.5;stroke-dasharray:2 4}',
    '.lws-life.on{stroke:var(--link);stroke-opacity:.45;stroke-dasharray:none}',
    '.lws-msg line,.lws-msg path{fill:none;stroke-width:1.6}',
    '.lws-msg.req line,.lws-msg.req path{stroke:var(--link)}',
    '.lws-msg.rep line,.lws-msg.rep path{stroke:var(--accent);stroke-dasharray:5 3}',
    '.lws-msg.note line,.lws-msg.note path{stroke:var(--maint,var(--muted));stroke-dasharray:1.5 3;stroke-linecap:round}',
    '.lws-msg text{font:' + LABEL_PX + 'px var(--font-ui);font-size:calc(' + LABEL_PX + 'px * var(--ui-font-scale,1));fill:var(--fg);paint-order:stroke;stroke:var(--panel);stroke-width:3px;stroke-linejoin:round}',
    // An arrow can be hovered along a wide band, and thickens when it is; its tooltip gives its time.
    '.lws .lws-msg .hit{stroke:transparent;stroke-width:16;stroke-dasharray:none;fill:transparent;pointer-events:all}',
    '.lws .lws-msg:hover line:not(.hit),.lws .lws-msg:hover path:not(.hit){stroke-width:2.8}',
    '.lws .lws-msg:hover text{font-weight:650}',
    '.lws-msg path.lws-head-req{fill:var(--link)}',
    '.lws-msg path.lws-head-rep{fill:var(--accent)}',
    '.lws-msg path.lws-head-note{fill:var(--maint,var(--muted))}',
    '.lws-key{flex:none;display:flex;flex-wrap:wrap;gap:2px 14px;padding:5px 10px;border-top:1px solid var(--line);' +
      'color:var(--muted);font:11px var(--font-ui)}',
    '.lws-key span{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}',
    '.lws-key svg{flex:none}',
    '.lws-key .req line{stroke:var(--link)}',
    '.lws-key .rep line{stroke:var(--accent);stroke-dasharray:5 3}',
    '.lws-key .note line{stroke:var(--maint,var(--muted));stroke-dasharray:1.5 3;stroke-linecap:round}',
    '.lws-key line{stroke-width:1.6}',
    '.lws-key .req path{fill:var(--link)}',
    '.lws-key .rep path{fill:var(--accent)}',
    '.lws-key .note path{fill:var(--maint,var(--muted))}',
    '.lws-lines{margin-left:auto;display:flex;flex-wrap:wrap;align-items:center;gap:2px 6px}',
    '.lws-lines:empty{display:none}',
    '.lws-lines em{font-style:normal;color:var(--fg)}',
    '.lws-lines button{font:11px var(--font-ui);color:var(--link);background:none;border:1px solid var(--line);border-radius:4px;' +
      'padding:0 6px;cursor:pointer}',
    '.lws-lines button:hover{border-color:var(--link)}',
    '.lws-gap line{stroke:var(--line);stroke-width:1;stroke-dasharray:1 3}',
    '.lws-older text{font:11px var(--font-ui);font-size:calc(11px * var(--ui-font-scale,1));fill:var(--muted);font-style:italic}',
    '.lws-gap text{font:10px var(--font-ui);fill:var(--muted);paint-order:stroke;stroke:var(--panel);stroke-width:3px}',
    '.lws-empty{position:absolute;left:0;right:0;top:40%;text-align:center;color:var(--muted);font:12px var(--font-ui);padding:0 16px}',
    '.lws-empty button{display:block;margin:6px auto;padding:5px;border:none;background:transparent;color:var(--accent);text-decoration:underline;font:inherit;cursor:pointer}',
    '.lws-empty[hidden]{display:none}',
    // A node's name above its actors: a button that folds them into one lifeline.
    '.lws-grp{position:absolute;top:1px;height:' + (GROUP_ROW - 3) + 'px;margin:0;padding:0 4px;border:0;border-bottom:1px solid var(--line);' +
      'border-radius:0;background:none;color:var(--muted);font:600 10.5px/' + (GROUP_ROW - 4) + 'px var(--font-ui);' +
      'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}',
    '.lws-grp:hover{color:var(--fg);border-bottom-color:var(--link)}',
    '.lws-grp:focus-visible{outline:2px solid var(--link)}',
    '.lws-grp.folded{color:var(--fg)}',
    '.lws-end line{stroke:var(--fg);stroke-width:1.8}',
    '.lws-end text{font:10.5px var(--font-ui);fill:var(--muted);paint-order:stroke;stroke:var(--panel);stroke-width:3px}'
  ].join('\n');

  function injectStyle(doc) {
    if (!doc || doc.getElementById('lws-style')) return;
    var style = doc.createElement('style');
    style.id = 'lws-style';
    style.textContent = CSS;
    doc.head.appendChild(style);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) {
      return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c];
    });
  }
  function portOf(ep) {
    var m = /:(\d+)\/?$/.exec(String(ep).replace(/^browser:/, ''));
    return m ? +m[1] : 0;
  }
  function seconds(ms) { return '+' + (ms < 10000 ? (ms / 1000).toFixed(2) : Math.round(ms / 1000)) + ' s'; }

  // Studio, then browser workers, then the remote nodes by port.
  function columnOrder(a, b) {
    var sa = a.indexOf('studio:') === 0, sb = b.indexOf('studio:') === 0;
    if (sa !== sb) return sa ? -1 : 1;
    var ba = a.indexOf('browser:') === 0, bb = b.indexOf('browser:') === 0;
    if (ba !== bb) return ba ? -1 : 1;
    return portOf(a) - portOf(b) || (a < b ? -1 : a > b ? 1 : 0);
  }

  // The messages to draw: each its own arrow, in time order, and a pause before a message that
  // comes more than GAP_MS after the last. Two alike are two arrows: a run of the same message may
  // be rounds of a protocol, such as ping-pong's pings with the pongs between them.
  function items(events) {
    var out = [], prev = null;
    events.forEach(function(e) {
      if (prev && e.t - prev.t > GAP_MS) out.push({type: 'gap', ms: e.t - prev.t});
      out.push({type: 'msg', e: e});
      prev = e;
    });
    return out;
  }

  // An actor's lifeline is keyed 'a:' and the actor, Id@Origin.
  function actorKey(key) { return String(key).indexOf('a:') === 0; }
  function actorNode(key) { var a = String(key).slice(2), i = a.indexOf('@'); return i >= 0 ? a.slice(i + 1) : a; }
  function actorId(key) { var a = String(key).slice(2), i = a.indexOf('@'); return i >= 0 ? a.slice(0, i) : a; }

  // options:
  //   box        the element the diagram fills (positioned)
  //   label(ep)  {main, sub} for an endpoint: 'browser:<origin>' or a node's origin
  //   empty()    what to say when there is nothing to draw (optional)
  //   hidden     the groups (GROUPS) not to draw, to begin with (optional)
  //   url        where to ask for the traffic (optional; without it, events come only by add())
  //   active()   whether to ask now, such as while the view is shown (optional)
  //   mode       'nodes' or 'actors': what a lifeline is, to begin with (optional)
  //   foldFirst(node)  whether a node's actors start folded into one lifeline (optional)
  function create(o) {
    var doc = o.box.ownerDocument, win = doc.defaultView || root;
    var events = [], frame = 0, cleared = 0, shownHead = '', shownBody = '', hidden = {};
    // Only the latest MAX events are kept. What an event no longer kept said of its actors (their
    // names, which nodes report them, who spawned whom, who talked) is: an actor keeps its name
    // through a long run. older counts the events no longer kept.
    var older = 0, past = fresh();
    function fresh() { return {names: {}, given: {}, reporting: {}, asked: {}, parent: {}, talking: {}, args: {}, goals: {}, order: []}; }
    // What a spawn says of its actor besides its name: the goal's first argument, the goal, and
    // that it came after the actors spawned before it.
    function spawnFacts(e, args, goals, order) {
      var a = e.toActor;
      if (!a) return;
      if (e.arg !== undefined && e.arg !== '') args[a] = String(e.arg);
      var w = String(e.what || '');
      if (/^spawn\(.*\)$/.test(w) && w !== 'spawn(toplevel)') goals[a] = w.slice(6, -1);
      if (order.indexOf(a) < 0) order.push(a);
    }
    function talks(e) {
      if (e.layer === 'actor' && groupOf(e.kind) !== 'io' && ['send', 'exit', 'down', 'undelivered'].indexOf(String(e.kind)) < 0) return false;
      return !/^'?\$/.test(String(e.what || ''));
    }
    function remember(e) {
      if (e.layer === 'actor') {
        past.reporting[e.from] = past.reporting[e.to] = true;
        if (e.kind === 'registered' && e.name) { past.names[e.fromActor] = e.name; past.given[e.fromActor] = true; }
        else if (e.kind === 'spawn' && e.name && !past.given[e.toActor]) past.names[e.toActor] = e.name;
        if (e.kind === 'spawn') {
          if (e.fromActor && e.toActor) past.parent[e.toActor] = e.fromActor;
          spawnFacts(e, past.args, past.goals, past.order);
          return;
        }
      } else if (e.kind === 'spawn' && e.fromActor) past.asked[e.from + ' ' + e.to] = e.fromActor;
      if (talks(e)) {
        if (e.fromActor) past.talking[e.fromActor] = true;
        if (e.toActor || e.replyTo) past.talking[e.toActor || e.replyTo] = true;
      }
    }
    var last = -1, timer = 0, stopped = false;
    // The reader's lifelines: those chosen, those hidden, and the order the reader gave them.
    var picked = {}, dropped = {}, placed = [], cols = [], x = {}, drag = null, dragged = false, refocus = null, shownLines = '';
    (o.hidden || []).forEach(function(g) { hidden[g] = true; });
    // What a lifeline is, the nodes whose actors are folded into one, and the actors' names.
    var mode = o.mode === 'actors' ? 'actors' : 'nodes', names = {}, groups = [], reporting = {}, anyReporting = false;
    // A node's actors are folded as the reader chose, else as foldFirst says. Actors that only
    // start and end are quiet: left out, unless the reader asks for them.
    var foldChoice = {}, talking = {}, showQuiet = false, heads = {}, apartBy = {}, args = {}, goals = {};
    function folded(node) { return node in foldChoice ? foldChoice[node] : !!(o.foldFirst && o.foldFirst(node)); }
    function quiet(actor) { return !showQuiet && !talking[actor]; }
    injectStyle(doc);

    // An arrow's label is what the message carries, shortened to the room it has, in the size the
    // font size setting gives it (labelFont, read again at each drawing).
    var measurer = null, fitted = new Map(), labelFont = '';
    function readLabelFont() {
      var style = win.getComputedStyle(el), scale = parseFloat(style.getPropertyValue('--ui-font-scale')) || 1;
      var font = (LABEL_PX * scale).toFixed(2) + 'px ' + (style.getPropertyValue('--font-ui') || 'sans-serif');
      if (font !== labelFont) { labelFont = font; fitted.clear(); if (measurer) measurer.font = font; }
    }
    function textWidth(t) {
      if (!measurer) {
        measurer = doc.createElement('canvas').getContext('2d');
        if (measurer) measurer.font = labelFont || LABEL_PX + 'px sans-serif';
      }
      return measurer ? measurer.measureText(t).width : t.length * 6;
    }
    function fit(t, room) {
      room = Math.floor(room);
      var key = room + '|' + t;
      if (fitted.has(key)) return fitted.get(key);
      var out = t;
      if (textWidth(t) > room) {
        var lo = 0, hi = t.length;
        while (lo < hi) { var mid = (lo + hi + 1) >> 1; if (textWidth(t.slice(0, mid) + '…') <= room) lo = mid; else hi = mid - 1; }
        out = lo ? t.slice(0, lo) + '…' : '…';
      }
      if (fitted.size > 4000) fitted.clear();
      fitted.set(key, out);
      return out;
    }

    var el = doc.createElement('div');
    el.className = 'lws';
    var keyLine = function(cls, words, what) {
      return '<span class="' + cls + '" title="' + what + '"><svg width="26" height="8" aria-hidden="true"><line x1="1" x2="18" y1="4" y2="4"/>' +
        '<path d="M25,4 l-7,-3.5 v7 z"/></svg>' + words + '</span>';
    };
    el.innerHTML = '<div class="lws-head"></div><div class="lws-body"></div><div class="lws-empty"></div>' +
      '<div class="lws-key">' +
      keyLine('req', 'request', 'A message that starts something: spawn, send, rpc, exit, monitor, a prompt for input') +
      keyLine('rep', 'reply', 'An answer to an earlier message: spawned, answer, success, failure, a reply to a prompt') +
      keyLine('note', 'notice', 'A message that answers nothing: down, output, halted') + '<div class="lws-lines"></div></div>';
    o.box.appendChild(el);
    var head = el.firstChild, body = head.nextSibling, emptyEl = body.nextSibling, lines = el.querySelector('.lws-lines');

    // Navigate the displayed events without filtering away the surrounding exchange.
    // Keep the event itself selected as earlier reports arrive or the buffer rolls over.
    var selected = null, displayed = [], matches = [], find = doc.createElement('div');
    find.className = 'lws-find';
    find.innerHTML = '<input type="search" placeholder="Find message or PID" aria-label="Find message or PID">' +
      '<output></output><button type="button" aria-label="Previous event" title="Previous event (Shift+Enter)">↑</button>' +
      '<button type="button" aria-label="Next event" title="Next event (Enter)">↓</button>';
    el.insertBefore(find, head);
    var input = find.firstChild, count = input.nextSibling, prev = count.nextSibling, next = prev.nextSibling;
    var detail = doc.createElement('div');
    detail.className = 'lws-detail';
    detail.hidden = true;
    detail.setAttribute('aria-live', 'polite');
    el.insertBefore(detail, emptyEl);
    var kinds = {spawn: 'Spawn', send: 'Send', exit: 'Exit signal', exited: 'Actor exited',
      down: 'Down notice', undelivered: 'Undelivered'};
    function endpoint(e, side) {
      var actor = side === 'from' ? e.fromActor : e.toActor || e.replyTo;
      return actor ? 'a:' + actor : e[side];
    }
    function describe(e) {
      var from = endpoint(e, 'from'), to = endpoint(e, 'to');
      var who = function(ep, role) {
        if (!ep) return '';
        var pid = actorKey(ep) && actorId(ep);
        var label = pid ? esc(labelOf(ep).main) + ' · <code>' + esc(pid) + '</code>' : esc(title(ep));
        var origin = pid ? actorNode(ep).replace(/^browser:/, 'Browser · ') : '';
        return '<div class="lws-party"><span>' + role + '</span><div>' + label +
          (origin ? '<small>' + esc(origin) + '</small>' : '') + '</div>' +
          (pid && o.findPid ? '<button type="button" data-pid="' + esc(pid) +
          '" aria-label="Find PID ' + esc(pid) + ' in Logger" title="Find this PID in Logger">Logger ↗</button>' : '') + '</div>';
      };
      var late = e.kind === 'send' && e.toActor && events.slice(0, events.indexOf(e)).reverse().find(function(other) {
        return (other.kind === 'exited' && other.fromActor === e.toActor) ||
          (other.kind === 'spawn' && other.toActor === e.toActor);
      });
      return '<button type="button" class="lws-close" aria-label="Close event details">×</button><strong>' +
        esc(kinds[e.kind] || e.kind) + '</strong> · ' + new Date(e.t).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3}) +
        '<code>' + esc(e.what || e.kind) + '</code>' +
        (late && late.kind === 'exited' ? '<strong>Sent after the recorded exit.</strong>' : '') +
        who(from, e.kind === 'exited' ? 'Actor' : 'From') +
        (e.kind === 'exited' ? '' : who(to, 'To'));
    }
    function inspect(event, reveal) {
      selected = event;
      var index = matches.indexOf(event);
      count.title = input.value && !matches.length ? 'No matching events' : 'Matching events';
      count.textContent = (index < 0 ? '' : (index + 1) + '/') + matches.length;
      prev.disabled = next.disabled = !matches.length;
      var row = body.querySelector('[data-current]');
      if (row) row.removeAttribute('data-current');
      detail.hidden = !event;
      var html = event ? describe(event) : '';
      if (html !== detailContent) {
        detail.innerHTML = detailContent = html;
        detail.scrollTop = 0;
      }
      if (!event) return;
      row = body.querySelector('[data-row="' + displayed.indexOf(event) + '"]');
      if (row) {
        row.setAttribute('data-current', '');
        if (reveal) row.scrollIntoView({block: 'nearest', inline: 'nearest'});
      }
    }
    var detailContent = '';
    function search(choose) {
      var q = input.value.trim().toLowerCase();
      matches = !q ? displayed : displayed.filter(function(e) {
        var f = endpoint(e, 'from'), t = endpoint(e, 'to');
        return [e.kind, kinds[e.kind], e.what, f && title(f), t && title(t)].join(' ').toLowerCase().includes(q);
      });
      inspect(choose ? (q && matches[0] || null) : matches.includes(selected) ? selected : null, choose);
    }
    function move(step) {
      if (!matches.length) return;
      var i = matches.indexOf(selected);
      if (i < 0 && step < 0) i = 0;
      inspect(matches[(i + step + matches.length) % matches.length], true);
    }
    function closeDetails() { input.value = ''; search(true); input.focus(); }
    prev.onclick = function() { move(-1); };
    next.onclick = function() { move(1); };
    input.oninput = function() { search(true); };
    el.addEventListener('keydown', function(ev) {
      if (ev.key === 'Escape' && (selected || input.value)) { ev.preventDefault(); closeDetails(); }
      else if (ev.target === input && ev.key === 'Enter') { ev.preventDefault(); move(ev.shiftKey ? -1 : 1); }
    });
    detail.onclick = function(ev) {
      if (ev.target.hasAttribute('data-pid')) o.findPid(ev.target.dataset.pid);
      else if (ev.target.closest('.lws-close')) closeDetails();
    };
    body.onclick = function(ev) {
      var row = ev.target.closest('[data-row]');
      if (!row) return;
      input.value = '';
      matches = displayed;
      inspect(displayed[Number(row.dataset.row)], true);
    };

    // Kept sorted by time; an event of the same time goes after those already there.
    function add(list) {
      (list || []).forEach(function(e) {
        if (!e || typeof e.t !== 'number' || e.t < cleared) return;
        // Terminal frames arrive without a trace timestamp. Within one
        // burst, put them just after the latest actor event we received.
        // Using the page clock alone can put a write after its actor exits.
        if (o.separateActors && e.layer === 'actor' && groupOf(e.kind) === 'io') {
          for (var i = events.length - 1; i >= 0; i--) {
            var prior = events[i];
            if (prior.layer !== 'actor' || groupOf(prior.kind) === 'io') continue;
            if (Math.abs(e.t - prior.t) < GAP_MS) e.t = prior.t;
            break;
          }
        }
        var lo = 0, hi = events.length;
        while (lo < hi) { var mid = (lo + hi) >> 1; if (events[mid].t <= e.t) lo = mid + 1; else hi = mid; }
        events.splice(lo, 0, e);
      });
      if (events.length > MAX) {
        var cut = events.splice(0, events.length - MAX);
        cut.forEach(remember);
        older += cut.length;
      }
      schedule();
    }
    function clear() { input.value = ''; selected = null; picked = {}; dropped = {}; placed = []; cleared = Date.now(); events = []; older = 0; past = fresh(); schedule(); }
    function hide(groups) { hidden = {}; (groups || []).forEach(function(g) { hidden[g] = true; }); schedule(); }
    // The events of this mode: the nodes' own reports, or the actors' and what no actor says
    // (none, if no node reports its actors: the diagram says so).
    function inActorMode(e) {
      if (!anyReporting) return false;
      if (e.layer === 'actor') {
        if (e.kind === 'registered') return false;
        if (e.kind === 'spawn' && e.toActor && quiet(e.toActor)) return false;
        if (e.kind === 'exited' && quiet(e.fromActor)) return false;
        return true;
      }
      if (o.separateActors) return false;
      return COVERED.indexOf(String(e.kind)) < 0 || !reporting[e.from];
    }
    // The lifeline an event's end is on: its actor's, unless that actor's node is folded or the
    // actor is quiet.
    function endOf(e, side, view = mode) {
      var a = side === 'from' ? e.fromActor : e.toActor || e.replyTo, ep = side === 'from' ? e.from : e.to;
      return view === 'actors' && a && !folded(ep) && !quiet(a) ? 'a:' + a : ep;
    }
    // What this mode draws, before the reader's choices: what a folded node's actors do among
    // themselves stays inside it, as does a quiet actor's start and end.
    function drawable(e) {
      return mode === 'nodes' ? e.layer !== 'actor' : actorDrawable(e);
    }
    function actorDrawable(e) {
      if (!inActorMode(e)) return false;
      var from = endOf(e, 'from', 'actors');
      return e.layer !== 'actor' || from !== endOf(e, 'to', 'actors') || !!actorKey(from);
    }
    function shown() {
      var only = Object.keys(picked).length > 0;
      return events.filter(function(e) {
        if (!drawable(e)) return false;
        var g = groupOf(e.kind), f = endOf(e, 'from'), t = endOf(e, 'to');
        if ((g && hidden[g]) || dropped[f] || dropped[t]) return false;
        return !only || picked[f] || picked[t];
      });
    }
    // An actor is named by its registered name, or else by its goal's functor (spawn's name).
    // Also the nodes that report their actors, and the actor each remote spawn's reply goes to:
    // the one whose request to that node came last before it.
    function learnNames() {
      var copy = function(o) { return Object.assign({}, o); };
      names = copy(past.names); reporting = copy(past.reporting); anyReporting = Object.keys(reporting).length > 0;
      var given = copy(past.given), asked = copy(past.asked);
      events.forEach(function(e) {
        if (e.layer === 'actor') { reporting[e.from] = true; reporting[e.to] = true; anyReporting = true; }
        else if (e.kind === 'spawn' && e.fromActor) asked[e.from + ' ' + e.to] = e.fromActor;
        else if (e.kind === 'spawned' && !e.toActor && asked[e.to + ' ' + e.from]) e.replyTo = asked[e.to + ' ' + e.from];
      });
      args = copy(past.args); goals = copy(past.goals);
      var order = past.order.slice();
      events.forEach(function(e) {
        if (e.layer !== 'actor') return;
        if (e.kind === 'spawn') spawnFacts(e, args, goals, order);
        if (!e.name) return;
        if (e.kind === 'registered') { names[e.fromActor] = e.name; given[e.fromActor] = true; }
        else if (e.kind === 'spawn' && !given[e.toActor]) names[e.toActor] = e.name;
      });
      // A heading tells an actor apart from the others of its name on its node: by the goal's
      // first argument (philosopher(Kant)) when theirs all differ, else by spawn order (toplevel 2).
      // A registered name is the actor's own.
      heads = {}; apartBy = {};
      var same = {};
      order.forEach(function(a) {
        if (!names[a] || given[a]) return;
        var k = names[a] + ' ' + a.slice(a.indexOf('@') + 1);
        (same[k] = same[k] || []).push(a);
      });
      Object.keys(same).forEach(function(k) {
        var list = same[k], seen = {}, apart = list.every(function(a) {
          var x = args[a];
          if (x === undefined || seen[x]) return false;
          return (seen[x] = true);
        });
        if (list.length > 1) list.forEach(function(a, i) {
          apartBy[a] = apart ? '(' + args[a] + ')' : ' ' + (i + 1);
          heads[a] = names[a] + apartBy[a];
        });
      });
      // An actor talks when it sends or gets a message, an exit signal or a down notice, or a
      // message between nodes is its; and so does an actor that spawns one that talks. A node's
      // own protocol messages, named with a $ ('$call' to a toplevel), are no talk.
      talking = copy(past.talking);
      var parent = copy(past.parent);
      events.forEach(function(e) {
        if (e.layer === 'actor' && e.kind === 'spawn') { if (e.fromActor && e.toActor) parent[e.toActor] = e.fromActor; return; }
        if (!talks(e)) return;
        if (e.fromActor) talking[e.fromActor] = true;
        if (e.toActor || e.replyTo) talking[e.toActor || e.replyTo] = true;
      });
      Object.keys(talking).forEach(function(a) {
        for (var p = parent[a], n = 0; p && !talking[p] && n < 1000; p = parent[p], n++) talking[p] = true;
      });
    }
    // The quiet actors on the nodes whose actors are shown.
    function quietCount() {
      var seen = {};
      events.forEach(function(e) {
        if (e.layer === 'actor' && e.kind === 'spawn' && e.toActor && !talking[e.toActor] && !folded(e.to)) seen[e.toActor] = true;
      });
      return Object.keys(seen).length;
    }
    function labelOf(key) {
      if (actorKey(key)) {
        var a = key.slice(2), node = labelOf(actorNode(key));
        return {main: heads[a] || names[a] || 'pid ' + actorId(key), sub: node.sub ? node.main + ' ' + node.sub : node.main,
                name: names[a], apart: apartBy[a]};
      }
      return o.label ? o.label(key) : {main: key, sub: ''};
    }
    function named(ep) { var l = labelOf(ep); return l.sub ? l.main + ' ' + l.sub : l.main; }
    function title(ep) {
      if (actorKey(ep)) {
        var a = ep.slice(2);
        return 'actor ' + (heads[a] || names[a] || actorId(ep)) + (goals[a] ? ', running ' + goals[a] : '') +
          ' (pid ' + actorId(ep) + ') on ' + actorNode(ep);
      }
      if (ep.indexOf('studio:') === 0) return 'Studio at ' + ep.slice(7);
      return ep.indexOf('browser:') === 0 ? 'browser node at ' + ep.slice(8) : folded(ep) ? ep + ', its actors folded' : ep;
    }
    function nodeOf(key) { return actorKey(key) ? actorNode(key) : key; }

    // The lifelines in the default order, but those the reader has moved in the order given. By
    // default the browser nodes come first, then the nodes by port (columnOrder); an actor comes
    // with its node, after the node's own lifeline, in the order the actors first appear.
    function arrange(list, seen) {
      list.sort(function(a, b) {
        var na = nodeOf(a), nb = nodeOf(b);
        if (na !== nb) return columnOrder(na, nb);
        var aa = actorKey(a), ab = actorKey(b);
        if (aa !== ab) return aa ? 1 : -1;
        return (seen[a] || 0) - (seen[b] || 0);
      });
      if (!placed.length) return list;
      var base = list.slice();
      function rank(ep) { var i = placed.indexOf(ep); return i >= 0 ? i : placed.length + base.indexOf(ep); }
      return list.sort(function(a, b) { return rank(a) - rank(b); });
    }
    function place(order) {
      placed = order.concat(placed.filter(function(ep) { return order.indexOf(ep) < 0; }));
    }
    function pick(ep) { if (picked[ep]) delete picked[ep]; else picked[ep] = true; refocus = ep; schedule(); }
    function drop(ep) { dropped[ep] = true; delete picked[ep]; schedule(); }
    function move(ep, by) {
      var order = cols.slice(), i = order.indexOf(ep), j = i + by;
      if (i < 0 || j < 0 || j >= order.length) return;
      order.splice(i, 1); order.splice(j, 0, ep);
      place(order); refocus = ep; schedule();
    }
    function reset() { picked = {}; dropped = {}; placed = []; foldChoice = {}; schedule(); }
    function fold(node) { foldChoice[node] = !folded(node); refocus = 'g:' + node; schedule(); }
    // The headings are drawn anew (null: the other mode's may be none at all, '').
    function setMode(m) { m = m === 'actors' ? 'actors' : 'nodes'; if (m !== mode) { mode = m; shownHead = null; schedule(); } }
    function colOf(t) { var c = t && t.closest ? t.closest('.lws-col') : null; return c && head.contains(c) ? c : null; }

    // Choosing, hiding and moving by the headings.
    head.addEventListener('click', function(ev) {
      var g = ev.target.closest ? ev.target.closest('.lws-grp') : null;
      if (g && head.contains(g)) { fold(g.getAttribute('data-node')); return; }
      var c = colOf(ev.target);
      if (!c) return;
      if (ev.target.closest('.lws-x')) { drop(c.getAttribute('data-ep')); return; }
      if (dragged) { dragged = false; return; }
      if (ev.target.closest('.lws-name')) pick(c.getAttribute('data-ep'));
    });
    head.addEventListener('keydown', function(ev) {
      var c = colOf(ev.target);
      if (!c || !ev.target.closest('.lws-name')) return;
      var ep = c.getAttribute('data-ep');
      if (ev.altKey && (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight')) { ev.preventDefault(); move(ep, ev.key === 'ArrowLeft' ? -1 : 1); }
      else if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); drop(ep); }
    });
    // Where a dragged heading would go: before the first other lifeline right of the pointer.
    function slot(hx, ep) {
      var others = cols.filter(function(c) { return c !== ep; }), i = 0;
      while (i < others.length && x[others[i]] < hx) i++;
      return {others: others, i: i};
    }
    head.addEventListener('pointerdown', function(ev) {
      var c = colOf(ev.target);
      dragged = false;
      if (!c || ev.button !== 0 || !ev.target.closest('.lws-name') || cols.length < 2) return;
      drag = {ep: c.getAttribute('data-ep'), col: c, x0: ev.clientX, id: ev.pointerId, moved: false, mark: null};
    });
    head.addEventListener('pointermove', function(ev) {
      if (!drag || ev.pointerId !== drag.id) return;
      var dx = ev.clientX - drag.x0;
      if (!drag.moved) {
        if (Math.abs(dx) < 5) return;
        drag.moved = true;
        try { head.setPointerCapture(ev.pointerId); } catch (err) { /* the pointer is gone */ }
        drag.col.classList.add('drag');
        drag.mark = doc.createElement('div');
        drag.mark.className = 'lws-drop';
        head.appendChild(drag.mark);
      }
      drag.col.style.transform = 'translateX(calc(-50% + ' + dx + 'px))';
      var s = slot(ev.clientX - head.getBoundingClientRect().left, drag.ep), rest = s.others;
      var at = !rest.length ? x[drag.ep] : s.i === 0 ? x[rest[0]] - 14 : s.i === rest.length ? x[rest[rest.length - 1]] + 14 :
        (x[rest[s.i - 1]] + x[rest[s.i]]) / 2;
      drag.mark.style.left = at.toFixed(1) + 'px';
    });
    function endDrag(ev, keep) {
      if (!drag || ev.pointerId !== drag.id) return;
      var d = drag;
      drag = null;
      if (!d.moved) return;
      dragged = true;
      if (d.mark) d.mark.remove();
      if (keep) {
        var s = slot(ev.clientX - head.getBoundingClientRect().left, d.ep);
        s.others.splice(s.i, 0, d.ep);
        place(s.others);
        refocus = d.ep;
      }
      shownHead = '';
      schedule();
    }
    head.addEventListener('pointerup', function(ev) { endDrag(ev, true); });
    head.addEventListener('pointercancel', function(ev) { endDrag(ev, false); });

    lines.addEventListener('click', function(ev) {
      var b = ev.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-show')) { delete dropped[b.getAttribute('data-show')]; schedule(); }
      else if (b.hasAttribute('data-quiet')) { showQuiet = !showQuiet; schedule(); }
      else reset();
    });
    function schedule() { if (!frame) frame = win.requestAnimationFrame(function() { frame = 0; draw(); }); }

    function draw() {
      var W = body.clientWidth || o.box.clientWidth;
      if (!W) return;   // not shown: drawn when it is
      readLabelFont();
      learnNames();
      var list = shown(), seen = {};
      // A chosen lifeline stays, with nothing to draw on it, so that it can be unchosen.
      cols = Object.keys(picked).filter(function(ep) {
        return events.some(function(e) { return drawable(e) && (endOf(e, 'from') === ep || endOf(e, 'to') === ep); });
      });
      list.forEach(function(e, i) {
        [endOf(e, 'from'), endOf(e, 'to')].forEach(function(ep) {
          if (cols.indexOf(ep) < 0) cols.push(ep);
          if (!(ep in seen)) seen[ep] = i;
        });
      });
      // A folded node keeps its lifeline, and so the heading that unfolds it, while its actors did
      // anything, though all of it was among themselves (as the browser node's ping-pong is).
      if (mode === 'actors') events.forEach(function(e) {
        if (e.layer !== 'actor') return;
        [e.from, e.to].forEach(function(node) {
          if (!folded(node) || dropped[node] || cols.indexOf(node) >= 0 || (Object.keys(picked).length && !picked[node])) return;
          cols.push(node); seen[node] = list.length;
        });
      });
      arrange(cols, seen);
      // Hidden are only what the reader hid (a group, a lifeline, or not chosen): what a folded
      // node or a quiet actor keeps is not, and is no message between actors.
      var inThisMode = events.filter(drawable).length, actors = events.some(function(e) { return e.layer === 'actor'; });
      emptyEl.hidden = cols.length > 0;
      var emptyText = mode === 'actors' && !actors && events.length && !o.separateActors ?
        'No actors to draw: these nodes do not report their actors\' events. Their swi-prolog-node publishes them from the version with node events on.' :
        inThisMode ? 'The ' + inThisMode + ' messages so far are all hidden.' :
        mode === 'actors' && actors ? 'No messages between actors yet.' :
        o.empty ? o.empty() : 'No messages yet.';
      // Preserve keyboard focus while fresh actor events update the count.
      if (emptyEl.firstChild?.nodeValue !== emptyText) emptyEl.textContent = emptyText;
      var count = !cols.length && !inThisMode && mode === 'nodes' && actors && o.showActors
        ? events.filter(actorDrawable).length : 0;
      var link = emptyEl.firstElementChild;
      if (count) {
        if (!link) {
          link = emptyEl.ownerDocument.createElement('button');
          link.type = 'button';
          link.onclick = o.showActors;
          emptyEl.appendChild(link);
        }
        link.textContent = 'View ' + count + (count === 1 ? ' actor entry' : ' actor entries');
      } else if (link) link.remove();
      // Above the actors, each node's name, spanning its lifelines.
      var top = mode === 'actors' ? GROUP_ROW : 0;
      head.style.flexBasis = (HEAD + top) + 'px';
      // The outer lifelines are SPAN of the width apart, centred; with many, as far apart as
      // equal shares of the width put them, so that the headings still fit.
      var n = cols.length, inner = W - 2 * PAD;
      x = {};
      var span = n > 1 ? inner * Math.max(SPAN, (n - 1) / n) : 0, colW = n > 1 ? span / (n - 1) : inner;
      cols.forEach(function(ep, i) { x[ep] = PAD + (inner - span) / 2 + colW * i; });
      groups = [];
      if (top) {
        cols.forEach(function(ep) {
          var node = nodeOf(ep);
          // The browser node too, whose page reports its own actors (local-web-actor-events.js).
          if (!actorKey(ep) && !folded(ep)) return;
          var grp = groups.filter(function(g) { return g.node === node; })[0];
          if (!grp) groups.push(grp = {node: node, lo: x[ep], hi: x[ep]});
          grp.lo = Math.min(grp.lo, x[ep]); grp.hi = Math.max(grp.hi, x[ep]);
        });
      }
      var half = Math.max(20, Math.min(colW, inner) / 2 - 3);
      var headHtml = groups.map(function(g) {
        var l = labelOf(g.node), lo = Math.max(0, g.lo - half), hi = Math.min(W, g.hi + half), name = l.sub ? l.main + ' ' + l.sub : l.main;
        var f = folded(g.node);
        return '<button type="button" class="lws-grp' + (f ? ' folded' : '') + '" data-node="' + esc(g.node) + '" style="left:' +
          lo.toFixed(1) + 'px;width:' + (hi - lo).toFixed(1) + 'px" aria-expanded="' + !f + '" title="' +
          esc(f ? 'Show ' + name + '\'s actors, a lifeline each' : 'Fold ' + name + '\'s actors into one lifeline') + '">' +
          esc(name) + (f ? ' ▸' : '') + '</button>';
      }).join('') + cols.map(function(ep) {
        var l = labelOf(ep), on = !!picked[ep];
        return '<div class="lws-col' + (on ? ' on' : '') + '" data-ep="' + esc(ep) + '" style="top:' + (2 + top) + 'px;left:' + x[ep].toFixed(1) + 'px;max-width:' +
          Math.max(40, Math.min(colW, 2 * Math.min(x[ep], W - x[ep])) - 4).toFixed(0) + 'px">' +
          '<button type="button" class="lws-name" aria-pressed="' + on + '" title="' + esc(title(ep) + (on ?
            '. Click to show the other lifelines\' messages too' : '. Click to show only the messages to or from it') +
            '; drag to move it (Alt+Left, Alt+Right); Delete hides it') + '">' +
            // What tells an actor apart stays when its heading is too narrow: the name is shortened
            // first, to nothing if need be, and only then what tells it apart.
            (l.apart ? '<b class="lws-apart"><i>' + esc(l.name) + '</i><em>' + esc(l.apart) + '</em></b>' : '<b>' + esc(l.main) + '</b>') + '<span>' + esc(o.actorHint && actorKey(ep) ? actorId(ep) : l.sub || ' ') + '</span></button>' +
          '<button type="button" class="lws-x" aria-label="Hide ' + esc(named(ep)) + '" title="Hide this lifeline and its messages"></button></div>';
      }).join('');
      // Not while a heading is dragged: it is redrawn when it is dropped.
      if (headHtml !== shownHead && !drag) {
        head.innerHTML = headHtml; shownHead = headHtml;
        if (refocus && refocus.indexOf('g:') === 0) {
          var grp = [].filter.call(head.querySelectorAll('.lws-grp'), function(b) { return b.getAttribute('data-node') === refocus.slice(2); })[0];
          if (grp) grp.focus();
        } else if (refocus) {
          var again = [].filter.call(head.querySelectorAll('.lws-col'), function(c) { return c.getAttribute('data-ep') === refocus; })[0];
          if (again) again.querySelector('.lws-name').focus();
        }
      }
      refocus = null;
      var only = Object.keys(picked), off = Object.keys(dropped), nQuiet = mode === 'actors' && anyReporting ? quietCount() : 0;
      var linesHtml = (nQuiet ? '<button type="button" data-quiet aria-pressed="' + showQuiet + '" title="' +
          (showQuiet ? 'Leave out the actors that only start and end' : 'Draw the actors that only start and end, sending and getting nothing') + '">' +
          (showQuiet ? 'Hide ' : 'Show ') + nQuiet + ' quiet actor' + (nQuiet === 1 ? '' : 's') + '</button>' : '') +
        (o.actorHint && mode === 'actors' && n && !only.length ? '<span style="white-space:normal">Select a heading to isolate an actor.</span>' : '') +
        (only.length ? '<em>Only messages to or from ' + esc(only.map(named).join(', ')) + '</em>' : '') +
        (off.length ? '<span>Hidden:</span>' + off.map(function(ep) {
          return '<button type="button" data-show="' + esc(ep) + '" title="Show ' + esc(title(ep)) + ' and its messages again">' + esc(named(ep)) + '</button>';
        }).join('') : '') +
        (only.length || off.length || placed.length ? '<button type="button" class="lws-reset" title="Every lifeline, in the usual order">Show all lifelines</button>' : '');
      if (linesHtml !== shownLines) { lines.innerHTML = linesHtml; shownLines = linesHtml; }

      // Every arrow has a row of the same height. A pause takes no row of its own: its dotted
      // line runs between the arrow before it and this arrow's label, and its length stands left of the lifelines.
      // An actor's lifeline runs from the arrow that spawns it to the cross where it stopped.
      var from = {}, upto = {};
      var y = 6, out = '', pause = 0;
      // Above the first arrow: that the events before it are no longer kept.
      if (older && list.length) {
        y += ROW;
        var said = older + ' earlier event' + (older === 1 ? ' is' : 's are') + ' no longer kept';
        out += '<g class="lws-older"><title>' + esc(said) + ': the diagram keeps the latest ' + MAX + '.</title>' +
          '<text x="' + (W / 2).toFixed(1) + '" y="' + (y - 8) + '" text-anchor="middle">' + esc(fit(said, W - 8)) + '</text></g>';
      }
      var rowIndex = -1;
      items(list).forEach(function(it) {
        if (it.type === 'gap') { pause = it.ms; return; }
        rowIndex++;
        y += ROW;
        if (pause) {
          var py = y - ROW + Math.round((ROW - 14) / 2);
          out += '<g class="lws-gap"><line x1="0" x2="' + W + '" y1="' + py + '" y2="' + py + '"/><text x="3" y="' + (py + 4) + '">' +
            seconds(pause) + '</text></g>';
          pause = 0;
        }
        var e = it.e, cls = classOf(e.kind), f = endOf(e, 'from'), t = endOf(e, 'to'), x1 = x[f], x2 = x[t];
        if (e.layer === 'actor' && e.kind === 'spawn' && actorKey(t) && !(t in from) && !(t in upto)) from[t] = y;
        if (e.layer === 'actor' && e.kind === 'exited' && actorKey(f)) {
          upto[f] = y;
          var why = e.what || 'stopped';
          out += '<g data-row="' + rowIndex + '" class="lws-end" data-ep="' + esc(f) + '"><title>' + esc(named(f) + ' stopped: ' + why) + '</title>' +
            '<line x1="' + (x1 - 5).toFixed(1) + '" x2="' + (x1 + 5).toFixed(1) + '" y1="' + (y - 9) + '" y2="' + (y + 1) + '"/>' +
            '<line x1="' + (x1 - 5).toFixed(1) + '" x2="' + (x1 + 5).toFixed(1) + '" y1="' + (y + 1) + '" y2="' + (y - 9) + '"/>' +
            '<text x="' + (x1 + 9).toFixed(1) + '" y="' + (y - 1) + '">' + esc(fit(why, Math.max(24, W - x1 - 14))) + '</text></g>';
          return;
        }
        // What the message carries, as the node reported it (spawn(ping(30, pid@:3061)), pid@:3063 ! pong),
        // as much of it as fits along the arrow, or beside a node's arrow to itself; all of it in the tooltip.
        var said = e.what || e.kind;
        var room = f === t ? W - x1 - Math.min(18, colW / 2 - 4) - 10 : Math.abs(x2 - x1) - 14;
        // Printed text can use the whole row even on a short arrow.
        var printed = f !== t && (e.kind === 'output' || e.kind === 'io_request') && said !== e.kind;
        // Keep I/O previews short even on wide displays. Keep said for details.
        var preview = said;
        if (GROUPS.io.indexOf(e.kind) >= 0 && said.length > 48) {
          var chars = Array.from(said);
          if (chars.length > 48) preview = chars.slice(0, 47).join('').trimEnd() + '…';
        }
        var cut = fit(preview, Math.max(24, printed ? W - 16 : room));
        var center = (x1 + x2) / 2;
        if (printed) {
          var margin = textWidth(cut) / 2 + 8;
          center = Math.max(margin, Math.min(center, W - margin));
        }
        var label = esc(cut);
        var title = '<title>' + esc(said) + '</title>';
        out += '<g data-row="' + rowIndex + '" class="lws-msg ' + cls + '" data-kind="' + esc(e.kind) + '" data-from="' + esc(f) + '" data-to="' + esc(t) + '">' + title;
        if (f === t) {
          var r = Math.min(18, colW / 2 - 4);
          out += '<rect class="hit" x="' + (x1 - 2).toFixed(1) + '" y="' + (y - 14) + '" width="' + (r + 8 + textWidth(cut)).toFixed(1) + '" height="20"/>' +
            '<path d="M' + x1.toFixed(1) + ',' + (y - 8) + ' h' + r.toFixed(1) + ' v10 h' + (-r + 6).toFixed(1) + '"/>' +
            '<path class="lws-head-' + cls + '" style="stroke:none" d="M' + (x1 + 1).toFixed(1) + ',' + (y + 2) + ' l6,-3.5 v7 z"/>' +
            '<text x="' + (x1 + r + 4).toFixed(1) + '" y="' + (y - 1) + '">' + label + '</text>';
        } else {
          var dir = x2 > x1 ? 1 : -1, tip = x2 - dir * 2;
          out += '<line class="hit" x1="' + x1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y1="' + (y - 5) + '" y2="' + (y - 5) + '"/>' +
            '<line x1="' + (x1 + dir * 2).toFixed(1) + '" x2="' + (tip - dir * 6).toFixed(1) + '" y1="' + y + '" y2="' + y + '"/>' +
            '<path class="lws-head-' + cls + '" style="stroke:none" d="M' + tip.toFixed(1) + ',' + y + ' l' + (-dir * 8) + ',-4 v8 z"/>' +
            '<text x="' + center.toFixed(1) + '" y="' + (y - 4) + '" text-anchor="middle">' + label + '</text>';
        }
        out += '</g>';
      });
      var H = Math.max(y + 14, body.clientHeight);
      var lives = cols.map(function(ep) {
        var y1 = ep in from ? from[ep] : 0, y2 = ep in upto ? upto[ep] - 4 : H;
        return '<line class="lws-life' + (picked[ep] ? ' on' : '') + '" data-ep="' + esc(ep) + '" x1="' + x[ep].toFixed(1) + '" x2="' +
          x[ep].toFixed(1) + '" y1="' + y1 + '" y2="' + y2 + '"/>';
      }).join('');
      // Redrawn only when something changed, so that the arrow being hovered keeps its tooltip.
      // During a resize the previous drawing must shrink immediately. Only the
      // event rows can require scrolling. Keep coordinates in CSS pixels.
      var bodyHtml = '<svg width="100%" height="' + H + '" style="height:100%;min-height:' + (y + 14) + 'px" role="img" aria-label="' +
        esc(list.length + ' messages between ' + cols.length + (mode === 'actors' ? ' lifelines' : ' endpoints') +
          (list.length < inThisMode ? ', ' + (inThisMode - list.length) + ' hidden' : '')) + '">' + lives + out + '</svg>';
      displayed = list;
      if (bodyHtml === shownBody) { search(false); return; }
      // Follow the newest messages, unless the reader has scrolled up to older ones.
      var atEnd = body.scrollTop + body.clientHeight >= body.scrollHeight - 6;
      body.innerHTML = bodyHtml; shownBody = bodyHtml;
      search(false);
      if (atEnd && !selected) body.scrollTop = body.scrollHeight;
    }

    function poll() {
      win.clearTimeout(timer);
      if (stopped || !o.url) return;
      if ((o.active && !o.active()) || doc.hidden) { timer = win.setTimeout(poll, 1500); return; }
      win.fetch(o.url + '?after=' + Math.max(0, last), {cache: 'no-store', credentials: 'omit'})
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(j) {
          if (stopped || !j || !Array.isArray(j.events)) return;
          var first = last < 0, now = Date.now();
          last = j.last;
          add(first ? j.events.filter(function(e) { return now - e.t < RECENT_MS; }) : j.events);
        })
        .catch(function() {})
        .then(function() { if (!stopped) timer = win.setTimeout(poll, 500); });
    }

    var resize = typeof win.ResizeObserver === 'function' ? new win.ResizeObserver(schedule) : null;
    if (resize) resize.observe(body);
    // The font size setting changes --ui-font-scale on the page's root: draw the labels anew.
    var restyle = typeof win.MutationObserver === 'function' ? new win.MutationObserver(schedule) : null;
    if (restyle) restyle.observe(doc.documentElement, {attributes: true, attributeFilter: ['style']});
    schedule();
    poll();

    return {
      add: add, clear: clear, redraw: schedule, hide: hide,
      // The lifelines from left to right, as drawn.
      lifelines: function() { return cols.slice(); },
      count: function() { return events.length; },
      // How many earlier events are no longer kept.
      older: function() { return older; },
      hiddenCount: function() { learnNames(); return events.filter(drawable).length - shown().length; },
      // What a lifeline is: 'nodes' or 'actors'.
      mode: function(m) { if (m !== undefined) setMode(m); return mode; },
      // A lifeline's heading, as drawn: {main, sub}.
      label: function(key) { learnNames(); return labelOf(key); },
      show: function(on) { el.hidden = !on; if (on) schedule(); },
      stop: function() {
        stopped = true; win.clearTimeout(timer);
        if (resize) resize.disconnect(); if (restyle) restyle.disconnect(); if (frame) win.cancelAnimationFrame(frame); el.remove();
      }
    };
  }

  return {create: create, items: items, columnOrder: columnOrder, groups: GROUPS, groupOf: groupOf, classOf: classOf, portOf: portOf,
    covered: COVERED};
}));
