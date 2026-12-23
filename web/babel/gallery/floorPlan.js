import { fetchRoom, layout, passageLength, flight } from './explore.js';

// World metres, +Z at the top. Each branch has its own arrival direction
// and door page. A synset alone does not determine a room's neighbours.
export function floorPlan(c, view, trail, eye, redraw) {
  const box = { x: 42, y: 168, w: 1356, h: 765 };
  const cx = 720,
    cy = 550;
  const rooms = [{ view, trail, x: 0, z: 0, depth: 0 }],
    paths = [];
  let scale = 18,
    ox = 0,
    oz = 0,
    closed = false,
    building = false,
    level = 0;
  let marker;
  function centre() {
    const p = eye().position;
    ox = p.x;
    oz = p.z;
  }
  centre();
  async function expand() {
    if (building) return;
    building = true;
    // Load only on opening and zooming out, never during ordinary play.
    while (!closed && level < (scale < 9 ? 3 : scale < 16 ? 2 : 1)) {
      const depth = level++;
      for (const node of rooms.filter((r) => r.depth === depth)) {
        if (closed) return;
        const { view: v, trail: t, x, z } = node;
        const links = await Promise.all(
          v.slots.map(async (edge, i) => {
            if (i === node.entrance || (v.lift && i === 0) || !edge) return;
            const dx = [0, 1, 0, -1][i],
              dz = [1, 0, -1, 0][i];
            const len = edge.relation === 'arcade' ? 1.4 : passageLength(edge);
            const path = { x: x + dx * v.radius, z: z + dz * v.radius, dx, dz, len, edge };
            if (edge.relation === 'arcade') return { path };
            try {
              const data = await fetchRoom(edge.target);
              const next = edge.returning
                ? t.slice(0, -1)
                : [...t, { room: v.room, page: v.page, direction: i }];
              const dest = layout(data, next, edge.returning ? v.back.page : 0);
              const distance = v.radius + len + dest.radius;
              return {
                path,
                room: {
                  view: dest,
                  trail: next,
                  x: x + dx * distance,
                  z: z + dz * distance,
                  depth: depth + 1,
                  entrance: (i + 2) % 4,
                },
              };
            } catch {
              return { path };
            }
          }),
        );
        if (closed) return;
        for (const link of links) {
          if (!link) continue;
          const { room, path } = link;
          // Different storeys can overlap in projection. Don't invent a junction.
          if (
            room &&
            rooms.some(
              (r) =>
                Math.max(Math.abs(r.x - room.x), Math.abs(r.z - room.z)) <
                r.view.radius + room.view.radius + 0.25,
            )
          )
            continue;
          if (room) rooms.push(room);
          else path.endLabel = path.edge.name;
          paths.push(path);
        }
        redraw();
      }
    }
    building = false;
  }
  function pan(dx, dy) {
    ox -= dx / scale;
    oz += dy / scale;
    redraw();
  }
  function zoom(k, x = cx, y = cy) {
    const old = scale;
    scale = Math.min(80, Math.max(5, scale * k));
    ox += (x - cx) * (1 / old - 1 / scale);
    oz -= (y - cy) * (1 / old - 1 / scale);
    expand();
    redraw();
  }
  const X = (x) => cx + (x - ox) * scale,
    Y = (z) => cy - (z - oz) * scale;
  function label(name, x, y, width, size, color) {
    c.fillStyle = color;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '600 ' + size + 'px Source, sans-serif';
    c.fillText(name, x, y, width);
  }
  function draw() {
    const p = eye().position,
      dir = eye().getForwardRay().direction;
    marker = [p.x, p.z, dir.x, dir.z];
    c.save();
    c.beginPath();
    c.rect(box.x, box.y, box.w, box.h);
    c.clip();
    c.fillStyle = '#0a1c1c';
    c.fillRect(box.x, box.y, box.w, box.h);
    const grid = scale * (scale < 12 ? 5 : scale < 32 ? 2 : 1);
    c.fillStyle = '#183030';
    for (let i = X(0) % grid; i < 1440; i += grid) c.fillRect(i, 0, 1, 1080);
    for (let i = Y(0) % grid; i < 950; i += grid) c.fillRect(0, i, 1440, 1);
    for (const r of rooms) {
      const a = r.view.radius * scale;
      c.fillStyle = r.depth ? '#233c3b' : '#34534a';
      c.strokeStyle = r.depth ? '#7b9b93' : '#ffd797';
      c.lineWidth = r.depth ? 3 : 5;
      c.fillRect(X(r.x) - a, Y(r.z) - a, 2 * a, 2 * a);
      c.strokeRect(X(r.x) - a, Y(r.z) - a, 2 * a, 2 * a);
    }
    for (const { x, z, dx, dz, len, edge, endLabel } of paths) {
      c.save();
      c.translate(X(x), Y(z));
      c.rotate(Math.atan2(dx, dz));
      const w = scale * (edge.escalator ? 1.12 : 0.97),
        l = scale * len;
      c.fillStyle = '#284342';
      c.fillRect(-w, -l - 2, 2 * w, l + 4);
      c.lineWidth = 2;
      c.strokeStyle = '#98afa5';
      for (const s of [-1, 1]) c.strokeRect(s * w, -l, 0.2, l);
      if (edge.arches) {
        edge.arches.forEach((word, i) => {
          const s = i < 6 ? -1 : 1,
            y = -(1 + 2 * (i % 6)) * scale;
          c.fillStyle = '#88dbca';
          c.fillRect(s * w - 3, y - scale * 0.42, 6, scale * 0.84);
          if (scale >= 32) {
            c.save();
            c.translate(s * (w + scale), y);
            c.rotate(-Math.atan2(dx, dz));
            label(word.name, 0, 0, 1.8 * scale, 19, '#b1e6d9');
            c.restore();
          }
        });
      } else if (edge.relation !== 'arcade') {
        const up = edge.relation === 'up',
          start = edge.escalator && !up ? flight.top : flight.bottom;
        const run = flight.run * (edge.escalator ? 1 : 0.5);
        c.fillStyle = '#68897f';
        for (let i = 0; i <= (run * scale) / 8; i++) c.fillRect(-w, -start * scale - i * 8, 2 * w, 1.6);
        if (edge.escalator) c.fillRect(-1, -l, 2, l);
        const sign = up ? -1 : 1;
        c.translate(0, -l / 2);
        c.fillStyle = '#ffda91';
        c.beginPath();
        c.moveTo(0, sign * w * 0.8);
        c.lineTo(w * 0.55, -sign * w * 0.5);
        c.lineTo(-w * 0.55, -sign * w * 0.5);
        c.fill();
      }
      c.restore();
      if (endLabel) label(endLabel, X(x + dx * (len + 2)), Y(z + dz * (len + 2)), 165, 24, '#c7ddd5');
    }
    if (view.lift) {
      c.fillStyle = '#48635d';
      c.strokeStyle = '#ffd797';
      c.lineWidth = 3;
      c.fillRect(X(-1.6), Y(view.radius + 3.5), 3.2 * scale, 3.5 * scale);
      c.strokeRect(X(-1.6), Y(view.radius + 3.5), 3.2 * scale, 3.5 * scale);
      label('Lift', X(0), Y(view.radius + 2), 3 * scale, 24, '#fff4dc');
    }
    for (const r of rooms) {
      const a = r.view.radius * scale;
      // The header already names the current room. Leave the marker clear.
      const here = !r.depth && Math.max(Math.abs(p.x), Math.abs(p.z)) < r.view.radius;
      if (here && a < 60) continue;
      const title = r.view.room.name;
      const size = Math.max(16, Math.min(32, a * 0.37));
      const words = title.split(' '),
        split = words.length > 1 && a < 120;
      const lines = split ? [words.shift(), words.join(' ')] : [title];
      const y =
        Y(r.z) + (here ? (p.z > 0 ? 1 : -1) * (a - size * (split ? 1.1 : 0.8)) : a > 55 ? -size * 0.42 : 0);
      lines.forEach((str, i) =>
        label(
          str,
          X(r.x),
          y + (i - (lines.length - 1) / 2) * size,
          2 * a - 10,
          size,
          r.depth ? '#e1f3eb' : '#ffe1a7',
        ),
      );
      if (!here && a > 55)
        label(
          'D ' + r.view.room.depth,
          X(r.x),
          y + size * (split ? 1.37 : 1.04),
          a * 1.7,
          Math.min(24, size * 0.8),
          '#aed1c6',
        );
    }
    c.translate(X(p.x), Y(p.z));
    c.rotate(Math.atan2(dir.x, dir.z));
    c.fillStyle = '#ff615c';
    c.beginPath();
    c.moveTo(0, -30);
    c.lineTo(-10, -13);
    c.lineTo(10, -13);
    c.fill();
    c.beginPath();
    c.arc(0, 0, 12, 0, 2 * Math.PI);
    c.fillStyle = '#ff3838';
    c.fill();
    c.strokeStyle = 'white';
    c.lineWidth = 4;
    c.stroke();
    c.restore();
  }
  function update() {
    if (!marker) return;
    const p = eye().position,
      d = eye().getForwardRay().direction;
    if ([p.x, p.z, d.x, d.z].some((v, i) => Math.abs(v - marker[i]) > 0.035)) redraw();
  }
  queueMicrotask(expand);
  return {
    draw,
    update,
    pan,
    zoom,
    box,
    focus: (x, y) => pan(cx - x, cy - y),
    centre: () => {
      centre();
      redraw();
    },
    close: () => (closed = true),
    get scale() {
      return scale;
    },
  };
}
