import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { point, atriumMotion, gates, spans } from '../web/babel/walk/atrium.js';
const ids = new Set(
  JSON.parse(readFileSync(new URL('../web/babel/atlas/data/tower.json', import.meta.url))).flatMap(
    ([, , rows]) => rows.map((r) => r[0]),
  ),
);
// Begin each trial in the plaza and walk in small straight segments.
function visit(deck, a, r) {
  const m = atriumMotion(),
    p = { x: 0, z: 0 };
  function walk(angle, radius) {
    const [x, z] = point(angle, radius),
      n = Math.ceil(Math.hypot(x - p.x, z - p.z) / 0.06);
    const dx = (x - p.x) / n,
      dz = (z - p.z) / n;
    for (let i = 0; i < n; i++) {
      const event = m.move(p, dx, dz, 0.02);
      if (event === 'depart') {
        const y = m.height;
        for (let j = 0; j < 200 && m.riding; j++) m.move(p, dx, dz, 0.02);
        assert.equal(Math.abs(m.height - y), 6);
      }
      if (typeof event === 'number') return event;
    }
    assert(Math.hypot(x - p.x, z - p.z) < 0.001, 'blocked at ' + JSON.stringify(p));
  }
  if (deck) {
    const start = deck === 1 ? a : Math.PI / 12;
    walk(Math.PI / 6, 21);
    for (let i = 1; i <= 80; i++) walk(Math.PI / 6 + ((start - Math.PI / 6) * i) / 80, 21);
    if (deck === 2) {
      walk(start, 36);
      for (let i = 1; i <= 96; i++) walk(start + ((a - start) * i) / 96, 36);
    }
  }
  walk(a, r);
  return { m, p, walk };
}
for (const s of spans) {
  const { m, walk } = visit(s.d, s.a, s.r - 1);
  walk(s.a, s.r + 11);
  assert.equal(m.height, (s.d + 1) * 6);
  walk(s.a, s.r - 1);
  assert.equal(m.height, s.d * 6);
}
for (const g of gates) {
  assert(ids.has(g.id));
  const { walk } = visit(g.d, g.a, g.r - 1);
  assert.equal(walk(g.a, g.r), g.id);
}
console.log('All 18 portals, 12 stairs and 4 lifts passed.');
