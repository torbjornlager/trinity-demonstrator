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
export function atriumMotion() {
  let height = 0,
    ride = null,
    locked = false;
  const lifts = spans.filter((s) => s.lift).map((s) => ({ ...s, y: 0 }));
  function surface(x, z) {
    const r = Math.hypot(x, z);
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
    for (const g of gates) {
      if (g.d * 6 !== y) continue;
      const [r, u] = local({ x, z }, g.a);
      if (Math.abs(r - g.r) < 0.58 && Math.abs(Math.abs(u) - 1.83) < 0.61) return;
    }
    p.x = x;
    p.z = z;
    height = y;
  }
  function move(p, dx, dz, dt) {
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
    for (const g of gates) {
      if (height !== g.d * 6) continue;
      const [r, x] = local(p, g.a);
      if (Math.abs(x) < 1.23 && Math.abs(r - g.r) < 0.32) return g.id;
    }
  }
  return {
    get height() {
      return height;
    },
    get riding() {
      return !!ride;
    },
    move,
    lifts,
  };
}
export function plan(canvas, nouns, p, yaw, range, mini) {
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
  for (const g of gates) {
    const [x, z] = point(g.a, g.r);
    c.fillStyle = '#ffe2a6';
    c.beginPath();
    c.arc(x * s, -z * s, 6, 0, Math.PI * 2);
    c.fill();
    if (!mini) {
      c.textAlign = 'center';
      c.font = '19px Source';
      c.fillText(nouns.get(g.id).name, x * s, -z * s - 10);
    }
  }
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
