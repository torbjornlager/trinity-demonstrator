// Exercise the multiplayer WebSocket protocol without animation or room loads.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { setTimeout: wait } = require('node:timers/promises');
const url = (process.argv[2] || 'ws://127.0.0.1:18879') + '/babel/api/together';
const sockets = [];
const invite = () => randomUUID().replaceAll('-', '');
const group = invite();
const room = 101322604;
async function join(key = group) {
  const s = new WebSocket(url, { headers: { origin: 'https://n4.elfenbenstornet.se' } });
  sockets.push(s);
  function read() {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Missing response')), 4000);
      s.addEventListener(
        'message',
        (e) => {
          clearTimeout(timer);
          resolve(JSON.parse(e.data));
        },
        { once: true },
      );
    });
  }
  s.onopen = () => s.send(key);
  const { seat, pc } = await read();
  assert.ok(pc);
  return {
    seat,
    s,
    async send(command = [], update = {}) {
      const reply = read();
      s.send(JSON.stringify({ update, command }));
      return (await reply).trip;
    },
  };
}
(async () => {
  try {
    const a = await join(),
      b = await join(),
      c = await join(),
      d = await join(invite());
    const board = { room, car: 2 };
    const x = [8, 102084071],
      y = [0, 100001740];
    assert.deepEqual(await a.send(x, { room, car: 1 }), []);
    for (const rider of [a, b, d]) await rider.send([], board);
    await c.send([], { room: 102084071, car: 2 });
    const [first, second, other] = await Promise.all([a.send(x), b.send(y), d.send(y)]);
    assert.deepEqual(first, second);
    assert.deepEqual(other.slice(2, 4), y);
    assert.deepEqual(other[4], [d.seat]);
    const [id, source, floor, target, seats, phase] = first;
    assert.equal(source, room);
    assert.ok([x, y].some(([f, t]) => f === floor && t === target));
    assert.deepEqual(seats.slice().sort(), [a.seat, b.seat]);
    assert.equal(phase, 'prepare');
    assert.deepEqual(await c.send([], board), first);
    assert.deepEqual(await c.send([id]), first);
    assert.deepEqual(await a.send([id]), first);
    assert.deepEqual(await b.send([id + 1]), first);
    assert.equal((await b.send([id]))[5], 'go');
    assert.equal((await a.send())[5], 'go');
    await a.send([], { car: 3 });
    assert.deepEqual((await b.send())[4], [b.seat]);
    await b.send([], { car: 3 });
    assert.deepEqual(await c.send(), []);
    console.log(
      'Concurrent buttons, separate groups, late boarding, stale and valid acknowledgements passed',
    );
    await a.send([], board);
    const next = await a.send(x);
    assert.notEqual(next[0], id);
    await a.send([next[0]]);
    c.s.close();
    for (let i = 0; i < 30 && (await a.send())[5] !== 'go'; i++) await wait(60);
    assert.equal((await a.send())[5], 'go');
    const replacement = await join();
    assert.equal(replacement.seat, c.seat);
    assert.deepEqual((await replacement.send([], board))[4], [a.seat]);
    await a.send([], { car: 1 });
    assert.deepEqual(await replacement.send(), []);
    const last = await replacement.send(y);
    assert.equal(last[5], 'prepare');
    console.log('Disconnect releases remaining rider and reused seats do not inherit trips');
    // Keep the connection alive during the 14-second preparation deadline.
    for (let i = 0; i < 15; i++) {
      await wait(1000);
      const trip = await replacement.send();
      if (i < 11) assert.deepEqual(trip, last);
    }
    assert.deepEqual(await replacement.send(), []);
    const retry = await replacement.send(x);
    assert.ok(retry[0] > last[0]);
    assert.equal((await replacement.send([retry[0]]))[5], 'go');
    console.log('Preparation expires under polling and a new ride succeeds');
  } finally {
    sockets.forEach((s) => s.close());
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
