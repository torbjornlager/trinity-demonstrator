// Run against an isolated instance. This test fills the entire registry.
const assert = require('node:assert/strict');
const key = () => crypto.randomUUID().replaceAll('-', '');
const clients = [];
function join(invite) {
  return new Promise((resolve, reject) => {
    const s = new WebSocket('ws://127.0.0.1:18879/babel/api/together', {
      headers: { origin: 'https://n4.elfenbenstornet.se' },
    });
    clients.push(s);
    const timer = setTimeout(() => reject(Error('Join timed out')), 5000);
    s.onopen = () => s.send(invite);
    s.onerror = reject;
    s.onmessage = ({ data }) => {
      clearTimeout(timer);
      resolve({ s, ...JSON.parse(data) });
    };
  });
}
(async () => {
  try {
    const invite = key();
    const arrivals = await Promise.all(Array.from({ length: 8 }, () => join(invite)));
    const seated = arrivals.filter((p) => p.pc);
    assert.deepEqual(seated.map((p) => p.seat).sort(), [0, 1, 2, 3]);
    assert.equal(arrivals.filter((p) => p.full).length, 4);
    const others = await Promise.all(Array.from({ length: 23 }, () => join(key())));
    assert(others.every((p) => p.seat === 0));
    assert.equal((await join(key())).full, true);
    const victim = others[0];
    victim.s.close();
    const replacement = key();
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 60));
      const next = await join(replacement);
      if (next.full) continue;
      assert.equal(next.seat, 0);
      assert.notEqual(next.pc, victim.pc);
      assert.equal((await join(key())).full, true);
      console.log('Concurrent seats, group limit and last-PC cleanup passed');
      return;
    }
    assert.fail('Registry never released the empty group');
  } finally {
    clients.forEach((s) => s.close());
  }
})();
