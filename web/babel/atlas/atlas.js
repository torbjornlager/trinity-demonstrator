const $ = (s) => document.querySelector(s),
  canvas = $('#map'),
  c = canvas.getContext('2d');
const fmt = (n) => n.toLocaleString('en-US'),
  pad = (n) => String(n).padStart(2, '0');
const palette = ['#68bcb3', '#c68f79', '#ac98c3', '#e4bc73', '#80abd3', '#91bc80', '#d28899', '#73adb6'];
const gold = '#ecc98b',
  ivory = '#f3eee1',
  ink = '#081923',
  red = '#ff695e';
const rooms = new Map(),
  dictionary = new Map(),
  history = [],
  glosses = new Map();
let floors,
  puppy,
  current,
  pointer = -1,
  view,
  width,
  height,
  scale,
  x0,
  y0,
  frame,
  hover,
  zoom = 1;
const point = (x, y) => [(x - x0) / scale, (y - y0) / scale];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const normalize = (s) => s.trim().toLowerCase().replaceAll('_', ' ');
const byId = (id) => rooms.get(id);
const count = (f) => f.rooms.length;
function build(data) {
  floors = data.map(([w, h, rows], d) => {
    const list = rows.map(([id, names, up, x, y, a, b], i) => {
      const r = {
        id,
        names,
        name: names[0],
        up,
        down: [],
        d,
        i,
        x,
        y,
        w: a,
        h: b,
        cx: x + a / 2,
        cy: y + b / 2,
      };
      rooms.set(id, r);
      for (const word of names) {
        const key = normalize(word);
        if (!dictionary.has(key)) dictionary.set(key, []);
        dictionary.get(key).push(r);
      }
      return r;
    });
    return { w, h, rooms: list, d };
  });
  for (const r of rooms.values()) {
    const p = byId(r.up[0]);
    r.ambiguous = r.names.some((w) =>
      dictionary.get(normalize(w)).some((q) => q !== r && q.names.includes(w)),
    );
    r.path = p ? [...p.path, r] : [r];
    r.color = palette[((r.path[Math.min(r.d, 4)].id * 17) % 101) % palette.length];
    for (const id of r.up) byId(id).down.push(r);
  }
  for (const r of rooms.values()) r.down.sort((a, b) => a.name.localeCompare(b.name));
  puppy = byId(101322604);
  current = puppy;
}
function gloss(d) {
  if (!glosses.has(d))
    glosses.set(
      d,
      fetch('data/' + d + '.json')
        .then((r) => r.json())
        .catch(() => {
          glosses.delete(d);
          return [];
        }),
    );
  return glosses.get(d);
}
function node(tag, text, cls, parent = $('#detail')) {
  const e = document.createElement(tag);
  e.className = cls || '';
  e.textContent = text;
  parent.append(e);
  return e;
}
function button(text, fn, cls = 'row', parent) {
  const b = node('button', text, cls, parent);
  b.onclick = fn;
  return b;
}
function entry(r, mark = '', box, explain = false) {
  const b = button('', () => visit(r), 'row', box);
  const name = node('span', mark + cap(r.name), '', b);
  if (explain) {
    const t = node(
      'small',
      r.path
        .slice(-3, -1)
        .map((p) => p.name)
        .join(' › '),
      '',
      name,
    );
    gloss(r.d).then((g) => {
      if (g[r.i]) t.textContent = g[r.i].slice(0, 104);
    });
  }
  node('small', 'L' + pad(r.d) + '  ›', '', b);
}
function list(title, rs, mark = '', explain = false) {
  if (!rs.length) return;
  node('h3', title + ' · ' + rs.length);
  let i = 0;
  const box = node('div', '');
  function more() {
    for (const r of rs.slice(i, i + 24)) entry(r, mark, box, explain);
    i += 24;
    if (i < rs.length) {
      const b = button(
        'Show more…',
        () => {
          b.remove();
          more();
        },
        'row',
        box,
      );
    }
  }
  more();
}
function panel() {
  const box = $('#detail');
  box.replaceChildren();
  box.scrollTop = 0;
  $('#back').disabled = pointer < 1;
  $('#forward').disabled = pointer >= history.length - 1;
  $('#tower').classList.toggle('on', view.d < 0);
  $('#plan').classList.toggle('on', view.d >= 0);
  $('#tip').hidden = true;
  const r = current,
    d = view.d;
  $('#stage').classList.toggle('floor', d >= 0);
  window.history.replaceState(
    null,
    '',
    location.pathname + (view.room ? '?room=' + r.id : d >= 0 ? '?level=' + d : ''),
  );
  $('#kicker').textContent =
    d < 0 ? 'PROTOTYPE C    /    SECTION 01' : 'LEVEL ' + pad(d) + '    /    FLOOR PLAN';
  $('#title').textContent =
    d < 0 ? 'The Great Tower' : fmt(count(floors[d])) + (d === 0 ? ' room' : ' rooms');
  $('#guide').textContent =
    d < 0 ? 'Choose a level to open its floor plan' : 'Drag to pan · Pinch or scroll to zoom';
  if (d < 0 || !view.room) {
    $('#label').textContent = d < 0 ? '19 LEVELS' : 'LEVEL ' + pad(d);
    node('h2', d < 0 ? '82,115 rooms' : 'Level ' + pad(d));
    node(
      'p',
      d < 0
        ? 'Each room is a meaning of a noun. Start at Entity at the crown, or descend into more specific meanings.'
        : 'Each room lies ' +
            d +
            ' steps from Entity by its shortest path. Select a room to inspect its connections.',
    );
    button('●  Locate ' + cap(r.name), () => visit(r), 'row on');
    button('Walk from ' + cap(r.name) + ' →', () => location.assign('../walk/?room=' + r.id), 'row on');
    node('h3', 'Levels · room count');
    for (const f of floors) {
      const b = button('', () => floor(f.d), 'row level' + (d === f.d ? ' on' : ''));
      b.title = 'Level ' + pad(f.d);
      node('b', pad(f.d), '', b);
      node('i', '', '', node('span', '', '', b)).style.width =
        Math.max(2, 100 * Math.sqrt(count(f) / 18936)) + '%';
      node('small', fmt(count(f)), '', b);
    }
    node(
      'p',
      'Floors use a common scale. The tower section exaggerates narrow floors for readability. The red dot marks your selected room.',
      '',
    );
    return;
  }
  $('#label').textContent = 'ROOM ' + r.id;
  node('h2', cap(r.name));
  if (r.names.length > 1) node('div', r.names.slice(1).join(' · '));
  const desc = node('p', '…');
  gloss(d).then((g) => (desc.textContent = g[r.i] || 'Definition unavailable'));
  button('Walk from ' + cap(r.name) + ' →', () => location.assign('../walk/?room=' + r.id), 'row on');
  const links = node('div', '', 'links');
  button('Level ' + pad(d), () => floor(d), '', links);
  button('Tower', tower, '', links);
  node('h3', 'Primary path');
  const crumbs = node('div', '');
  r.path.forEach((p, i) => {
    if (i) crumbs.append(' › ');
    button(cap(p.name), () => visit(p), 'crumb', crumbs);
  });
  if (r.up.length) list('Stairs up', [byId(r.up[0])], '↑  ');
  list(
    'Stairs down',
    r.down.filter((q) => q.up[0] === r.id),
    '↓  ',
  );
  const extra = r.up
    .slice(1)
    .map(byId)
    .concat(r.down.filter((q) => q.up[0] !== r.id));
  list('Other hierarchy passages', extra, '◇  ');
  const senses = new Set(
    r.names
      .flatMap((w) => dictionary.get(normalize(w)))
      .filter((q) => q !== r && q.names.some((w) => r.names.includes(w))),
  );
  list('Corridors of ambiguity', [...senses], '✧  ', true);
  node('h3', 'Address');
  node(
    'p',
    'L' +
      pad(d) +
      '  ·  ' +
      (r.cx / 10).toFixed(1) +
      ' m east  ·  ' +
      (r.cy / 10).toFixed(1) +
      ' m south of the northwest corner.',
  );
  button('●  Puppy', () => visit(puppy));
}
function go(d, room = null) {
  if (!floors) return;
  if (view) save();
  current = room || current;
  history.splice(++pointer);
  view = { d, room, current, zoom: 1 };
  history.push(view);
  $('aside').classList.remove('open');
  closeSearch();
  panel();
  reset();
}
function save() {
  Object.assign(view, { zoom, centre: point(width / 2, height / 2) });
}
function restore(i) {
  if (!history[i]) return;
  save();
  pointer = i;
  view = history[i];
  current = view.current;
  panel();
  reset();
  if (view.centre && view.zoom > 1) focusAt(...view.centre, view.zoom);
}
const visit = (r) => go(r.d, r),
  floor = (d) => go(d),
  tower = () => go(-1);
