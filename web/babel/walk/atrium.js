import { district, districtPlan } from './district.js';
// Polar coordinates, measured clockwise from north. Both drawing and
// collision use the same radial spans. Each crossing rises six metres.
const rad = Math.PI / 180;
export const decks = [
  [0, 10],
  [20, 25],
  [35, 41],
];
export const gates = [
  [0, -60, 101322604],
  [0, 60, 107020895],
  [0, -120, 100015388],
  [0, 120, 107057829],
  [1, 0, 100001740],
  [1, 60, 100002137],
  [1, 120, 105651399],
  [1, 180, 102084071],
  [1, -120, 106282651],
  [1, -60, 106156752],
  [2, 0, 109466280],
  [2, 45, 106000644],
  [2, 90, 109376198],
  [2, 135, 105999797],
  [2, 180, 107093273],
  [2, -135, 100028270],
  [2, -90, 105768806],
  [2, -45, 106123363],
].map(([d, a, id]) => ({ d, a: a * rad, id, r: decks[d][1] - 1.65 }));
export const spans = decks
  .slice(0, 2)
  .flatMap(([, r], d) =>
    [
      ...(d ? [-165, -105, -45, 15, 75, 135] : [-150, -90, -30, 30, 90, 150]),
      ...(d ? [90, -90] : [0, 180]),
    ].map((deg, i) => ({ a: deg * rad, r, d, lift: i >= 6 })),
  );
