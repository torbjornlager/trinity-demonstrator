import { layout, puppy } from './floor.js';
export const dog = 102084071,
  pug = 102110958,
  rise = 4.5,
  steps = 24;
const clamp = (v, l, r) => Math.max(l, Math.min(v, r));

// One translation per floor. Keep the requested starting room at x=z=0.
// The two parallel room centres lie 8.2 m apart. Face the two flights
// towards one another so their upper ends share a landing in Dog.
export function tower(data, id) {
  const start = layout(data, id);
  start.height = 0;
  if (start.d !== 8 && start.d !== 9)
    return {
      start,
      levels: [start],
      get floor() {
        return start;
      },
      height: 0,
      move: start.move,
      reset() {},
    };
  const lowStart = start.d === 9;
  const anchor = start.rooms.find((q) => q.id === (lowStart ? puppy : dog));
  const low = lowStart ? start : layout(data, puppy, anchor.cx - 1.65, anchor.cz - 4.1);
  const high = lowStart ? layout(data, dog, anchor.cx + 1.65, anchor.cz + 4.1) : start;
  low.height = 0;
  high.height = rise;
  const parent = high.rooms.find((q) => q.id === dog);
  const flights = [puppy, pug].map((id, i) => {
    const q = low.rooms.find((q) => q.id === id);
    if (!q.up.includes(parent.id)) throw Error('Missing WordNet staircase');
    const dir = i === 0 ? 1 : -1,
      x = q.cx + 3.35;
    const foot = q.cz - dir * 1.52,
      top = q.cz + dir * 3.04,
      run = (top - foot) * dir;
    const cut = foot + dir * 1.44;
    const flight = {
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
    q.flight = flight;
    return flight;
  });
  low.flights = high.flights = parent.flights = flights;
  let deck = start,
    on = null,
    height = start.height;
  function advance(p, x, z) {
    if (on) {
      const t = (z - on.foot) * on.dir;
      if (Math.abs(x - on.x) > 0.7) return;
      if (t <= 0) {
        deck = low;
        on = null;
        height = 0;
      } else if (t >= on.run) {
        deck = high;
        on = null;
        height = rise;
      } else height = (t / on.run) * rise;
    } else {
      if (deck.blocked(x, z)) return;
      for (const f of flights) {
        if (Math.abs(x - f.x) > 1.12) continue;
        const t = (z - f.foot) * f.dir,
          old = (p.z - f.foot) * f.dir;
        if (deck === low) {
          if (t < 0 || t > f.run + 0.22) continue;
          if (old > 0 || Math.abs(x - f.x) > 0.7) return;
        } else {
          if (t > f.run || t < 1.22) continue;
          if (old < f.run || Math.abs(x - f.x) > 0.7) return;
        }
        on = f;
        height = clamp(t / f.run, 0, 1) * rise;
        break;
      }
    }
    p.x = x;
    p.z = z;
  }
  return {
    start,
    levels: [low, high],
    flights,
    get floor() {
      return on ? (height >= rise / 2 ? high : low) : deck;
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
