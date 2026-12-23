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
import { lands, channel } from '../web/babel/walk/district.js';
go(0, 92);
go(canopy.x, 92);
go(canopy.x, 151);
for (let i = 0; i <= 30; i++) go(...circle(Math.PI - (i * Math.PI) / 60));
function sail(start, end) {
  assert.equal(go(start, 161), 'sail');
  for (let i = 0; i < 320; i++) {
    const event = m.move(p, 0, 1, 0.05, true);
    if (i === 159) {
      assert(Math.abs(p.x - 64) < 0.001);
      assert.equal(p.z, channel(64));
    }
    if (i === 319) assert.equal(event, 'moored');
  }
  assert(!m.riding);
  assert.equal(p.x, end);
  assert.equal(m.move(p, 0, 0, 0.03, true), undefined);
}
go(30, 161);
assert.equal(m.link.surface(50, 161, 32), undefined);
sail(34, 94);
go(104, 161);
for (let i = 0; i <= 120; i++) {
  const a = -Math.PI / 2 + (i * Math.PI) / 60;
  go(113 + 9 * Math.sin(a), 161 + 9 * Math.cos(a));
  const g = lands.find((g) => Math.abs(g.a - a) < 0.001);
  if (g) {
    const before = { ...p };
    assert.equal(go(g.x, g.z), g.id);
    Object.assign(p, before);
  }
}
sail(94, 34);
go(21, 161);
console.log('Ferry round trip and five Geography gates passed.');
import { machines } from '../web/babel/walk/district.js';
function express(start, end) {
  assert.equal(go(113, start), 'rail');
  for (let j = 1; j <= 280; j++) {
    const event = m.move(p, 1, 1, 0.05, true);
    if (j === 140) {
      assert.equal(m.link.train.closed, 1);
      assert(Math.abs(p.z - 225) < 0.001);
      assert.equal(p.x, 113);
    }
    if (j === 280) assert.equal(event, 'station');
  }
  assert.equal(m.link.train.closed, 0);
  assert.equal(p.z, end);
  assert(!m.riding);
  assert.equal(m.move(p, 0, 0, 0.03, true), undefined);
}
sail(34, 94);
go(104, 161);
go(104, 169);
go(113, 169);
assert.equal(m.link.surface(113, 221, 32), undefined);
express(181, 269);
go(113, 280);
for (let i = 0; i <= 120; i++) {
  const a = -Math.PI + (i * Math.PI) / 60;
  go(113 + 9 * Math.sin(a), 289 + 9 * Math.cos(a));
  const g = machines.find((g) => Math.abs(g.a - a) < 0.001);
  if (g) {
    const before = { ...p };
    assert.equal(go(g.x, g.z), g.id);
    Object.assign(p, before);
  }
}
express(269, 181);
go(113, 169);
go(104, 169);
go(104, 161);
sail(94, 34);
assert.equal(atriumMotion('train').link.boat.x, 94);
console.log('Ferry transfer, express round trip and five Technology gates passed.');
