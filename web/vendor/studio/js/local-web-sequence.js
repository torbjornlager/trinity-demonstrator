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
  var NOTICES = ['down', 'toplevel_down', 'output', 'halted', 'statechart_trace'];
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
    '.lws-msg text{font:10.5px var(--font-ui);fill:var(--fg);paint-order:stroke;stroke:var(--panel);stroke-width:3px;stroke-linejoin:round}',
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
    '.lws-gap text{font:10px var(--font-ui);fill:var(--muted);paint-order:stroke;stroke:var(--panel);stroke-width:3px}',
    '.lws-empty{position:absolute;left:0;right:0;top:40%;text-align:center;color:var(--muted);font:12px var(--font-ui);padding:0 16px}',
    '.lws-empty[hidden]{display:none}'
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

  // The browser nodes first, then the nodes by port.
  function columnOrder(a, b) {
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

  // options:
  //   box        the element the diagram fills (positioned)
  //   label(ep)  {main, sub} for an endpoint: 'browser:<origin>' or a node's origin
  //   empty()    what to say when there is nothing to draw (optional)
  //   hidden     the groups (GROUPS) not to draw, to begin with (optional)
  //   url        where to ask for the traffic (optional; without it, events come only by add())
  //   active()   whether to ask now, such as while the view is shown (optional)
  function create(o) {
    var doc = o.box.ownerDocument, win = doc.defaultView || root;
    var events = [], frame = 0, cleared = 0, shownHead = '', shownBody = '', hidden = {};
    var last = -1, timer = 0, stopped = false;
    // The reader's lifelines: those chosen, those hidden, and the order the reader gave them.
    var picked = {}, dropped = {}, placed = [], cols = [], x = {}, drag = null, dragged = false, refocus = null, shownLines = '';
    (o.hidden || []).forEach(function(g) { hidden[g] = true; });
    injectStyle(doc);

    // An arrow's label is what the message carries, shortened to the room it has.
    var measurer = null, fitted = new Map();
    function textWidth(t) {
      if (!measurer) {
        measurer = doc.createElement('canvas').getContext('2d');
        if (measurer) measurer.font = '10.5px ' + (win.getComputedStyle(el).getPropertyValue('--font-ui') || 'sans-serif');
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

    // Kept sorted by time; an event of the same time goes after those already there.
    function add(list) {
      (list || []).forEach(function(e) {
        if (!e || typeof e.t !== 'number' || e.t < cleared) return;
        var lo = 0, hi = events.length;
        while (lo < hi) { var mid = (lo + hi) >> 1; if (events[mid].t <= e.t) lo = mid + 1; else hi = mid; }
        events.splice(lo, 0, e);
      });
      if (events.length > MAX) events.splice(0, events.length - MAX);
      schedule();
    }
    function clear() { cleared = Date.now(); events = []; schedule(); }
    function hide(groups) { hidden = {}; (groups || []).forEach(function(g) { hidden[g] = true; }); schedule(); }
    function shown() {
      var only = Object.keys(picked).length > 0;
      return events.filter(function(e) {
        var g = groupOf(e.kind);
        if ((g && hidden[g]) || dropped[e.from] || dropped[e.to]) return false;
        return !only || picked[e.from] || picked[e.to];
      });
    }
    function named(ep) { var l = o.label ? o.label(ep) : {main: ep, sub: ''}; return l.sub ? l.main + ' ' + l.sub : l.main; }
    function title(ep) { return ep.indexOf('browser:') === 0 ? 'browser node at ' + ep.slice(8) : ep; }

    // The lifelines in the default order (columnOrder), but those the reader has moved in the order given.
    function arrange(list) {
      list.sort(columnOrder);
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
    function reset() { picked = {}; dropped = {}; placed = []; schedule(); }
    function colOf(t) { var c = t && t.closest ? t.closest('.lws-col') : null; return c && head.contains(c) ? c : null; }

    // Choosing, hiding and moving by the headings.
    head.addEventListener('click', function(ev) {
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
      else reset();
    });
    function schedule() { if (!frame) frame = win.requestAnimationFrame(function() { frame = 0; draw(); }); }

    function draw() {
      var W = body.clientWidth || o.box.clientWidth;
      if (!W) return;   // not shown: drawn when it is
      var list = shown();
      // A chosen lifeline stays, with nothing to draw on it, so that it can be unchosen.
      cols = Object.keys(picked).filter(function(ep) { return events.some(function(e) { return e.from === ep || e.to === ep; }); });
      list.forEach(function(e) { [e.from, e.to].forEach(function(ep) { if (cols.indexOf(ep) < 0) cols.push(ep); }); });
      arrange(cols);
      emptyEl.hidden = cols.length > 0;
      emptyEl.textContent = events.length ? 'The ' + events.length + ' messages so far are all hidden.' :
        o.empty ? o.empty() : 'No messages yet.';
      // The outer lifelines are SPAN of the width apart, centred; with many, as far apart as
      // equal shares of the width put them, so that the headings still fit.
      var n = cols.length, inner = W - 2 * PAD;
      x = {};
      var span = n > 1 ? inner * Math.max(SPAN, (n - 1) / n) : 0, colW = n > 1 ? span / (n - 1) : inner;
      cols.forEach(function(ep, i) { x[ep] = PAD + (inner - span) / 2 + colW * i; });
      var headHtml = cols.map(function(ep) {
        var l = o.label ? o.label(ep) : {main: ep, sub: ''}, on = !!picked[ep];
        return '<div class="lws-col' + (on ? ' on' : '') + '" data-ep="' + esc(ep) + '" style="left:' + x[ep].toFixed(1) + 'px;max-width:' +
          Math.max(40, Math.min(colW, 2 * Math.min(x[ep], W - x[ep])) - 4).toFixed(0) + 'px">' +
          '<button type="button" class="lws-name" aria-pressed="' + on + '" title="' + esc(title(ep) + (on ?
            '. Click to show the other lifelines\' messages too' : '. Click to show only the messages to or from it') +
            '; drag to move it (Alt+Left, Alt+Right); Delete hides it') + '"><b>' + esc(l.main) + '</b><span>' + esc(l.sub || ' ') + '</span></button>' +
          '<button type="button" class="lws-x" aria-label="Hide ' + esc(named(ep)) + '" title="Hide this lifeline and its messages"></button></div>';
      }).join('');
      // Not while a heading is dragged: it is redrawn when it is dropped.
      if (headHtml !== shownHead && !drag) {
        head.innerHTML = headHtml; shownHead = headHtml;
        if (refocus) {
          var again = [].filter.call(head.querySelectorAll('.lws-col'), function(c) { return c.getAttribute('data-ep') === refocus; })[0];
          if (again) again.querySelector('.lws-name').focus();
        }
      }
      refocus = null;
      var only = Object.keys(picked), off = Object.keys(dropped);
      var linesHtml = (only.length ? '<em>Only messages to or from ' + esc(only.map(named).join(', ')) + '</em>' : '') +
        (off.length ? '<span>Hidden:</span>' + off.map(function(ep) {
          return '<button type="button" data-show="' + esc(ep) + '" title="Show ' + esc(title(ep)) + ' and its messages again">' + esc(named(ep)) + '</button>';
        }).join('') : '') +
        (only.length || off.length || placed.length ? '<button type="button" class="lws-reset" title="Every lifeline, in the usual order">Show all lifelines</button>' : '');
      if (linesHtml !== shownLines) { lines.innerHTML = linesHtml; shownLines = linesHtml; }

      // Every arrow has a row of the same height. A pause takes no row of its own: its dotted
      // line runs between the arrow before it and this arrow's label, and its length stands left of the lifelines.
      var y = 6, out = '', pause = 0;
      items(list).forEach(function(it) {
        if (it.type === 'gap') { pause = it.ms; return; }
        y += ROW;
        if (pause) {
          var py = y - ROW + Math.round((ROW - 14) / 2);
          out += '<g class="lws-gap"><line x1="0" x2="' + W + '" y1="' + py + '" y2="' + py + '"/><text x="3" y="' + (py + 4) + '">' +
            seconds(pause) + '</text></g>';
          pause = 0;
        }
        var e = it.e, cls = classOf(e.kind), x1 = x[e.from], x2 = x[e.to];
        // What the message carries, as the node reported it (spawn(ping(30, pid@:3061)), pid@:3063 ! pong),
        // as much of it as fits along the arrow, or beside a node's arrow to itself; all of it in the tooltip.
        var said = e.what || e.kind;
        var room = e.from === e.to ? W - x1 - Math.min(18, colW / 2 - 4) - 10 : Math.abs(x2 - x1) - 14;
        var cut = fit(said, Math.max(24, room));
        var label = esc(cut);
        var title = '<title>' + esc(said) + '</title>';
        out += '<g class="lws-msg ' + cls + '" data-kind="' + esc(e.kind) + '" data-from="' + esc(e.from) + '" data-to="' + esc(e.to) + '">' + title;
        if (e.from === e.to) {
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
            '<text x="' + ((x1 + x2) / 2).toFixed(1) + '" y="' + (y - 4) + '" text-anchor="middle">' + label + '</text>';
        }
        out += '</g>';
      });
      var H = Math.max(y + 14, body.clientHeight);
      var lives = cols.map(function(ep) {
        return '<line class="lws-life' + (picked[ep] ? ' on' : '') + '" x1="' + x[ep].toFixed(1) + '" x2="' + x[ep].toFixed(1) + '" y1="0" y2="' + H + '"/>';
      }).join('');
      // Redrawn only when something changed, so that the arrow being hovered keeps its tooltip.
      var bodyHtml = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' +
        esc(list.length + ' messages between ' + cols.length + ' endpoints' +
          (list.length < events.length ? ', ' + (events.length - list.length) + ' hidden' : '')) + '">' + lives + out + '</svg>';
      if (bodyHtml === shownBody) return;
      // Follow the newest messages, unless the reader has scrolled up to older ones.
      var atEnd = body.scrollTop + body.clientHeight >= body.scrollHeight - 6;
      body.innerHTML = bodyHtml; shownBody = bodyHtml;
      if (atEnd) body.scrollTop = body.scrollHeight;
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
    if (resize) resize.observe(o.box);
    schedule();
    poll();

    return {
      add: add, clear: clear, redraw: schedule, hide: hide,
      // The lifelines from left to right, as drawn.
      lifelines: function() { return cols.slice(); },
      count: function() { return events.length; },
      hiddenCount: function() { return events.length - shown().length; },
      show: function(on) { el.hidden = !on; if (on) schedule(); },
      stop: function() {
        stopped = true; win.clearTimeout(timer);
        if (resize) resize.disconnect(); if (frame) win.cancelAnimationFrame(frame); el.remove();
      }
    };
  }

  return {create: create, items: items, columnOrder: columnOrder, groups: GROUPS, groupOf: groupOf, classOf: classOf, portOf: portOf};
}));
