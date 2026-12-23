// North is +Z in Babylon and -Y on the atlas. Keep the start near the
// origin for WebXR. All dimensions below are metres.
export const puppy = 101322604;
export function layout(data, id, east = 0, north = 0) {
  const d = data.findIndex(([, , rows]) => rows.some((r) => r[0] === id));
  if (d < 0) throw Error('Unknown room number');
  const [w, h, rows] = data[d],
    origin = rows.find((r) => r[0] === id);
  const ox = (origin[3] + origin[5] / 2) / 10 - east,
    oz = (origin[4] + origin[6] / 2) / 10 + north;
  // Complete the second half of the lane along the exterior boundary.
  const limit = { l: -ox - 0.8, r: w / 10 - ox + 0.8, n: oz + 0.8, s: oz - h / 10 - 0.8 };
  const cells = new Map(),
    key = (x, z) => Math.floor(x / 12) + ':' + Math.floor(z / 12);
  const rooms = rows.map(([rid, names, up, x, y, a, b], i) => {
    const l = x / 10 - ox + 0.8,
      n = oz - y / 10 - 0.8,
      r = l + a / 10 - 1.6,
      s = n - b / 10 + 1.6;
    const cx = (l + r) / 2,
      cz = (s + n) / 2,
      door = Math.min(0.99, (r - l) * 0.29);
    const walls = [
      [l - 0.06, r + 0.06, s - 0.06, s + 0.06],
      [l - 0.06, l + 0.06, s, n],
      [r - 0.06, r + 0.06, s, n],
      [l - 0.06, cx - door, n - 0.06, n + 0.06],
      [cx + door, r + 0.06, n - 0.06, n + 0.06],
    ];
    const room = {
      id: rid,
      names,
      up,
      i,
      l,
      n,
      r,
      s,
      cx,
      cz,
      door,
      w: r - l,
      h: n - s,
      walls,
      name: names[0][0].toUpperCase() + names[0].slice(1),
    };
    for (let u = Math.floor(l / 12); u <= Math.floor(r / 12); u++)
      for (let v = Math.floor(s / 12); v <= Math.floor(n / 12); v++) {
        const k = u + ':' + v;
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(room);
      }
    return room;
  });
  function near(x, z, range) {
    const found = new Set();
    for (let u = Math.floor((x - range) / 12); u <= Math.floor((x + range) / 12); u++)
      for (let v = Math.floor((z - range) / 12); v <= Math.floor((z + range) / 12); v++)
        for (const r of cells.get(u + ':' + v) || [])
          if (x >= r.l - range && x <= r.r + range && z >= r.s - range && z <= r.n + range) found.add(r);
    return [...found];
  }
  function inside(x, z) {
    return cells.get(key(x, z))?.find((q) => x > q.l && x < q.r && z > q.s && z < q.n);
  }
  function blocked(x, z) {
    const t = 0.21;
    if (x < limit.l + t || x > limit.r - t || z < limit.s + t || z > limit.n - t) return true;
    for (const q of near(x, z, t)) {
      if (q.id === puppy && Math.hypot(x - q.cx + 1.95, z - q.cz - 1.88) < 0.76) return true;
      for (const [a, b, c, d] of q.walls)
        if (x > a - t && x < b + t && z > c - t && z < d + t) return true;
    }
    return false;
  }
  function move(p, dx, dz) {
    const count = Math.ceil(Math.hypot(dx, dz) / 0.09);
    for (let i = 0; i < count; i++) {
      if (!blocked(p.x + dx / count, p.z)) p.x += dx / count;
      if (!blocked(p.x, p.z + dz / count)) p.z += dz / count;
    }
  }
  // A short first walk, along the shared boundaries of Puppy and Pug.
  const start = rooms.find((r) => r.id === puppy),
    destination = rooms.find((r) => r.id === 102110958);
  const route = [];
  if (start && destination) {
    const lane = start.r + 0.8;
    route.push(
      [start.cx, start.n - 1.6],
      [start.cx, start.n + 0.8],
      [lane, start.n + 0.8],
      [lane, destination.n + 0.8],
      [destination.cx, destination.n + 0.8],
      [destination.cx, destination.n - 1.65],
    );
  }
  return { rooms, near, inside, limit, d, move, blocked, route, origin: rooms.find((r) => r.id === id) };
}