$('#brand').onclick = $('#tower').onclick = tower;
$('#home').onclick = () => puppy && visit(puppy);
$('#plan').onclick = () => view && floor(view.d < 0 ? current.d : view.d);
$('#back').onclick = () => restore(pointer - 1);
$('#forward').onclick = () => restore(pointer + 1);
$('#expand').onclick = () => $('aside').classList.toggle('open');
$('#locate').onclick = () => current && visit(current);
const query = $('#query'),
  results = $('#results');
function closeSearch() {
  results.hidden = true;
  query.blur();
}
function search() {
  if (!floors) return;
  const text = normalize(query.value);
  results.replaceChildren();
  const hits = new Set(
    text
      ? dictionary.get(text) || []
      : [puppy, byId(100001740), byId(102084071), ...dictionary.get('bass').slice(0, 2)],
  );
  if (byId(Number(text))) hits.add(byId(Number(text)));
  if (text.length && !byId(Number(text))) {
    for (const [w, rs] of dictionary) {
      if (hits.size >= Math.max(14, dictionary.get(text)?.length || 0)) break;
      if (w.startsWith(text)) for (const r of rs) hits.add(r);
    }
  }
  node('small', !text ? 'Explore' : hits.size ? 'Noun senses' : 'No matching nouns', '', results);
  for (const r of hits) entry(r, '', results, true);
  results.hidden = false;
  results.scrollTop = 0;
}
query.oninput = query.onfocus = search;
query.onkeydown = (e) => {
  if (e.key === 'Escape') closeSearch();
  if (e.key === 'Enter') results.querySelector('button')?.click();
};
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#finder')) closeSearch();
});
function bounds() {
  if (view.d < 0) return [1000, Math.min(1600, Math.max(620, ((height - 110) / (width - 70)) * 1000))];
  const f = floors[view.d];
  return [f.w, f.h];
}
function base() {
  const [w, h] = bounds();
  return Math.max(
    0.001,
    Math.min((width - (width < 600 ? 42 : 112)) / w, (height - (height < 410 ? 88 : 132)) / h),
  );
}
function focusAt(x, y, z) {
  scale = base() * z;
  zoom = z;
  x0 = width / 2 - x * scale;
  y0 = height / 2 - y * scale + (z === 1 ? 16 : 0);
  request();
}
function reset() {
  if (!view) return;
  hover = null;
  const [w, h] = bounds(),
    r = view.room;
  if (r)
    focusAt(
      r.cx,
      r.cy,
      Math.max(1, Math.min(3.2, Math.max(1.42, Math.min(width / 5, height / 4) / 100)) / base()),
    );
  else focusAt(w / 2, h / 2, 1);
}
function resize() {
  const centre = view && width ? point(width / 2, height / 2) : null;
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  const ratio = Math.min(2, devicePixelRatio);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
  if (centre && zoom > 1 && view.d >= 0) focusAt(...centre, zoom);
  else reset();
}
new ResizeObserver(resize).observe(canvas);
function request() {
  if (!frame) frame = requestAnimationFrame(draw);
}
function rect(x, y, w, h, fill) {
  c.fillStyle = fill;
  c.fillRect(x, y, w, h);
}
function line(x, y, a, b, color, l = 1) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(a, b);
  c.strokeStyle = color;
  c.lineWidth = l;
  c.stroke();
}
function label(t, x, y, size, color, align = 'center', face = 'Source', halo = false) {
  c.font = size + 'px ' + face;
  c.textAlign = align;
  c.textBaseline = 'middle';
  if (halo) {
    c.lineWidth = 4;
    c.lineJoin = 'round';
    c.strokeStyle = ink;
    c.strokeText(t, x, y);
  }
  c.fillStyle = color;
  c.fillText(t, x, y);
}
function pin(x, y) {
  c.beginPath();
  c.arc(x, y, 13, 0, 7);
  c.fillStyle = '#ff594338';
  c.fill();
  c.beginPath();
  c.arc(x, y, 6, 0, 7);
  c.fillStyle = red;
  c.fill();
  c.strokeStyle = '#fff3d4';
  c.lineWidth = 2;
  c.stroke();
}
function draw() {
  frame = 0;
  if (!view) return;
  $('#stage').classList.toggle('zoomed', zoom > 1);
  const bg = c.createRadialGradient(
    width * 0.47,
    height * 0.46,
    0,
    width * 0.47,
    height * 0.46,
    Math.max(width, height) * 0.72,
  );
  bg.addColorStop(0, '#18303b');
  bg.addColorStop(1, '#07131d');
  rect(0, 0, width, height, bg);
  let unit = scale * 100;
  while (unit < 38) unit *= 5;
  while (unit > 190) unit /= 5;
  for (let x = x0 % unit; x < width; x += unit) line(x, 0, x, height, '#93c4d012');
  for (let y = y0 % unit; y < height; y += unit) line(0, y, width, y, '#93c4d012');
  if (view.d < 0) section();
  else plan(floors[view.d]);
}
function section() {
  const step = (bounds()[1] * scale) / 20,
    mid = x0 + 500 * scale;
  const factor = Math.min(1.3, scale),
    top = y0 + step * 0.9;
  const font = Math.max(11, 15 * factor);
  const tx = x0 + 34 * scale,
    rx = x0 + 975 * scale;
  if (width > 580 && top - step * 0.9 > 91) {
    label('LEVEL', tx, top - step * 0.9, 11, gold);
    label('ROOMS', rx, top - step * 0.9, 11, gold, 'right');
  }
  for (const f of floors) {
    const d = f.d,
      cy = top + d * step,
      h = step * 0.84;
    const w = scale * (89 + 660 * Math.sqrt(count(f) / 18936)),
      l = mid - w / 2,
      t = cy - h / 2;
    const active = d === hover;
    if (active) rect(x0, cy - step / 2, 1000 * scale, step, '#f3d39618');
    c.setLineDash([2, 4]);
    line(tx + 16, cy, l - 6, cy, '#69849288');
    line(l + w + 6, cy, rx - 44, cy, '#69849288');
    c.setLineDash([]);
    label(pad(d), tx, cy, font, active || d === current.d ? gold : '#a9c5cb');
    label(fmt(count(f)), rx, cy, font, active || d === current.d ? gold : '#c9d6d3', 'right');
    rect(l, t, w, h, active ? '#79664b' : '#14252c');
    const cols = Math.min(count(f), Math.max(1, Math.floor(w / Math.max(2.5, 4.2 * factor))));
    const cell = w / cols;
    for (let i = 0; i < cols; i++) {
      const r = f.rooms[Math.floor((i / cols) * count(f))];
      const lit = ((i * 397 + d * 107) % 97) / 97;
      c.globalAlpha = active ? 0.86 : 0.33 + 0.48 * lit;
      rect(l + i * cell + 0.55, t + 1, cell - 1, h - 2, r.color);
      c.globalAlpha = 1;
      if (cell < 10 && lit > 0.5)
        rect(l + i * cell + 0.6, t + h * 0.56, cell - 1, h * 0.34, '#0c24338c');
    }
    const bays = Math.max(1, Math.round(w / (h * 0.85))),
      span = w / bays;
    for (let i = 0; i < bays; i++) {
      const x = l + i * span;
      line(x, t, x, t + h, '#061823', 2);
      if (span > 7 && h > 8) {
        c.beginPath();
        c.moveTo(x, t + h * 0.4);
        c.quadraticCurveTo(x + span * 0.5, t - h * 0.23, x + span, t + h * 0.4);
        c.strokeStyle = '#091822bb';
        c.lineWidth = 1.6;
        c.stroke();
      }
    }
    const edge = active ? '#ffebae' : '#c3ab7b';
    line(l - 4, t, l + w + 4, t, edge, active ? 2 : 1);
    line(l - 4, t + h, l + w + 4, t + h, edge);
    for (const x of [l, l + w]) line(x, t, x, t + h, edge);
    rect(mid - 5, t, 10, step, '#11212b');
    for (const k of [-4, 4]) line(mid + k, t, mid + k, t + step, '#d7ad6e');
    if (d === current.d) pin(l + w * (current.cx / f.w), cy);
  }
  const apex = top - step * 0.45;
  for (const k of [-1, 1]) {
    line(mid, apex - step * 0.62, mid + scale * k * 48, apex, gold);
    line(mid + scale * k * 15, apex - step * 0.49, mid + scale * k * 15, apex, gold);
    line(mid, apex - step * 0.62, mid + k * 5, apex - step * 0.78, gold);
  }
  line(mid, apex - step * 0.93, mid, apex, gold);
  const bottom = top + 18.5 * step;
  for (let i = 0; i < 3; i++)
    line(
      mid - (90 + i * 18) * scale,
      bottom + i * 4,
      mid + (90 + i * 18) * scale,
      bottom + i * 4,
      '#b39870',
    );
}
function plan(f) {
  const inset = 8 * scale,
    show = scale > 0.39,
    labels = [],
    groups = new Map();
  $('#guide').textContent =
    scale > 1.1 && width > 530
      ? '◇ Other hierarchy passage    ·    ✧ Another meaning'
      : scale < 0.32
        ? 'Tap a district to zoom in'
        : 'Tap a room to inspect it';
  const a = x0,
    b = y0;
  rect(a - 3, b - 3, f.w * scale + 6, f.h * scale + 6, '#a5bac362');
  rect(a, b, f.w * scale, f.h * scale, '#0a1a23');
  for (const r of f.rooms) {
    const x = a + r.x * scale + inset,
      y = b + r.y * scale + inset,
      w = r.w * scale - 2 * inset,
      h = r.h * scale - 2 * inset;
    if (x > width || x + w < 0 || y > height || y + h < 0) continue;
    const selected = r === current,
      hot = r === hover;
    const col = selected ? red : hot ? gold : r.color;
    rect(x, y, w, h, col + (hot || selected ? '80' : show ? '3d' : r.i % 3 === 0 ? 'aa' : '82'));
    if (scale > 0.085) {
      c.strokeStyle = col;
      c.lineWidth = hot || selected ? 2 : Math.min(1.6, scale * 4);
      c.strokeRect(x, y, w, h);
    }
    if (show) {
      if (w > 98 && h > 84) {
        const edge = x + w - 12;
        if (r.ambiguous) label('✧', edge, y + h - 13, 19, gold);
        if (r.up.length > 1) label('◇', edge - (r.ambiguous ? 21 : 0), y + h - 13, 17, '#d7c2ef');
        if (r.up.length) {
          const sx = x + 8,
            sy = y + h - 20;
          for (let i = 0; i < 6; i++) line(sx, sy + i * 2.7, sx + 16, sy + i * 2.7, col, 1);
          line(sx, sy, sx, sy + 13.5, col);
          line(sx + 16, sy, sx + 16, sy + 13.5, col);
        }
      }
      const door = Math.min(w * 0.33, 17 * scale);
      rect(x + (w - door) / 2, y - 2, door, 4, ink);
      if (scale > 0.65) {
        const left = x + (w - door) / 2;
        line(left, y, left, y + door, col);
        c.beginPath();
        c.arc(left, y, door, 0, Math.PI / 2);
        c.strokeStyle = col + 'aa';
        c.lineWidth = 0.8;
        c.stroke();
      }
    }
    if (w > 51 && h > 33) labels.push([r, x, y, w, h]);
    else {
      const k = Math.max(0, r.d - Math.max(1, Math.ceil(Math.log2(1.2 / scale) * 0.85)));
      const p = r.path[k];
      if (!groups.has(p)) groups.set(p, []);
      groups.get(p).push(r);
    }
  }
  const used = [];
  for (const [p, rs] of [...groups].sort((a, b) => b[1].length - a[1].length)) {
    if (rs.length < 3 || rs.length * scale * scale * 10000 < 2200) continue;
    let mx = 0,
      my = 0;
    for (const v of rs) {
      mx += v.cx;
      my += v.cy;
    }
    mx /= rs.length;
    my /= rs.length;
    const dist = (v) => (v.cx - mx) ** 2 + (v.cy - my) ** 2;
    const r = rs.reduce((best, v) => (dist(v) < dist(best) ? v : best));
    const x = a + r.cx * scale,
      y = b + r.cy * scale;
    const text = cap(p.name),
      size = rs.length > 50 ? 21 : 16;
    c.font = size + 'px Babel';
    const w = c.measureText(text).width + 18;
    if (
      x - w / 2 < 0 ||
      x + w / 2 > width ||
      y < 68 ||
      y > height - 36 ||
      used.some(([u, v, z]) => Math.abs(x - u) < (w + z) / 2 + 15 && Math.abs(y - v) < 48)
    )
      continue;
    used.push([x, y, w]);
    rect(x - w / 2, y - 14, w, 28, '#081822e8');
    label(text, x, y + 1, size, ivory, 'center', 'Babel');
  }
  for (const [r, x, y, w, h] of labels) {
    const s = Math.min(19, Math.max(11, w / 7)),
      cx = x + w / 2,
      cy = y + h * 0.55;
    c.font = s + 'px Source';
    let lines = [''];
    for (const word of cap(r.name).split(' ')) {
      const i = lines.length - 1,
        next = (lines[i] + ' ' + word).trim();
      if (lines[i] && c.measureText(next).width > w - 5) lines.push(word);
      else lines[i] = next;
    }
    if (lines.length * s > h * 0.64 || lines.some((l) => c.measureText(l).width > w - 4)) continue;
    lines.forEach((l, i) =>
      label(l, cx, cy + (i - (lines.length - 1) / 2) * s, s, ivory, 'center', 'Source', true),
    );
  }
  if (current.d === f.d)
    pin(a + current.cx * scale, b + current.cy * scale - (scale > 0.8 ? current.h * scale * 0.19 : 0));
  const metres = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((k) => k * scale * 10 >= 45) || 1000;
  const end = width - 24,
    len = metres * scale * 10;
  if (len < width * 0.38) {
    rect(end - len - 7, 13, len + 14, 38, '#091820cf');
    label(metres + ' m', end - len / 2, 26, 13, ivory);
    line(end - len, 41, end, 41, gold, 2);
    for (const u of [end - len, end]) line(u, 36, u, 44, gold);
  }
}
function hit(x, y) {
  const [u, v] = point(x, y);
  if (view.d < 0) {
    const d = Math.round(v / (bounds()[1] / 20) - 0.9);
    return d >= 0 && d < floors.length && u >= -40 && u <= 1040 ? d : null;
  }
  return (
    floors[view.d].rooms.find((r) => u >= r.x && u < r.x + r.w && v >= r.y && v < r.y + r.h) || null
  );
}
function constrain() {
  const [w, h] = bounds();
  x0 = Math.min(width * 0.91, Math.max(width * 0.09 - w * scale, x0));
  y0 = Math.min(height * 0.91, Math.max(height * 0.09 - h * scale, y0));
}
function magnify(amount, x = width / 2, y = height / 2) {
  if (!view) return;
  const [u, v] = point(x, y);
  $('#tip').hidden = true;
  hover = null;
  zoom = Math.max(1, Math.min(zoom * amount, view.d < 0 ? 5 : Math.max(3, 3.8 / base())));
  if (zoom === 1) {
    const [w, h] = bounds();
    focusAt(w / 2, h / 2, 1);
    return;
  }
  scale = base() * zoom;
  x0 = x - u * scale;
  y0 = y - v * scale;
  constrain();
  request();
}
$('#plus').onclick = () => magnify(1.7);
$('#minus').onclick = () => magnify(1 / 1.7);
$('#fit').onclick = () => {
  if (view) {
    const [w, h] = bounds();
    focusAt(w / 2, h / 2, 1);
  }
};
canvas.onwheel = (e) => {
  e.preventDefault();
  magnify(Math.exp(-Math.max(-0.55, Math.min(0.55, e.deltaY * 0.0025))), e.offsetX, e.offsetY);
};
const fingers = new Map();
let drag = false,
  origin;
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId);
  origin = [e.offsetX, e.offsetY];
  fingers.set(e.pointerId, origin);
  drag = fingers.size > 1;
  $('#tip').hidden = true;
};
canvas.onpointermove = (e) => {
  if (!view) return;
  const x = e.offsetX,
    y = e.offsetY,
    prev = fingers.get(e.pointerId);
  if (!prev) {
    if (e.pointerType !== 'mouse') return;
    const h = hit(x, y),
      tip = $('#tip');
    if (h !== hover) {
      hover = h;
      request();
    }
    canvas.style.cursor = h === null ? 'grab' : 'pointer';
    tip.hidden = h === null;
    if (h !== null) {
      tip.textContent =
        view.d < 0 ? 'Level ' + pad(h) + ' · ' + fmt(count(floors[h])) + ' rooms' : cap(h.name);
      tip.style.left = Math.max(0, Math.min(width - tip.offsetWidth - 5, x + 15)) + 'px';
      tip.style.top = Math.max(0, y - tip.offsetHeight - 9) + 'px';
    }
    return;
  }
  fingers.set(e.pointerId, [x, y]);
  if (Math.hypot(x - origin[0], y - origin[1]) > 5) drag = true;
  if (!drag) return;
  if (fingers.size === 2) {
    const [u, v] = [...fingers].find(([id]) => id !== e.pointerId)[1];
    magnify(Math.hypot(x - u, y - v) / Math.max(1, Math.hypot(prev[0] - u, prev[1] - v)), u, v);
  } else if (fingers.size === 1) {
    x0 += x - prev[0];
    y0 += y - prev[1];
    constrain();
    request();
  }
};
canvas.onpointerleave = () => {
  $('#tip').hidden = true;
  hover = null;
  request();
};
canvas.onpointercancel = (e) => {
  fingers.delete(e.pointerId);
  drag = true;
};
canvas.onpointerup = (e) => {
  fingers.delete(e.pointerId);
  if (!view || drag) return;
  const h = hit(e.offsetX, e.offsetY);
  if (h !== null) {
    if (view.d < 0) floor(h);
    else if (scale < 0.32) focusAt(h.cx, h.cy, Math.min(0.78, Math.max(0.5, scale * 2)) / base());
    else visit(h);
  }
};
async function start() {
  const r = await fetch('data/tower.json');
  if (!r.ok) throw Error(r.status);
  build(await r.json());
  resize();
  const params = new URLSearchParams(location.search);
  const room = byId(Number(params.get('room')));
  if (room) visit(room);
  else if (params.has('level') && floors[Number(params.get('level'))])
    floor(Number(params.get('level')));
  else tower();
  document.fonts.ready.then(request);
}
start().catch((e) => {
  console.error(e);
  $('#guide').textContent = 'Unable to load the atlas. Reload to try again.';
});
