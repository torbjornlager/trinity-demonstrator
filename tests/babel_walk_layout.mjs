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
