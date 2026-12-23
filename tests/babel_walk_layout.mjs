import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { layout, puppy } from '../web/babel/walk/floor.js';
const data = JSON.parse(readFileSync(new URL('../web/babel/atlas/data/tower.json', import.meta.url)));
let checked = 0;
for (const [, , rows] of data) {
  const level = layout(data, rows[0][0]);
  for (const q of level.rooms) {
    assert.equal(level.inside(q.cx, q.cz), q);
    const p = { x: q.cx, z: q.cz - Math.min(2.42, q.h * 0.36) };
    assert(!level.blocked(p.x, p.z));
    for (let i = 0; i < 20; i++) {
      const z = q.n - 0.8 + i * 0.08;
      assert(!level.blocked(p.x, z), 'Door obstructed at ' + q.id);
    }
    assert(level.blocked(q.cx, q.s));
    checked++;
  }
}
assert.equal(checked, 82115);
const level = layout(data, puppy);
const p = { x: 0, z: 0 };
for (const [x, z] of level.route) {
  level.move(p, x - p.x, z - p.z);
  assert(Math.hypot(p.x - x, p.z - z) < 0.001);
}
assert.equal(level.inside(p.x, p.z).name, 'Pug');
console.log(checked, 'room centres, start positions and entrances checked. Puppy to Pug is clear.');

import { tower, dog, pug, rise } from '../web/babel/walk/stairs.js';
for (const id of [puppy, dog, pug]) {
  const world = tower(data, id);
  const [a, b] = world.flights;
  const mid = (a.top + b.top) / 2;
  const point = { x: a.x, z: id === dog ? mid : id === puppy ? a.foot - 0.5 : b.foot + 0.5 };
  function visit(z, target, height) {
    world.move(point, 0, z - point.z);
    assert(Math.abs(point.z - z) < 1e-6);
    assert.equal(world.floor.inside(point.x, point.z)?.id, target);
    assert.equal(world.height, height);
  }
  visit(mid, dog, rise);
  for (const f of [a, b]) {
    world.move(point, 0, (f.foot + f.top) / 2 - point.z);
    assert(Math.abs(world.height - rise / 2) < 1e-6);
    world.move(point, -2, 0);
    assert(Math.abs(point.x - f.x) <= 0.7);
    world.move(point, f.x - point.x, 0);
    visit(f.foot - 0.5 * f.dir, f.child.id, 0);
    visit(mid, dog, rise);
  }
  world.reset();
  assert.equal(world.floor.origin.id, id);
  assert.equal(world.height, id === dog ? rise : 0);
}
