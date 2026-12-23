import { layout, puppy } from './floor.js';
export const dog = 102084071,
  pug = 102110958,
  rise = 4.5,
  steps = 24;
const clamp = (v, l, r) => Math.max(l, Math.min(v, r));

// Follow the atlas's primary parent chain. Translate whole floors so that
// the arrival and departure stairs share a landing without moving any rooms.
export function tower(data, id) {
  const start = layout(data, id);
  start.height = 0;
  if (start.d > 9)
    return { start, levels: [start], floor: start, height: 0, move: start.move, reset() {} };
  const route = [];
  let next = puppy;
  for (let d = 9; d >= 0; d--) {
    const row = data[d][2].find((r) => r[0] === next);
    const offset = route.length ? 1.7 : 3.35;
    const prev = route.at(-1);
    const side = route.length % 2 ? -1 : 1;
    const h = row[6] / 10 - 1.6;
    const cx = prev ? prev.x + side * offset : 0;
    const cz = !prev ? 0 : d === 8 ? 4.1 : prev.top - prev.dir * (h / 2 - 1.65);
    const dir = d === 8 ? 1 : prev ? -prev.dir : 1;
    const foot = d === 9 ? -1.52 : d === 8 ? cz + 0.55 : prev.top;
    const top = d === 9 ? 3.04 : foot + dir * Math.min(4.56, h - 2.15);
    route.push({ id: next, cx, cz, x: cx + side * offset, dir, foot, top });
    next = row[2][0];
  }
  const base = route[9 - start.d],
    anchor = start.rooms.find((q) => q.id === base.id);
  const dx = anchor.cx - base.cx,
    dz = anchor.cz - base.cz;
  const levels = route.map((r, i) => {
    const level = 9 - i === start.d ? start : layout(data, r.id, r.cx + dx, r.cz + dz);
    level.height = i * rise;
    level.flights = [];
    return level;
  });
  const flights = [];
  function connect(i, q, x, dir, foot, top) {
    const low = levels[i],
      high = levels[i + 1];
    const parent = high.rooms.find((q) => q.id === route[i + 1].id);
    if (!q.up.includes(parent.id)) throw Error('Missing WordNet staircase');
    const run = (top - foot) * dir,
      cut = foot + dir * run * 0.315;
    const f = {
      low,
      high,
      parent,
      x,
      dir,
      foot,
      top,
      run,
      cut,
      child: q,
      left: x - 0.94,
      right: x + 0.94,
      s: Math.min(cut, top),
      n: Math.max(cut, top),
    };
    q.flight = f;
    (parent.flights ??= []).push(f);
    low.flights.push(f);
    high.flights.push(f);
    flights.push(f);
  }
  for (const [i, r] of route.slice(0, -1).entries()) {
    const q = levels[i].rooms.find((q) => q.id === r.id);
    connect(i, q, r.x + dx, r.dir, r.foot + dz, r.top + dz);
    if (!i) {
      const other = levels[0].rooms.find((q) => q.id === pug);
      connect(0, other, other.cx + 3.35, -1, other.cz + 1.52, other.cz - 3.04);
    }
  }
  let deck = start,
    on = null,
    height = start.height;
  function advance(p, x, z) {
    if (on) {
      const t = (z - on.foot) * on.dir;
      if (Math.abs(x - on.x) > 0.7) return;
      if (t <= 0) {
        deck = on.low;
        on = null;
        height = deck.height;
      } else if (t >= on.run) {
        deck = on.high;
        on = null;
        height = deck.height;
      } else height = on.low.height + (t / on.run) * rise;
    } else {
      if (deck.blocked(x, z)) return;
      for (const f of deck.flights) {
        if (Math.abs(x - f.x) > 1.12) continue;
        const t = (z - f.foot) * f.dir,
          old = (p.z - f.foot) * f.dir;
        if (deck === f.low) {
          if (t < 0 || t > f.run + 0.22) continue;
          if (old > 0 || Math.abs(x - f.x) > 0.7) return;
        } else {
          if (t > f.run || t < f.run * 0.315 - 0.22) continue;
          if (old < f.run || Math.abs(x - f.x) > 0.7) return;
        }
        on = f;
        height = f.low.height + clamp(t / f.run, 0, 1) * rise;
        break;
      }
    }
    p.x = x;
    p.z = z;
  }
  return {
    start,
    levels,
    flights,
    get floor() {
      return on ? (height >= on.low.height + rise / 2 ? on.high : on.low) : deck;
    },
    get height() {
      return height;
    },
    get flight() {
      return on;
    },
    reset() {
      deck = start;
      on = null;
      height = start.height;
    },
    move(p, dx, dz) {
      const count = Math.ceil(Math.hypot(dx, dz) / 0.075);
      for (let i = 0; i < count; i++) {
        if (dx) advance(p, p.x + dx / count, p.z);
        if (dz) advance(p, p.x, p.z + dz / count);
      }
    },
  };
}
