/* The local Prolog Web as a network (docs/LOCAL_WEB_PLAN.md §5, §10 threads 2
   and 3, §11.6): the hub in the middle, the nodes of this machine round it with
   a spoke each, browser nodes in a row along the bottom, links between nodes
   that talk, and dots for their messages.

   One script for the two pages that draw it: the hub page (discovery-hub.html)
   and Web Prolog Studio's Network tab (components/local-network.js). The page
   gives the elements, the rows the hub lists (and the launcher's, with the
   admin token), and what to do when a node is chosen; this script lays them
   out, draws them, asks the home node for the traffic (/local-web/traffic) and
   animates it. It brings its own styles, in the page's colour variables:
   --up, --down, --unreach, --maint, --unknown, --link, --accent, --panel,
   --fg, --muted, --line, --font-ui and --font-mono.

   No framework. */
(function(root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LocalWebNetwork = api;
}(typeof window !== 'undefined' ? window : this, function(root) {
  'use strict';

  var STATUS = {
    up:          {v: '--up',      label: 'up'},
    unreachable: {v: '--unreach', label: 'unreachable'},
    maintenance: {v: '--maint',   label: 'maintenance'},
    unknown:     {v: '--unknown', label: 'status unknown'},
    down:        {v: '--down',    label: 'down'}
  };
  var TALK_MS = 30000, BROWSER_MS = 120000, PRESENT_MS = 12000;

  var CSS = [
    '.lwn-net{position:absolute;inset:0;width:100%;height:100%;display:block}',
    '.lwn-net[hidden]{display:none}',
    '.net-spoke{stroke:var(--line);stroke-width:2}',
    '.net-spoke.up{stroke:color-mix(in srgb,var(--up) 45%,var(--line))}',
    '.net-node{cursor:pointer;outline:none}',
    '.net-node .body{fill:var(--panel);stroke:var(--c);stroke-width:3}',
    '.net-node.hub .body{stroke-width:4}',
    '.net-node .halo{fill:none;stroke:var(--c);stroke-width:8;opacity:0;transition:opacity .12s}',
    '.net-node:hover .halo,.net-node:focus-visible .halo{opacity:.22}',
    '.net-node.sel .halo{opacity:.4}',
    '.net-node text{text-anchor:middle;pointer-events:none}',
    '.net-node .prof{font:650 10px var(--font-ui);fill:var(--muted);letter-spacing:.04em}',
    '.net-node .port{font:650 12px var(--font-ui);fill:var(--muted);font-variant-numeric:tabular-nums}',
    '.net-node .name{font:650 13px var(--font-ui);fill:var(--fg)}',
    // The browser node, the nodes that talk, and their messages.
    '.net-node.browser .body{fill:var(--panel);stroke:var(--link);stroke-width:2.5}',
    '.net-node.browser .bar{fill:var(--link);opacity:.35}',
    '.net-node.browser.quiet{opacity:.55}',
    '.net-link{stroke:var(--link);stroke-width:1.6;stroke-dasharray:3 5;opacity:.7;fill:none}',
    '.lwn-traffic{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}',
    '.lwn-traffic[hidden]{display:none}',
    '.lwn-traffic .dot.req{fill:var(--link)}',
    '.lwn-traffic .dot.rep{fill:var(--accent)}',
    // A node calling itself: a ring that widens from the node and fades.
    '.lwn-traffic .pulse{fill:none;stroke-width:3}',
    '.lwn-traffic .pulse.req{stroke:var(--link)}',
    '.lwn-traffic .pulse.rep{stroke:var(--accent)}',
    '.lwn-traffic text{font:650 10px var(--font-ui);fill:var(--fg);text-anchor:middle}',
    '.lwn-count{position:absolute;left:14px;top:12px;font-size:11.5px;color:var(--muted);' +
      'background:color-mix(in srgb,var(--panel) 85%,transparent);padding:3px 8px;border-radius:6px}',
    '.lwn-count[hidden]{display:none}',
    // A described node that does not run is dashed; one that runs but is no longer
    // described fades until Apply stops it.
    '.net-node.planned .body{stroke-dasharray:5 4;fill:color-mix(in srgb,var(--panel) 60%,transparent)}',
    '.net-spoke.planned{stroke-dasharray:5 5}',
    '.net-node.orphan,.net-spoke.orphan{opacity:.4;transition:opacity .4s}',
    '.net-empty{font:500 12px var(--font-ui);fill:var(--muted);text-anchor:middle}',
    // The nodes a query matched are lit; the others fade.
    '.net-node.match .halo{opacity:.35;stroke:var(--accent)}',
    '.net-node.dim{opacity:.3}',
    '.net-spoke.dim{opacity:.3}'
  ].join('\n');

  function injectStyle(doc) {
    if (!doc || doc.getElementById('lwn-style')) return;
    var style = doc.createElement('style');
    style.id = 'lwn-style';
    style.textContent = CSS;
    doc.head.appendChild(style);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) {
      return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c];
    });
  }
  function host(url) { try { return new URL(url).host; } catch (e) { return url || ''; } }
  // The port a node listens on, as drawn in its circle: the explicit one, else the scheme's.
  function port(url) {
    try {
      var u = new URL(url);
      return u.port || (u.protocol === 'https:' ? '443' : u.protocol === 'http:' ? '80' : '');
    } catch (e) { return ''; }
  }
  function origin(url) { try { return new URL(url).origin; } catch (e) { return String(url || '').replace(/\/+$/, ''); } }
  function isHubRow(r) { return r.id === 'n0'; }

  // options:
  //   stage, svg, traffic, count, key   elements: the box the network fills, the SVG it is
  //                                     drawn in, the SVG the dots move in, the message count
  //                                     and the key (optional; a wide ring stays below it)
  //   rows()           the nodes: {id, url, status, profile, ...}; the hub is n0
  //   look(r)          '' | 'planned' | 'orphan' (optional)
  //   statusOf(r, look, st)  the status to show, {v, label} (optional)
  //   selected()       the key of the chosen point, or ''
  //   onSelect(point)  a point was chosen; null when the empty stage was clicked
  //   trafficOn()      whether to ask for the traffic now
  //   trafficUrl       where (default /local-web/traffic)
  //   home             the home node's origin: its pages run the browser node
  //   self()           this page is a Studio on the browser node, from whichever node: its browser node is here
  //   listen           listen for Studios saying they are open (BroadcastChannel)
  //   emptyText()      what to say when there is nothing to draw
  //   onChange()       called after each drawing (optional)
  //   highlight()      the ids a query matched, lit while the others fade; null for none (optional)
  //   onEvents(events) the traffic as it arrives, for another view of it, such as the
  //                    sequence diagram (local-web-sequence.js) (optional)
  function create(o) {
    var doc = o.svg.ownerDocument, win = doc.defaultView || root;
    var homeOrigin = o.home || win.location.origin, ownOrigin = win.location.origin;
    var slots = {}, nextSlot = 0, drawn = '', talk = {}, browsers = {}, np = null;
    var dots = [], frame = 0, recent = [], last = -1, timer = 0, stopped = false;
    var look = o.look || function() { return ''; };
    var trafficOn = o.trafficOn || function() { return true; };
    var trafficUrl = o.trafficUrl || '/local-web/traffic';

    injectStyle(doc);

    function slot(id) { if (!(id in slots)) slots[id] = nextSlot++; return slots[id]; }

    function browserRows() {
      var now = Date.now(), rows = [];
      if (typeof o.self === 'function' ? o.self() : o.self) {
        browsers[ownOrigin] = browsers[ownOrigin] || {};
        browsers[ownOrigin].present = now;
      }
      Object.keys(browsers).sort().forEach(function(org) {
        var b = browsers[org], present = now - (b.present || 0) < PRESENT_MS, talked = now - (b.last || 0) < BROWSER_MS;
        if (!present && !talked) return;
        var isHome = org === homeOrigin;
        // A page that talks to the nodes is a Studio on the browser node: the home node's, or a node's own.
        rows.push({id: 'browser:' + org, url: org, browser: true, home: isHome, status: 'up', profile: '',
          implementation: 'SWI-WASM', version: '', quiet: now - (b.last || 0) > 10000,
          description: 'The browser node: SWI-Prolog in WebAssembly, in a Studio tab ' +
            (isHome ? 'of the home node' : 'served by ' + host(org)) + '. Nothing can connect to it; it connects to the nodes.'});
      });
      return rows;
    }

    function points() {
      var stage = o.stage, w = stage.clientWidth || 600, h = stage.clientHeight || 400;
      var list = o.rows().concat(browserRows()), hub = list.filter(isHubRow)[0] || null;
      var others = list.filter(function(r) { return !isHubRow(r) && !r.browser; })
        .sort(function(a, b) { return slot(a.id) - slot(b.id); });
      var brs = list.filter(function(r) { return r.browser; });
      // The browsers' row takes the bottom of the stage; the ring is centred in the rest.
      // Nodes shrink with the stage's width: full size from 640 pixels, at most to 55 %.
      var scale = Math.max(0.55, Math.min(1, w / 640));
      var row = brs.length ? 44 + 40 * scale : 0, cx = w / 2, cy = (h - row) / 2;
      var avail = h - row, rad = Math.max(70, (Math.min(w, avail) / 2 - 70) * 0.8), pts = [];
      // A stage much wider than it is tall stretches the ring sideways and starts it at the
      // left, so that nodes sit beside the hub rather than on its labels or the browsers' row.
      // A stage much taller than it is wide (the Studio's side panel) stretches it upwards.
      var wide = w > 1.3 * avail, tall = avail > 1.3 * w;
      var rx = wide ? Math.max(rad, Math.min((w / 2 - 90) * 0.8, rad * 2.2)) : rad;
      var ry = tall ? Math.max(rad, Math.min((avail / 2 - 60) * 0.8, rad * 2.2)) : rad;
      var start = wide ? Math.PI : -Math.PI / 2;
      // Its nodes then share the hub's height: keep that below the key, top right.
      if (wide && o.key && o.key.offsetHeight) {
        var keyBottom = o.key.getBoundingClientRect().bottom - stage.getBoundingClientRect().top;
        cy = Math.min(Math.max(cy, keyBottom + 40), avail - 90);
      }
      if (hub) pts.push({type: 'node', key: 'node:' + hub.id, r: hub, hub: true, x: cx, y: cy, place: hub.url});
      others.forEach(function(r, i) {
        var a = start + (i / others.length) * 2 * Math.PI, k = hub || others.length > 1 ? 1 : 0;
        pts.push({type: 'node', key: 'node:' + r.id, r: r, hub: false,
          x: cx + k * rx * Math.cos(a), y: cy + k * ry * Math.sin(a), place: r.url});
      });
      // Browsers sit in a row along the bottom, centred: nothing connects to them.
      var gap = Math.min(150, (w - 40) / Math.max(1, brs.length));
      brs.forEach(function(r, i) {
        pts.push({type: 'node', key: 'node:' + r.id, r: r, hub: false, browser: true,
          x: cx + (i - (brs.length - 1) / 2) * gap, y: h - 26 - 20 * scale, place: r.url});
      });
      return {pts: pts, w: w, h: h, cx: cx, cy: cy, scale: scale};
    }

    // The point an event's endpoint is drawn at: a browser by its origin, a node by its address.
    function endpoint(p, ep) {
      if (!p) return null;
      if (ep.indexOf('browser:') === 0) return p.pts.filter(function(q) { return q.r.id === ep; })[0] || null;
      return p.pts.filter(function(q) { return !q.browser && origin(q.r.url) === ep; })[0] || null;
    }
    // A point on the curve from a to b through control point c, at f from 0 to 1.
    function onCurve(a, c, b, f) {
      var g = 1 - f;
      return {x: g * g * a.x + 2 * g * f * c.x + f * f * b.x, y: g * g * a.y + 2 * g * f * c.y + f * f * b.y};
    }
    // The control point of the link from a to b: straight, unless that passes through another
    // node; then bent to the side, as little as clears them all. Worked out in one order of
    // the two ends, so a message either way follows the link's own curve.
    function bend(p, a, b) {
      if (String(a.key) > String(b.key)) { var t0 = a; a = b; b = t0; }
      var mid = {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2}, dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
      var nx = -dy / len, ny = dx / len, s = p.scale || 1, others = p.pts.filter(function(q) { return q !== a && q !== b; });
      var clear = function(c) {
        for (var i = 1; i < 20; i++) {
          var at = onCurve(a, c, b, i / 20);
          for (var j = 0; j < others.length; j++) {
            if (Math.hypot(at.x - others[j].x, at.y - others[j].y) < ((others[j].hub ? 34 : 26) + 22) * s) return false;
          }
        }
        return true;
      };
      for (var k = 0; k <= 8; k++) {
        var tries = k ? [k, -k] : [0];
        for (var t = 0; t < tries.length; t++) {
          var c = {x: mid.x + nx * tries[t] * 40 * s, y: mid.y + ny * tries[t] * 40 * s};
          if (clear(c)) return c;
        }
      }
      return mid;
    }
    function talkLinks(p) {
      var now = Date.now(), out = [];
      Object.keys(talk).forEach(function(k) {
        if (now - talk[k] > TALK_MS) { delete talk[k]; return; }
        var ends = k.split('|'), a = endpoint(p, ends[0]), b = endpoint(p, ends[1]);
        if (!a || !b || a === b) return;
        if ((a.hub && !b.browser) || (b.hub && !a.browser)) return;   // the spoke already joins them
        out.push({key: k, a: a, b: b});
      });
      return out.sort(function(x, y) { return x.key < y.key ? -1 : 1; });
    }

    function statusOf(r, lk) {
      var st = STATUS[r.status] || STATUS.unknown;
      return o.statusOf ? o.statusOf(r, lk, st) || st : st;
    }

    function num(x) { return (Math.round(x * 10) / 10).toString(); }
    // A browser node is a small screen; it shrinks as the nodes do.
    function browserMark(p, sel, s) {
      var r = p.r, name = 'browser node', h = host(r.url), W = 30 * s, H = 20 * s, m = 6 * s;
      return '<g class="net-node browser' + (r.quiet ? ' quiet' : '') + (sel ? ' sel' : '') + '" data-key="' + esc(p.key) +
        '" transform="translate(' + p.x.toFixed(1) + ',' + p.y.toFixed(1) + ')" style="--c:var(--link)" tabindex="0" role="button" aria-label="' +
        esc(name + ', ' + (r.quiet ? 'quiet' : 'talking') + ', in a Studio tab from ' + h) + '">' +
        '<rect class="halo" x="' + num(-W - m) + '" y="' + num(-H - m) + '" width="' + num(2 * (W + m)) + '" height="' + num(2 * (H + m)) + '" rx="' + num(9 * s) + '"/>' +
        '<rect class="body" x="' + num(-W) + '" y="' + num(-H) + '" width="' + num(2 * W) + '" height="' + num(2 * H) + '" rx="' + num(6 * s) + '"/>' +
        '<rect class="bar" x="' + num(-W) + '" y="' + num(-H) + '" width="' + num(2 * W) + '" height="' + num(9 * s) + '" rx="' + num(3 * s) + '"/>' +
        '<text class="prof" y="' + num(9 * s) + '" style="font-size:' + num(Math.max(7, 10 * s)) + 'px">' + 'WASM' + '</text>' +
        '<text class="name" y="' + num(H + 16) + '" style="font-size:' + num(Math.max(11, 13 * s)) + 'px">' + esc(name) + '</text></g>';
    }

    function update(force) {
      if (stopped) return;
      if (force) drawn = '';
      var svg = o.svg;
      if (svg.hasAttribute('hidden') || !o.stage.clientWidth) return;
      var p = points(), links = talkLinks(p), selected = o.selected ? o.selected() : '';
      var lit = o.highlight ? o.highlight() : null;
      var mark = function(r) { return !lit || r.browser ? '' : lit.indexOf(r.id) >= 0 ? ' match' : ' dim'; };
      var key = p.w + 'x' + p.h + '#' + p.pts.map(function(q) {
        return q.key + q.r.status + q.r.profile + q.r.url + look(q.r) + (q.r.quiet ? 'q' : '');
      }).join('|') + '#' + selected + '#' + links.map(function(l) { return l.key; }).join(',') + '#' + (o.emptyText ? o.emptyText() : '') +
        '#' + (lit ? lit.join(',') : '-');
      np = p;
      sizeTraffic(p);
      if (key === drawn) return;
      drawn = key;
      var active = doc.activeElement, focused = active && active.closest && active.closest('.net-node');
      var focusKey = focused && svg.contains(focused) ? focused.getAttribute('data-key') : '';
      var hub = p.pts.filter(function(q) { return q.hub; })[0], out = '';
      svg.setAttribute('viewBox', '0 0 ' + p.w + ' ' + p.h);
      links.forEach(function(l) {
        var c = bend(p, l.a, l.b);
        out += '<path class="net-link" data-link="' + esc(l.key) + '" d="M' + l.a.x.toFixed(1) + ',' + l.a.y.toFixed(1) +
          ' Q' + c.x.toFixed(1) + ',' + c.y.toFixed(1) + ' ' + l.b.x.toFixed(1) + ',' + l.b.y.toFixed(1) + '"/>';
      });
      if (hub) p.pts.forEach(function(q) {
        if (q.hub || q.browser) return;
        var lk = look(q.r);
        out += '<line class="net-spoke' + (q.r.status === 'up' ? ' up' : '') + (lk ? ' ' + lk : '') + (mark(q.r) === ' dim' ? ' dim' : '') + '" x1="' + hub.x.toFixed(1) +
          '" y1="' + hub.y.toFixed(1) + '" x2="' + q.x.toFixed(1) + '" y2="' + q.y.toFixed(1) + '"/>';
      });
      p.pts.forEach(function(q) {
        if (q.browser) { out += browserMark(q, q.key === selected, p.scale); return; }
        var s = p.scale, lk = look(q.r), st = statusOf(q.r, lk), R = (q.hub ? 34 : 26) * s, h = host(q.r.url);
        var prof = q.r.profile && q.r.profile !== 'unknown' ? String(q.r.profile).toUpperCase() : '', pt = port(q.r.url);
        var name = q.hub ? q.r.id + ' · hub' : q.r.id;
        out += '<g class="net-node' + (q.hub ? ' hub' : '') + (lk ? ' ' + lk : '') + mark(q.r) + (q.key === selected ? ' sel' : '') + '" data-key="' +
          esc(q.key) + '" transform="translate(' + q.x.toFixed(1) + ',' + q.y.toFixed(1) + ')" style="--c:var(' + st.v +
          ')" tabindex="0" role="button" aria-label="' + esc(name + ', ' + st.label + (prof ? ', ' + prof : '') + (h ? ', ' + h : '')) + '">' +
          '<circle class="halo" r="' + num(R + 6 * s) + '"/><circle class="body" r="' + num(R) + '"/>' +
          '<text class="port" y="' + num(4 * s) + '" style="font-size:' + num(Math.max(8, 12 * s)) + 'px">' + esc(pt || '?') + '</text>' +
          '<text class="name" y="' + num(R + 17) + '" style="font-size:' + num(Math.max(11, 13 * s)) + 'px">' + esc(name) + '</text></g>';
      });
      if (hub && p.pts.filter(function(q) { return !q.browser; }).length === 1) {
        out += '<text class="net-empty" x="' + hub.x.toFixed(1) + '" y="' + (hub.y + 112).toFixed(1) +
          '">No other nodes yet. A node on this machine joins the network</text>' +
          '<text class="net-empty" x="' + hub.x.toFixed(1) + '" y="' + (hub.y + 129).toFixed(1) +
          '">once its /node_info lists this hub and it is added.</text>';
      }
      if (!p.pts.length) out += '<text class="net-empty" x="' + p.cx.toFixed(1) + '" y="' + p.cy.toFixed(1) + '">' +
        esc(o.emptyText ? o.emptyText() : 'Asking the hub…') + '</text>';
      svg.innerHTML = out;
      if (focusKey) {
        var again = svg.querySelector('[data-key="' + (win.CSS && win.CSS.escape ? win.CSS.escape(focusKey) : focusKey) + '"]');
        if (again) again.focus();
      }
      if (o.onChange) o.onChange(p);
    }

    function sizeTraffic(p) {
      if (!o.traffic) return;
      o.traffic.setAttribute('viewBox', '0 0 ' + p.w + ' ' + p.h);
      if (trafficOn()) o.traffic.removeAttribute('hidden');
    }

    function noteTalk(e) {
      var now = Date.now();
      [e.from, e.to].forEach(function(ep) {
        if (ep.indexOf('browser:') === 0) { var org = ep.slice(8); browsers[org] = browsers[org] || {}; browsers[org].last = now; }
      });
      talk[[e.from, e.to].sort().join('|')] = now;
    }

    function poll() {
      win.clearTimeout(timer);
      if (stopped) return;
      if (!trafficOn() || doc.hidden) { showCount(); timer = win.setTimeout(poll, 1500); return; }
      win.fetch(trafficUrl + '?after=' + Math.max(0, last), {cache: 'no-store', credentials: 'omit'})
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(j) {
          if (!j || !Array.isArray(j.events)) return;
          var first = last < 0, now = Date.now();
          var before = Object.keys(talk).join(',') + '#' + browserRows().map(function(r) { return r.id + r.quiet; }).join(',');
          last = j.last;
          // On the first answer, only what is still recent counts, and nothing moves.
          var events = first ? j.events.filter(function(e) { return now - e.t < TALK_MS; }) : j.events;
          events.forEach(noteTalk);
          if (o.onEvents && events.length) o.onEvents(events);
          recent = recent.concat(events.map(function() { return now; })).filter(function(t) { return now - t < 10000; });
          var after = Object.keys(talk).join(',') + '#' + browserRows().map(function(r) { return r.id + r.quiet; }).join(',');
          if (after !== before) update(true);
          if (!first) sendDots(events);
          showCount();
        })
        .catch(function() {})
        .then(function() { if (!stopped) timer = win.setTimeout(poll, 500); });
    }

    function showCount() {
      if (!o.count) return;
      var n = recent.filter(function(t) { return Date.now() - t < 10000; }).length;
      o.count.hidden = !trafficOn();
      o.count.textContent = n ? n + (n === 1 ? ' message' : ' messages') + ' in the last 10 s' : 'No messages in the last 10 s';
    }

    // One dot per sender, receiver and direction in a batch, staggered as the events were.
    function sendDots(events) {
      if (!events.length || !np || !o.traffic) return;
      var groups = {}, t0 = Math.min.apply(null, events.map(function(e) { return e.t; }));
      events.forEach(function(e) {
        var k = e.from + '|' + e.to + '|' + e.dir;
        (groups[k] = groups[k] || {e: e, n: 0, t: e.t}).n++;
      });
      var reduce = win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches, now = win.performance.now();
      Object.keys(groups).forEach(function(k) {
        var g = groups[k], a = endpoint(np, g.e.from), b = endpoint(np, g.e.to);
        if (!a || !b || dots.length > 80) return;
        // A node calling itself pulses; the answer's ring follows the call's.
        var self = a === b, R = (a.hub ? 34 : 26) * (np.scale || 1);
        dots.push({a: a, b: b, c: self ? a : bend(np, a, b), dir: g.e.dir, n: g.n, kind: g.e.kind, self: self, R: R,
          start: now + Math.min(450, g.t - t0) + (self ? (g.e.dir === 'rep' ? 350 : 0) : 0), dur: reduce ? 1 : self ? 900 : 750});
      });
      if (!frame) frame = win.requestAnimationFrame(drawDots);
    }
    function drawDots(ts) {
      frame = 0;
      var out = '';
      dots = dots.filter(function(d) { return ts < d.start + d.dur + 120; });
      dots.forEach(function(d) {
        if (ts < d.start) return;
        var f = Math.max(0, Math.min(1, (ts - d.start) / d.dur));
        if (d.self) {
          out += '<circle class="pulse ' + (d.dir === 'rep' ? 'rep' : 'req') + '" data-kind="' + esc(d.kind) + '" cx="' + d.a.x.toFixed(1) +
            '" cy="' + d.a.y.toFixed(1) + '" r="' + (d.R + 4 + 22 * f).toFixed(1) + '" opacity="' + (0.9 * (1 - f)).toFixed(2) + '"/>' +
            (d.n > 1 ? '<text x="' + d.a.x.toFixed(1) + '" y="' + (d.a.y - d.R - 10).toFixed(1) + '">×' + d.n + '</text>' : '');
          return;
        }
        var at = onCurve(d.a, d.c, d.b, f), x = at.x, y = at.y;
        out += '<circle r="4.5" class="dot ' + (d.dir === 'rep' ? 'rep' : 'req') + '" data-kind="' + esc(d.kind) +
          '" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '"/>' +
          (d.n > 1 ? '<text x="' + x.toFixed(1) + '" y="' + (y - 8).toFixed(1) + '">×' + d.n + '</text>' : '');
      });
      o.traffic.innerHTML = out;
      if (dots.length && !stopped) frame = win.requestAnimationFrame(drawDots);
    }

    // A Studio on the home node says it is open; it runs the browser node.
    function listen() {
      if (typeof win.BroadcastChannel !== 'function') return;
      var ch = new win.BroadcastChannel('local-prolog-web');
      ch.onmessage = function(e) {
        var m = e.data || {};
        if (m.type !== 'studio') return;
        var b = browsers[homeOrigin] = browsers[homeOrigin] || {}, was = Date.now() - (b.present || 0) < PRESENT_MS;
        b.present = m.open === false ? 0 : Date.now();
        if (was !== (m.open !== false)) update(true);
      };
      ch.postMessage({type: 'hello'});
    }

    function onClick(e) {
      var g = e.target.closest && e.target.closest('.net-node');
      if (!g) { if (o.selected && o.selected()) o.onSelect(null); return; }
      var key = g.getAttribute('data-key'), d = points().pts.filter(function(q) { return q.key === key; })[0];
      if (d) o.onSelect(d);
    }
    function onKey(e) {
      var g = e.target.closest && e.target.closest('.net-node');
      if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); g.dispatchEvent(new win.MouseEvent('click', {bubbles: true})); }
    }

    var resize = typeof win.ResizeObserver === 'function' ? new win.ResizeObserver(function() { update(true); }) : null;
    var tick = 0;
    function start() {
      o.svg.removeAttribute('hidden');
      o.svg.addEventListener('click', onClick);
      o.svg.addEventListener('keydown', onKey);
      if (resize) resize.observe(o.stage);
      if (o.listen) listen();
      // A closed tab's browser node, and links nobody used for a while, go away.
      tick = win.setInterval(function() { update(true); }, 5000);
      poll();
      update(true);
    }
    function stop() {
      stopped = true;
      win.clearTimeout(timer); win.clearInterval(tick);
      if (frame) win.cancelAnimationFrame(frame);
      if (resize) resize.disconnect();
      o.svg.removeEventListener('click', onClick);
      o.svg.removeEventListener('keydown', onKey);
    }

    return {
      start: start, stop: stop, update: update,
      points: function() { return points(); },
      point: function(id) { return points().pts.filter(function(q) { return q.r.id === id; })[0] || null; },
      browserRows: browserRows
    };
  }

  return {create: create, STATUS: STATUS, host: host, port: port, origin: origin, esc: esc, injectStyle: injectStyle};
}));
