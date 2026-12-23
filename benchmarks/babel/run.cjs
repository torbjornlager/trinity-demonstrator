// Node 22+, Docker with cgroup v2. Only connects to a disposable local container.
const { execFileSync, spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { createInterface } = require('node:readline');
const { setTimeout: wait } = require('node:timers/promises');
const assert = require('node:assert/strict');
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8' }).trim();
const image = docker(
  'image',
  'inspect',
  process.argv[2] || 'trinity-babel-together:6',
  '--format',
  '{{.Id}}',
);
const now = () => performance.now();
const round = (x) => +x.toFixed(3);
const endurance = process.argv[3] === 'endurance';
let bins, started;
const levels =
  process.argv[3] === 'soak'
    ? Array(12).fill(64)
    : process.argv[3] === 'hold'
      ? Array(6).fill(64)
      : [1, 4, 16, 32, 48, 64, 80, 96];
const keys = Array.from({ length: 24 }, () => randomUUID().replaceAll('-', ''));
const clients = [];
let done = false,
  sample = null,
  failure;
const fail = (e) => {
  if (!done) failure ??= e;
};
async function join(url, i) {
  const s = new WebSocket(url, { headers: { origin: 'https://n4.elfenbenstornet.se' } });
  const c = { s, pending: [], i, seq: 0 };
  clients.push(c);
  s.onerror = () => fail(Error('WebSocket error ' + i));
  s.onclose = (e) => fail(Error('Disconnected ' + i + ' ' + e.code));
  s.onopen = () => s.send(keys[Math.floor(i / 4)]);
  const [event] = await once(s, 'message', { signal: AbortSignal.timeout(6000) });
  const { seat, pc } = JSON.parse(event.data);
  assert.ok(pc && Number.isInteger(seat));
  c.seat = seat;
  s.onmessage = (e) => {
    try {
      const end = now(),
        { sent, stats } = c.pending.shift();
      const { peers, trip } = JSON.parse(e.data);
      assert.ok(Array.isArray(peers) && trip.length === 0);
      if (stats) {
        assert.equal(peers.length, stats.expected);
        assert.ok(peers.every((p) => p[0] !== seat && p[1] === 101322604));
        stats.rtt.push(end - sent);
        if (end <= stats.until) stats.inWindow++;
      }
    } catch (err) {
      fail(err);
    }
  };
  c.next = now() + ((i * 37) % 100);
}
function tick() {
  const t = now();
  for (const c of clients) {
    if (!(t >= c.next)) continue;
    const stats = bins ? bins[Math.floor((t - started) / 10000)] : sample && t < sample.until ? sample : null;
    if (bins && !stats) continue;
    const a = c.seq++ / 10 + c.i;
    const pose = [round(2 * Math.cos(a)), 0, round(2 * Math.sin(a)), round(Math.sin(a)), 0];
    const update = c.seq === 1 ? { pose, room: 101322604, wave: 0, car: 0, door: 0, voice: 0 } : { pose };
    const data = JSON.stringify({ update, command: [] });
    const sent = now();
    c.pending.push({ sent, stats });
    if (stats) {
      stats.sent++;
      stats.lag.push(sent - c.next);
    }
    c.s.send(data);
    c.next += 100;
  }
}
async function run() {
  const id = docker(
    'run',
    '-d',
    '--rm',
    '--memory',
    '256m',
    '--cpus',
    '1',
    '--pids-limit',
    '320',
    '--read-only',
    '--tmpfs',
    '/tmp:size=8m',
    '-p',
    '127.0.0.1::8080',
    ...(endurance
      ? [
          '--entrypoint',
          'swipl',
          image,
          '-q',
          '-f',
          'none',
          '-s',
          'together.pl',
          '-g',
          "use_module('stack_sampler.pl',[]),stack_sampler:start,babel_together:serve",
          '-t',
          'halt',
        ]
      : [image]),
  );
  let probe, timer;
  try {
    const url = 'ws://' + docker('port', id, '8080/tcp') + '/babel/api/together';
    probe = spawn('docker', [
      'exec',
      '-i',
      id,
      'sh',
      '-c',
      `
 cd /sys/fs/cgroup
 while read marker; do
 read label cpu < cpu.stat
 read mem < memory.current
 read pids < pids.current
 read name anon < memory.stat
 read swap < memory.swap.current
 echo "$cpu $mem $pids $anon $swap"
 done`,
    ]);
    const lines = createInterface({ input: probe.stdout });
    async function read() {
      const result = once(lines, 'line', { signal: AbortSignal.timeout(3000) });
      probe.stdin.write('sample\n');
      const [line] = await result;
      const [cpu, mem, pids, anon, swap] = line.split(' ').map(Number);
      return { cpu, mem, pids, anon, swap, time: now() };
    }
    await wait(500);
    const idle = await read();
    console.log(
      JSON.stringify({
        image,
        node: process.version,
        date: new Date(),
        idleMiB: round(idle.mem / 2 ** 20),
        idleTasks: idle.pids,
      }),
    );
    timer = setInterval(() => {
      try {
        if (!failure) tick();
      } catch (e) {
        fail(e);
      }
    }, 1);
    let prev;
    for (const n of endurance ? Array(90).fill(64) : levels) {
      while (clients.length < n) {
        const first = clients.length;
        await Promise.all(Array.from({ length: Math.min(4, n - first) }, (_, k) => join(url, first + k)));
      }
      if (!bins) await wait(2200);
      if (failure) throw failure;
      const before = prev || (await read());
      if (endurance && !bins) {
        started = before.time;
        bins = Array.from({ length: 90 }, (_, i) => ({
          expected: 3,
          sent: 0,
          inWindow: 0,
          rtt: [],
          lag: [],
          until: started + 10000 * (i + 1),
        }));
      }
      const stats = bins
        ? bins[prev?.index || 0]
        : (sample = {
            expected: Math.min(n - 1, 3),
            sent: 0,
            inWindow: 0,
            rtt: [],
            lag: [],
            until: before.time + 10000,
          });
      do {
        await wait(Math.max(1, stats.until - now()));
      } while (now() < stats.until);
      sample = null;
      const after = await read();
      if (bins) prev = { ...after, index: (before.index || 0) + 1 };
      const deadline = now() + 2500;
      while (stats.rtt.length < stats.sent && now() < deadline) await wait(5);
      if (failure) throw failure;
      const quant = (a, p) => round(a[Math.ceil(p * a.length) - 1]);
      stats.rtt.sort((a, b) => a - b);
      stats.lag.sort((a, b) => a - b);
      console.log(
        JSON.stringify({
          players: n,
          ...(bins ? { elapsed: round((after.time - started) / 1000), timestamp: Date.now() } : {}),
          sent: stats.sent,
          received: stats.rtt.length,
          repliesPerSec: stats.inWindow / 10,
          p50: quant(stats.rtt, 0.5),
          p95: quant(stats.rtt, 0.95),
          p99: quant(stats.rtt, 0.99),
          max: quant(stats.rtt, 1),
          over100: stats.rtt.filter((x) => x > 100).length,
          sendLag99: quant(stats.lag, 0.99),
          cpuPct: round((after.cpu - before.cpu) / (after.time - before.time) / 10),
          MiB: round(after.mem / 2 ** 20),
          swapMiB: round(after.swap / 2 ** 20),
          anonMiB: round(after.anon / 2 ** 20),
          tasks: after.pids,
        }),
      );
      assert.equal(stats.rtt.length, stats.sent);
    }
  } finally {
    done = true;
    clearInterval(timer);
    clients.forEach((c) => c.s.close());
    probe?.stdin.end();
    if (endurance) {
      try {
        console.error(docker('logs', id));
      } catch {}
    }
    try {
      docker('rm', '-f', id);
    } catch {}
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
