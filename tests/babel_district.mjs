import { strict as assert } from 'node:assert';
import { atriumMotion } from '../web/babel/walk/atrium.js';
import { books } from '../web/babel/walk/district.js';
const m = atriumMotion('bridge'),
  p = { x: 0, z: 43 };
function go(x, z) {
  const n = Math.ceil(Math.hypot(x - p.x, z - p.z) / 0.06);
  const dx = (x - p.x) / n,
    dz = (z - p.z) / n;
  for (let i = 0; i < n; i++) {
    const event = m.move(p, dx, dz, 0.018, true);
    if (event) return event;
  }
  assert(Math.hypot(p.x - x, p.z - z) < 0.001, 'blocked at ' + JSON.stringify(p));
}
function ride(z, to) {
  go(0, z);
  assert.equal(go(5.5, z), 'depart');
  for (let j = 0; j < 500 && m.riding; j++) m.move(p, 0.03, 0, 0.02, true);
  assert.equal(m.height, to);
  assert(!m.riding);
  go(0, z);
}
for (const [a, b] of [
  [84, 54],
  [54, 84],
]) {
  ride(a, -6);
  ride(b, 24);
  go(0, 43);
}
go(0, 69);
m.move(p, 5, 0, 0.02, true);
assert(p.x < 2.5);
go(0, 99);
for (const book of books) {
  go(0, 106);
  go(book.x, 106);
  assert.equal(go(book.x, 109.5), book.id);
  p.z = 106;
}
console.log('Both circuits, bridge railing and all library gates passed.');
import { canopy, specimens } from '../web/babel/walk/district.js';
go(0, 106);
go(0, 92);
go(canopy.x, 92);
go(canopy.x, 114);
assert.equal(m.height, 32);
m.move(p, 5, 0, 0.03, true);
assert(p.x < canopy.x + 2);
go(canopy.x, 114);
go(canopy.x, 151);
function circle(a, r = 10) {
  return [canopy.x + r * Math.sin(a), canopy.z + r * Math.cos(a)];
}
for (let i = 0; i <= 120; i++) {
  const a = -Math.PI + (2 * Math.PI * i) / 120;
  go(...circle(a));
  const g = specimens.find((g) => Math.abs(g.a - a) < 0.001);
  if (g) {
    assert.equal(go(g.x, g.z), g.id);
    [p.x, p.z] = circle(a, 11.9);
    go(...circle(a));
  }
}
go(canopy.x, 92);
assert.equal(m.height, 24);
go(0, 92);
go(0, 43);
console.log('Canopy bridge, five garden portals and return to Abstraction passed.');
