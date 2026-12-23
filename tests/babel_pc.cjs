const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const url = (process.argv[2] || 'wss://n4.elfenbenstornet.se') + '/babel/api/together';
const key = randomUUID().replaceAll('-', '');
const clients = [];
async function join(invite = key) {
  const s = new WebSocket(url, { headers: { origin: 'https://n4.elfenbenstornet.se' } });
  clients.push(s);
  const read = () =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('No PC reply')), 4000);
      s.addEventListener(
        'message',
        (e) => {
          clearTimeout(timer);
          resolve(JSON.parse(e.data));
        },
        { once: true },
      );
    });
  s.addEventListener('open', () => s.send(invite));
  const welcome = await read();
  return {
    ...welcome,
    s,
    async update(update = {}, command = []) {
      s.send(JSON.stringify({ update, command }));
      return read();
    },
  };
}
(async () => {
  try {
    const a = await join(),
      b = await join();
    assert.ok(a.pc && b.pc && a.pc !== b.pc);
    console.log('PCs', a.pc, b.pc);
    const room = 101322604;
    await a.update({ room, pose: [1, 0, 2, 0.5, 0.1], wave: 1, door: 110493835 });
    await b.update({ room, pose: [-1, 0, 2, 0, 0] });
    await a.update({ wave: 0 });
    assert.deepEqual((await b.update()).peers, [[a.seat, room, 1, 0, 2, 0.5, 0.1, 0, 0, 110493835]]);
    assert.deepEqual((await a.update()).peers, [[b.seat, room, -1, 0, 2, 0, 0, 0, 0, 0]]);
    a.s.close();
    for (let i = 0; i < 30 && (await b.update()).peers.length; i++)
      await new Promise((r) => setTimeout(r, 60));
    assert.deepEqual((await b.update()).peers, []);
    const c = await join();
    assert.equal(c.seat, a.seat);
    assert.notEqual(c.pc, a.pc);
    await c.update({ room });
    assert.deepEqual((await b.update()).peers, [[c.seat, room, 0, 0, 0, 0, 0, 0, 0, 0]]);
    console.log('Independent updates, disconnect, fresh actor and seat reuse passed');
    if (process.env.BDI_TEST) {
      // Only the observer polls. Without receive/2 deadlines the dog would
      // never change intention while his leader is silent.
      const dog = { radius: 4.7, room: 102084071, pose: [-1.95, 0, 1.08, 0, 0] };
      const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      await c.update(dog);
      await b.update(dog, ['pet', 1]);
      await pause(4500);
      const first = (await c.update()).companion;
      assert.equal(first[8], 'sniff');
      await pause(2700);
      const spot = (await c.update()).companion;
      assert(Math.hypot(first[2] - spot[2], first[4] - spot[4]) > 0.75);
      const checkWall = (stop) => {
        assert(Math.max(Math.abs(stop[2]), Math.abs(stop[4])) > 3.65);
        assert(Math.abs(Math.hypot(stop[9], stop[10]) - 1) < 0.001);
      };
      checkWall(spot);
      assert.deepEqual((await b.update()).companion, spot);
      await pause(4000);
      const next = (await c.update()).companion;
      assert.equal(next[8], 'sniff');
      checkWall(next);
      assert(Math.hypot(next[2] - spot[2], next[4] - spot[4]) > 0.8);
      await pause(6500);
      const mark = (await c.update()).companion;
      assert.equal(mark[8], 'mark');
      assert(Math.abs(mark[2]) > 3.65 && Math.abs(mark[4]) > 3.65);
      assert.deepEqual((await b.update()).companion.slice(0, 11), mark.slice(0, 11));
      await pause(3200);
      const wet = await b.update();
      assert.equal(wet.companion[8], 'sniff');
      assert.equal(wet.puddle[0], dog.room);
      assert(Math.abs(wet.puddle[1]) > Math.abs(mark[2]));
      assert(Math.abs(wet.puddle[2]) > Math.abs(mark[4]));
      assert.deepEqual((await c.update()).puddle.slice(0, 3), wet.puddle.slice(0, 3));
      await pause(3600);
      const rest = (await c.update()).companion;
      assert.equal(rest[8], 'rest');
      assert.equal(rest[0], b.seat);
      await b.update({ pose: [-1.95, 0, 1.1, 1, 0] });
      await pause(150);
      assert.equal((await c.update()).companion[8], 'rest');
      await b.update({ pose: [-1.95, 0, 0.7, 1, 0] });
      await pause(150);
      assert.equal((await c.update()).companion[8], undefined);
      await pause(4200);
      assert.equal((await c.update()).companion[8], 'sniff');
      await b.update({ pose: [-1.95, 0, 1.08, 1, 0] });
      await pause(180);
      assert.equal((await c.update()).companion[8], undefined);
      await b.update({}, ['pet', 1]);
      await pause(220);
      await b.update({ room });
      await pause(200);
      assert.equal((await c.update()).companion[0], -1);
      assert((await c.update()).puddle[3] < wet.puddle[3]);
      await pause(3200);
      assert.equal((await c.update()).puddle, undefined);
      console.log('Shared puddle, expiry, autonomous sniff, rest, wake and stay passed');
      return;
    }
    if (process.env.DOG_TEST) {
      const guest = await join(),
        away = await join(),
        separate = await join(randomUUID().replaceAll('-', ''));
      const dog = { room: 102084071, pose: [-1.95, 0, 1.08, 0, 0] };
      const pet = ['pet', 1];
      await guest.update(dog);
      await separate.update(dog);
      await away.update({ ...dog, car: 3 });
      await b.update({ room: 102084071, pose: [2, 0, -1, 0, 0] }, pet);
      await new Promise((r) => setTimeout(r, 80));
      assert.equal((await guest.update()).dog, undefined);
      const initial = await b.update(dog, pet);
      await new Promise((r) => setTimeout(r, 80));
      const event = [1, -1.95, 1.08, 1];
      assert.deepEqual(initial.dog ?? (await b.update()).dog, event);
      assert.deepEqual((await guest.update()).dog, event);
      for (const player of [guest, c, separate, away]) assert.equal((await player.update()).dog, undefined);
      await new Promise((r) => setTimeout(r, 200));
      await guest.update({}, ['pet', -1]);
      await new Promise((r) => setTimeout(r, 80));
      assert.deepEqual((await b.update()).dog, [-1, -1.95, 1.08, 0]);
      assert.equal((await b.update()).companion[0], guest.seat);
      assert.deepEqual((await separate.update()).companion, []);
      await new Promise((r) => setTimeout(r, 2100));
      await b.update({}, pet);
      await new Promise((r) => setTimeout(r, 80));
      assert.deepEqual((await guest.update()).dog, [1, -1.95, 1.08, 2]);
      await new Promise((r) => setTimeout(r, 800));
      assert.equal((await b.update()).dog, undefined);
      await b.update({ room, pose: [0, 0, 0, 0, 0] });
      await b.update({ room, pose: [0, 0, 3, 0, 0] });
      await new Promise((r) => setTimeout(r, 100));
      const follow = (await guest.update()).companion;
      assert.deepEqual(follow.slice(0, 2), [b.seat, room]);
      assert(Math.abs(follow[4] - 1.2) < 0.001);
      assert.deepEqual((await c.update()).companion, follow);
      const wait = () => new Promise((resolve) => setTimeout(resolve, 240));
      await b.update({}, pet);
      await wait();
      const sitting = (await guest.update()).companion;
      assert.equal(sitting[0], -1);
      assert.deepEqual(sitting.slice(1, 5), follow.slice(1, 5));
      await b.update(dog);
      await wait();
      assert.deepEqual((await guest.update()).companion, sitting);
      await b.update({ room, pose: [0, 0, 3, 0, 0] }, pet);
      await wait();
      assert.equal((await guest.update()).companion[0], b.seat);
      const move = (z) => b.update({ room, pose: [0, 0, z, 0, 0] });
      for (let i = 1; i <= 30; i++) await move(3 - i * 0.25);
      await move(-4);
      await move(-3.5);
      await move(-3.25);
      await move(-3);
      await wait();
      const ahead = (await guest.update()).companion;
      assert.equal(ahead[8], 1);
      assert(Math.abs(ahead[2] - 1.25) < 0.01 && Math.abs(ahead[4]) < 0.01);
      await move(-1);
      await wait();
      const watching = (await c.update()).companion;
      assert.deepEqual(watching.slice(0, 6), ahead.slice(0, 6));
      await move(0.8);
      await move(3);
      await wait();
      const resumed = (await guest.update()).companion;
      assert.equal(resumed[8], undefined);
      assert(Math.abs(resumed[4] - 1.2) < 0.01);
      console.log('Shared run ahead, wait and resume passed');
      console.log('Stay across rooms and resume passed');
      console.log('Dog proximity, group/room/cabin isolation, one-shot gestures and sound cooldown passed');
    }
  } finally {
    clients.forEach((s) => s.close());
  }
})();
