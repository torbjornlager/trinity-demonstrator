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

import { curves, domains } from '../web/babel/walk/atrium.js';
for (const [i, domain] of domains.entries()) {
  assert(ids.has(domain.id));
  const m = atriumMotion(true),
    p = { x: 0, z: 0 };
  function place(a, r) {
    [p.x, p.z] = point(a, r);
  }
  function traverse(a, expected, headset) {
    let heading = a + Math.PI;
    for (let j = 0; j < 600; j++) {
      const x = p.x,
        z = p.z,
        y = m.height;
      const e = m.move(p, ...point(heading, 0.13), 0.04, true);
      if (!headset) heading += m.turn;
      assert(Math.hypot(p.x - x, p.z - z) < 0.28 && Math.abs(y - m.height) < 0.13);
      if (j === 70) m.move(p, 0, 0, 0.03, true);
      if (e === 'landing') {
        assert.equal(m.height, expected);
        return;
      }
    }
    assert.fail('Failed to reach ' + expected);
  }
  const a = ((i + 0.5) * Math.PI) / 4,
    b = a + (33 * Math.PI) / 180;
  place(a, 38);
  traverse(a, 24, false);
  place(a, 43);
  traverse(a, 36, true);
  place(domain.a, 44);
  assert.equal(m.move(p, ...point(domain.a, 1.3), 0.03, true), domain.id);
  place(b, 43);
  traverse(b, 24, true);
  place(b, 43);
  traverse(b, 12, false);
}
assert.equal(curves.length, 16);
console.log('All 16 curved flights and eight domain gates passed.');
