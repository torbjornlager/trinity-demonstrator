import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { directory, planFlight, generate } from '../web/babel/walk/stairs.js';
import { layout, puppy } from '../web/babel/walk/floor.js';
import { choices } from '../web/babel/walk/choices.js';
const data = JSON.parse(readFileSync(new URL('../web/babel/atlas/data/tower.json', import.meta.url)));
const nouns = directory(data);
let links = 0;
for (const child of nouns.values()) {
  for (const id of child.up) {
    const parent = nouns.get(id);
    assert(parent.down.includes(child.id));
    for (const up of [true, false]) {
      const here = { ...(up ? child : parent), cx: 0, cz: 0 };
      const { x, cx, cz, foot, top, dir } = planFlight(up ? here : child, up ? parent : here, up, {
        x: 0,
        z: -1,
      });
      const low = up ? here : { ...child, cx, cz },
        high = up ? { ...parent, cx, cz } : here;
      for (const room of [low, high]) assert(Math.abs(x - room.cx) + 0.94 < room.w / 2);
      for (const z of [foot - dir * 0.8, top]) assert(Math.abs(z - low.cz) < low.h / 2 - 0.27);
      for (const z of [foot + (top - foot) * 0.315, top + dir * 0.8])
        assert(Math.abs(z - high.cz) < high.h / 2 - 0.27);
    }
    links++;
  }
}
assert.equal(links, 84427);
const hub = [...nouns.values()].reduce((a, b) => (a.down.length > b.down.length ? a : b));
assert.equal(choices(nouns, hub.id).filter((r) => r.arrow === '↓').length, 664);
for (const [id, target] of [
  [puppy, 101322343],
  [100001740, 100002137],
  [hub.id, hub.down.at(-1)],
  ...data.slice(10).map(([, , rows]) => [rows[0][0], rows[0][2][0]]),
]) {
  const room = layout(data, id).origin;
  const b = generate(data, nouns, room, target, { x: 0, z: -1 }),
    f = b.flights[0];
  const up = f.low === b.floor;
  const a = f.foot - f.dir * 0.8,
    z = f.top + f.dir * 0.8,
    p = { x: f.x, z: up ? a : z };
  for (const [end, expected] of [
    [up ? z : a, target],
    [up ? a : z, id],
  ]) {
    b.move(p, 0, end - p.z);
    assert.equal(b.floor.inside(p.x, p.z)?.id, expected);
    assert(!b.flight);
    assert(Math.abs(p.z - end) < 0.001);
  }
}
console.log(links, 'links checked in both directions. Deep floors and return trips passed.');