export function point(a, r, x = 0) {
  return [Math.sin(a) * r + Math.cos(a) * x, Math.cos(a) * r - Math.sin(a) * x];
}
export function local(p, a) {
  return [p.x * Math.sin(a) + p.z * Math.cos(a), p.x * Math.cos(a) - p.z * Math.sin(a)];
}
// Shared geometry for the treads, map and guided walk. Resample by arc
// length so every step has the same depth even at the tightest bend.
export const domains = [
  ['Natural History', 105794189],
  ['Civilisation', 108111783],
  ['Technology', 100949619],
  ['Geography', 106122178],
  ['Arts', 102743547],
  ['Abstraction', 100002137],
  ['Mind', 105611302],
  ['Events', 100029378],
].map(([label, id], i) => ({ label, id, a: (i * Math.PI) / 4, r: 45.35, d: 6 }));
export const balconies = [24, 36];
export const curves = Array.from({ length: 16 }, (_, i) => {
  const stage = i >> 3,
    base = (22.5 + (i % 8) * 45) * rad;
  const y = 12 + stage * 12;
  const raw = [];
  let length = 0;
  for (let j = 0; j <= 256; j++) {
    const t = j / 256,
      a = base + 33 * rad * t;
    const r = 42 - (stage ? 0 : 7 * (1 - t)) - (stage ? 13 : 11) * Math.sin(Math.PI * t);
    const [x, z] = point(a, r);
    if (j) length += Math.hypot(x - raw[j - 1].x, z - raw[j - 1].z);
    raw.push({ x, z, length });
  }
  const count = 64;
  let j = 1;
  const path = Array.from({ length: count + 1 }, (_, k) => {
    const d = (k * length) / count;
    while (j < 256 && raw[j].length < d) j++;
    const a = raw[j - 1],
      b = raw[j],
      t = (d - a.length) / (b.length - a.length);
    return { x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z), y: y + (12 * k) / count };
  });
  for (const [k, p] of path.entries()) {
    const a = path[Math.max(0, k - 1)],
      b = path[Math.min(count, k + 1)];
    p.yaw = Math.atan2(b.x - a.x, b.z - a.z);
  }
  return { path, length, stage };
});
const portals = [...gates, ...domains];
const delta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
export function atriumMotion(crown = false) {
  const link = district(crown === 'train');
  let height = ['canopy', 'river', 'train'].includes(crown)
      ? 32
      : crown === 'bridge'
        ? 24
        : crown
          ? 12
          : 0,
    curve = null,
    turn = 0,
    ride = null,
    locked = false;
  const lifts = spans.filter((s) => s.lift).map((s) => ({ ...s, y: 0 }));
  function surface(x, z) {
    if (z > 46 && (height >= 24 || height === -6)) {
      const y = link.surface(x, z, height);
      if (y !== undefined || height < 0) return y;
    }
    const r = Math.hypot(x, z);
    if (height >= 24) return r >= 42 && r <= 46.45 ? height : undefined;
    for (const [d, [l, h]] of decks.entries()) if (r >= l && r <= h) return d * 6;
    for (const s of spans) {
      const t = r - s.r;
      if (t < 0 || t > 10) continue;
      const [along, across] = local({ x, z }, s.a);
      if (along < 0 || Math.abs(across) > (s.lift ? 1.64 : 1.55)) continue;
      if (!s.lift) return s.d * 6 + t * 0.6;
      if (along - s.r >= 4.8) return s.d * 6 + 6;
      const car = lifts.find((l) => l.a === s.a && l.d === s.d);
      if (car.y === 0 || car.y === 6) return s.d * 6 + car.y;
      return;
    }
  }
  function advance(p, x, z) {
    const y = surface(x, z);
    if (y === undefined || Math.abs(y - height) > 0.22) return;
    for (const g of portals) {
      if (g.d * 6 !== y) continue;
      const [r, u] = local({ x, z }, g.a);
      if (Math.abs(r - g.r) < 0.58 && Math.abs(Math.abs(u) - 1.83) < 0.61) return;
    }
    p.x = x;
    p.z = z;
    height = y;
  }
  function move(p, dx, dz, dt, controls) {
    turn = 0;
    if (link.train.running || link.boat.sailing) return link.update(p, height, dt);
    if (link.moving) {
      const car = link.moving,
        event = link.update(p, height, dt);
      height = car.y;
      return event;
    }
    const dist = Math.hypot(dx, dz);
    if (!curve && height >= 12 && dist) {
      for (const flight of curves) {
        const { path } = flight;
        for (const sign of [1, -1]) {
          const end = sign === 1 ? path[0] : path.at(-1);
          if (height !== end.y || Math.hypot(p.x - end.x, p.z - end.z) > 1.65) continue;
          const forward = Math.sin(end.yaw) * dx + Math.cos(end.yaw) * dz;
          const radius = Math.hypot(p.x + dx, p.z + dz);
          if (radius >= (height === 12 ? 35 : 42) || sign * forward < 0.35 * dist) continue;
          curve = {
            flight,
            d: sign === 1 ? 0 : flight.length,
            sign,
            offsetX: p.x - end.x,
            offsetZ: p.z - end.z,
            initial: sign,
            last: undefined,
          };
          break;
        }
        if (curve) break;
      }
    }
    if (curve) {
      const { path, length } = curve.flight,
        n = path.length - 1;
      if (!dist) return;
      // Face along the path on flat screens. Ease into radial headings
      // at either end so a half turn lines up with the return journey.
      function sample(d) {
        const t = Math.min(1, Math.max(0, d / length));
        const i = Math.min(n - 1, Math.floor(t * n)),
          a = path[i],
          b = path[i + 1],
          u = t * n - i;
        const x = a.x + (b.x - a.x) * u,
          z = a.z + (b.z - a.z) * u;
        const yaw = a.yaw + delta(b.yaw, a.yaw) * u;
        const radial = Math.atan2(x, z) + (t < 0.5 ? Math.PI : 0);
        const weight = Math.max(0, 1 - Math.min(d, length - d) / 5);
        const scale = 1 + Math.max(0, -d, d - length) / Math.hypot(x, z);
        return {
          x: x * scale,
          z: z * scale,
          y: a.y + (b.y - a.y) * u,
          yaw: yaw + weight * delta(radial, yaw),
        };
      }
      const prev = sample(curve.d);
      const input = Math.atan2(dx, dz);
      if (!controls) curve.sign = Math.cos(input - prev.yaw) >= 0 ? 1 : -1;
      else if (curve.last !== undefined && Math.cos(input - curve.last) < -0.5) curve.sign *= -1;
      curve.last = input;
      curve.d = Math.max(-1, Math.min(length + 1, curve.d + curve.sign * dist));
      const here = sample(curve.d);
      const blend = Math.max(0, 1 - Math.abs(curve.initial === 1 ? curve.d : length - curve.d) / 3);
      p.x = here.x + blend * curve.offsetX;
      p.z = here.z + blend * curve.offsetZ;
      height = here.y;
      turn = delta(here.yaw, prev.yaw);
      if (curve.d === -1 || curve.d === length + 1) {
        curve = null;
        return 'landing';
      }
      return;
    }
    if (ride) {
      ride.t = Math.min(1, ride.t + dt / 3.6);
      const k = ride.t ** 2 * (3 - 2 * ride.t);
      ride.l.y = 6 * (ride.up ? k : 1 - k);
      height = 6 * ride.l.d + ride.l.y;
      if (ride.t === 1) {
        ride = null;
        locked = true;
        return 'arrived';
      }
      return;
    }
    const n = Math.ceil(Math.hypot(dx, dz) / 0.065);
    for (let i = 0; i < n; i++) {
      advance(p, p.x + dx / n, p.z);
      advance(p, p.x, p.z + dz / n);
    }
    if (p.z > 46 && (height >= 24 || height === -6)) return link.update(p, height, dt);
    let aboard = false;
    for (const l of lifts) {
      const [r, x] = local(p, l.a),
        t = r - l.r;
      if (Math.abs(x) > 4 || t < -6 || t > 12) continue;
      const h = height - l.d * 6;
      if (t <= 0 || t >= 4.8) {
        const goal = t <= 0 ? 0 : 6;
        l.y += Math.sign(goal - l.y) * Math.min(Math.abs(goal - l.y), dt * 4);
      } else {
        aboard = true;
        if (!locked && Math.abs(x) < 1.7 && ((h === 0 && t > 2.2) || (h === 6 && t < 2.6))) {
          ride = { l, t: 0, up: h === 0 };
          return 'depart';
        }
      }
    }
    if (!aboard) locked = false;
    for (const g of portals) {
      if (height !== g.d * 6) continue;
      const [r, x] = local(p, g.a);
      if (Math.abs(x) < 1.23 && Math.abs(r - g.r) < 0.32) return g.id;
    }
  }
  return {
    get curve() {
      return curve;
    },
    get turn() {
      return turn;
    },
    get height() {
      return height;
    },
    link,
    get riding() {
      return link.train.running || link.boat.sailing || !!ride || !!link.moving;
    },
    move,
    lifts,
  };
}
export function plan(canvas, nouns, p, yaw, range, mini, height = 0) {
  const c = canvas.getContext('2d'),
    w = canvas.width,
    h = canvas.height,
    s = h / (2 * (mini ? 14 : range));
  c.fillStyle = '#091622';
  c.fillRect(0, 0, w, h);
  c.save();
  c.translate(w / 2 - p.x * s, h / 2 + p.z * s);
  for (const [l, r] of decks) {
    c.beginPath();
    c.arc(0, 0, ((r + l) / 2) * s, 0, Math.PI * 2);
    c.strokeStyle = '#38576a';
    c.lineWidth = (r - l) * s;
    c.stroke();
  }
  for (const { a, r, lift } of spans) {
    c.save();
    c.rotate(a);
    c.fillStyle = lift ? '#72dada' : '#b99b63';
    c.fillRect(-1.6 * s, -(r + 10) * s, 3.2 * s, 10 * s);
    c.fillStyle = '#203041';
    for (let i = 0; i < 10; i += lift ? 5 : 1) c.fillRect(-1.6 * s, -(r + i) * s, 3.2 * s, 1);
    c.restore();
  }
  c.beginPath();
  c.arc(0, 0, 44.2 * s, 0, Math.PI * 2);
  c.strokeStyle = '#38576a';
  c.lineWidth = 4.4 * s;
  c.stroke();
  for (const { path, stage } of curves) {
    if (height < 12 || height < 12 + stage * 12 || height > 24 + stage * 12) continue;
    c.beginPath();
    for (const v of path) c.lineTo(v.x * s, -v.z * s);
    c.strokeStyle = stage ? '#b9a2ff' : '#8de7cd';
    c.lineWidth = 2 * s;
    c.stroke();
  }
  for (const g of height > 24 ? domains : gates) {
    const [x, z] = point(g.a, g.r);
    c.fillStyle = '#ffe2a6';
    c.beginPath();
    c.arc(x * s, -z * s, 6, 0, Math.PI * 2);
    c.fill();
    if (!mini) {
      c.textAlign = 'center';
      c.font = '19px Source';
      c.fillText(g.label ?? nouns.get(g.id).name, x * s, -z * s - 10);
    }
  }
  districtPlan(c, s, height, mini);
  c.restore();
  c.save();
  c.translate(w / 2, h / 2);
  c.rotate(yaw);
  c.fillStyle = '#f65345';
  c.beginPath();
  c.moveTo(0, -14);
  c.lineTo(9, 10);
  c.lineTo(-9, 10);
  c.fill();
  c.restore();
}
