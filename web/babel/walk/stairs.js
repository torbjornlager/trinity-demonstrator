import { layout, puppy } from './floor.js';
export const tango = 107057829,
  dog = 102084071,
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
  // The atlas places the two branches far apart. Give each its own
  // floor origins below Entity, with parallel stair openings at the summit.
  const music = [];
  next = tango;
  for (let d = 6; d > 0; d--) {
    const row = data[d][2].find((r) => r[0] === next);
    music.unshift({ id: next, d, h: row[6] / 10 - 1.6 });
    next = row[2][0];
  }
  let x = route.at(-1).cx - 1.7,
    top = route.at(-2).top,
    dir = -1;
  for (const r of music) {
    const foot = top - dir * Math.min(4.56, r.h - 2.15);
    const cx = x - dir * 1.6,
      cz = foot + dir * (r.h / 2 - 1.65);
    Object.assign(r, { x, dir, foot, top, cx, cz });
    x = cx - dir * 1.6;
    top = foot;
    dir = -dir;
  }
  const base = music.find((r) => r.id === id) ?? route[9 - start.d];
  const anchor = start.rooms.find((q) => q.id === base.id);
  const dx = anchor.cx - base.cx,
    dz = anchor.cz - base.cz;
  function place(r, d) {
    const level = r === base ? start : layout(data, r.id, r.cx + dx, r.cz + dz);
    level.height = (9 - d) * rise;
    level.music = !!r.d;
    level.flights = [];
    return level;
  }
  const levels = route.map((r, i) => place(r, 9 - i));
  const flights = [];
  for (const [i, r] of route.slice(0, -1).entries()) {
    const q = levels[i].rooms.find((q) => q.id === r.id);
    connect(
      flights,
      levels[i],
      levels[i + 1],
      q,
      route[i + 1].id,
      r.x + dx,
      r.dir,
      r.foot + dz,
      r.top + dz,
    );
    if (!i) {
      const other = levels[0].rooms.find((q) => q.id === pug);
      connect(
        flights,
        levels[0],
        levels[1],
        other,
        dog,
        other.cx + 3.35,
        -1,
        other.cz + 1.52,
        other.cz - 3.04,
      );
    }
  }
  let upper = levels.at(-1),
    parentId = route.at(-1).id;
  for (const r of music) {
    const level = place(r, r.d);
    levels.push(level);
    connect(
      flights,
      level,
      upper,
      level.rooms.find((q) => q.id === r.id),
      parentId,
      r.x + dx,
      r.dir,
      r.foot + dz,
      r.top + dz,
    );
    upper = level;
    parentId = r.id;
  }
  return navigation(start, levels, flights);
}
function connect(flights, low, high, q, parentId, x, dir, foot, top) {
  const parent = high.rooms.find((q) => q.id === parentId);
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

function navigation(start, levels, flights) {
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

// Atlas depth follows one parent only. Other parents can even share the
// child's atlas floor, so use two independent local frames for each edge.
export function directory(data) {
  const nouns = new Map();
  data.forEach(([, , rows], d) =>
    rows.forEach(([id, names, up, , , w, h], i) => {
      nouns.set(id, { id, names, name: names[0], up, down: [], w: w / 10 - 1.6, h: h / 10 - 1.6, d, i });
    }),
  );
  for (const q of nouns.values()) for (const parent of q.up) nouns.get(parent).down.push(q.id);
  return nouns;
}

export function planFlight(child, parent, up, p) {
  const here = up ? child : parent;
  const side = here.id === puppy || p.x <= here.cx ? 1 : -1;
  const offset = (q) => Math.min(q.w / 2 - 0.97, Math.max(1.2, q.w * 0.31));
  const x = here.cx + side * offset(here);
  const dir = (p.z <= here.cz ? 1 : -1) * (up ? 1 : -1);
  const run = Math.min(4.56, child.h - 2.08, (parent.h - 2.08) / 0.685);
  const foot = up ? here.cz - dir * (here.h / 2 - 1.65) : here.cz + dir * (here.h / 2 - 1.65 - run);
  const top = foot + dir * run;
  const there = up ? parent : child;
  const cx = x - (there.id === puppy ? 1 : side) * offset(there);
  const cz = up ? top - dir * (there.h / 2 - 1.65) : foot + dir * (there.h / 2 - 1.65);
  return { x, dir, foot, top, cx, cz };
}

export function generate(data, nouns, room, id, p) {
  const up = room.up.includes(id),
    target = nouns.get(id);
  if (!target || (!up && !target.up.includes(room.id)))
    throw Error('Choose a direct WordNet neighbour.');
  const { x, dir, foot, top, cx, cz } = planFlight(up ? room : target, up ? target : room, up, p);
  if (Math.abs(x - p.x) < 1.12 && (p.z - (up ? foot : top)) * dir * (up ? 1 : -1) >= -0.22)
    throw Error('Move to the centre of the room to leave space for the stairs.');
  const start = layout(data, room.id, room.cx, room.cz);
  const end = layout(data, id, cx, cz);
  const [low, high] = up ? [start, end] : [end, start];
  low.height = 0;
  high.height = low.height + rise;
  low.flights = [];
  high.flights = [];
  const flights = [];
  connect(flights, low, high, low.origin, high.origin.id, x, dir, foot, top);
  flights[0].generated = true;
  return navigation(start, [low, high], flights);
}
