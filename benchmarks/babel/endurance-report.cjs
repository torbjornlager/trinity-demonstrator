const fs = require('node:fs');
const assert = require('node:assert/strict');
const [meta, ...rows] = fs
  .readFileSync('fifo-15m.jsonl', 'utf8')
  .trim()
  .split('\n')
  .map((s) => JSON.parse(s));
const stacks = fs
  .readFileSync('fifo-15m-stacks.log', 'utf8')
  .trim()
  .split('\n')
  .filter((l) => l.startsWith('STACK '))
  .map((l) => {
    const [, time, count, clauses, m] = l.split(' ');
    const [la, ga, ta, lu, gu, tu, gc] = JSON.parse(m);
    return {
      time: Number(time),
      count: Number(count),
      clauses: Number(clauses),
      allocated: (la + ga + ta) / 2 ** 20,
      used: (lu + gu + tu) / 2 ** 20,
      gc,
    };
  });
assert.equal(rows.length, 90);
assert(
  rows.every((r, i) => r.players === 64 && r.sent === r.received && Math.abs(r.elapsed - 10 * (i + 1)) < 1),
);
for (const r of rows) {
  const s = stacks.reduce((a, b) =>
    Math.abs(a.time * 1000 - r.timestamp) < Math.abs(b.time * 1000 - r.timestamp) ? a : b,
  );
  assert(Math.abs(s.time * 1000 - r.timestamp) < 5500);
  Object.assign(r, s);
}
const sum = (a, k) => a.reduce((n, r) => n + r[k], 0);
const avg = (a, k) => sum(a, k) / a.length;
const max = (a, k) => Math.max(...a.map((r) => r[k]));
const fmt = (x) => x.toFixed(1);
const intervals = Array.from({ length: 15 }, (_, i) => rows.slice(6 * i, 6 * i + 6));
const series = [
  ['MiB', 'Container memory', '#007065'],
  ['allocated', 'Allocated stacks', '#9b4a1f'],
  ['used', 'Used stacks', '#5354ad'],
  ['swapMiB', 'Swap', '#b12f5f'],
];
const ceiling = Math.ceil(max(rows, 'MiB') / 40) * 40;
const x = (t) => 58 + (t / 900) * 850,
  y = (m) => 300 - (m * 270) / ceiling;
const grid = Array.from({ length: 5 }, (_, i) => (i * ceiling) / 4);
const table = (fields, values) =>
  '<table><thead><tr>' +
  fields.map((t) => '<th>' + t + '</th>').join('') +
  '</tr></thead><tbody>' +
  values.map((row) => '<tr>' + row.map((v) => '<td>' + v + '</td>').join('') + '</tr>').join('') +
  '</tbody></table>';
const summary = intervals.map((a, i) => [
  i + 1,
  fmt(a.at(-1).MiB),
  fmt(a.at(-1).allocated),
  fmt(a.at(-1).used),
  fmt(max(a, 'swapMiB')),
  fmt(avg(a, 'cpuPct')),
  sum(a, 'received').toLocaleString('en-US'),
  max(a, 'p99'),
  max(a, 'max'),
]);
const report = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Babel · 15 minutes with 64 players</title>
<style>body{margin:4% auto;padding:0 4%;max-width:980px;background:#faf9f5;color:#183636;font:16px/1.53 system-ui}h1{letter-spacing:-.04em;margin-bottom:0}h2{font-size:20px;margin-top:30px}svg{width:100%;background:white;border:1px solid #d5dfdc;border-radius:12px}text{font:13px system-ui;fill:#3f5651}b{margin-right:20px}div{overflow:auto}table{border-collapse:collapse;font-variant-numeric:tabular-nums;width:100%}td,th{border-bottom:1px solid #d5dfdc;text-align:right;padding:8px;white-space:nowrap}td:first-child,th:first-child{text-align:left}tbody tr:nth-child(5n){background:#ecf2ef}</style>
<h1>Babel · 15 minutes with 64 players</h1>
<p>16 groups of four · 10 updates per player per second · Voice off · Local WebSocket</p>
<h2>Memory in MiB</h2>
<p>${series.map(([, label, color]) => `<b style="color:${color}">● ${label}</b>`).join('')}</p>
<svg viewBox="0 0 960 348" role="img" aria-label="Memory sampled every ten seconds over fifteen minutes">
${grid.map((n) => `<path d="M58 ${y(n)}h850" stroke="#d7dddc"/><text x="46" y="${y(n) + 4}" text-anchor="end">${n}</text>`).join('')}
${[0, 3, 6, 9, 12, 15].map((n) => `<text x="${x(60 * n)}" y="328" text-anchor="middle">${n} min</text>`).join('')}
${series.map(([key, label, color]) => `<polyline stroke="${color}" stroke-width="2.7" fill="none" points="${rows.map((r) => [x(r.elapsed), y(r[key])].join(',')).join(' ')}"/>${rows.map((r) => `<circle cx="${x(r.elapsed)}" cy="${y(r[key])}" r="3" fill="${color}"><title>${Math.round(r.elapsed)}s · ${label} · ${fmt(r[key])} MiB</title></circle>`).join('')}`).join('')}
</svg>
<p>Container memory includes the Prolog stacks. The stack lines show allocated capacity and the portion in use. Swap is separate. The memory limit was 256 MiB.</p>
<h2>Performance by minute</h2>
<div>${table(['Minute', 'MiB', 'Allocated', 'Used', 'Swap', 'CPU %', 'Replies', 'Worst p99', 'Max ms'], summary)}</div>
<p>Memory values are minute-end readings in MiB. Swap shows the largest sample per minute. CPU is the mean percentage of one core. Worst p99 is the highest 10-second 99th percentile round trip in milliseconds during each minute.</p>
<h2>Method</h2><p>The server used goal expansion and the thread-local FIFO. After all connections were established, players moved continuously through a 2.2-second warmup and 90 consecutive 10-second windows. Each player checked every response for the expected peer count, room and absence of self. The server sampled aggregate local, global and trail stacks on a separate thread without forcing collection. Samples are paired with the closest container reading. The load generator ran outside the container. This run excludes Internet transit, TLS, voice and rendering.</p>`;
fs.writeFileSync('fifo-15m.html', report);
for (const [start, end] of [
  [0, 30],
  [30, 60],
  [60, 90],
  [72, 90],
]) {
  const a = rows.slice(start, end);
  const slope =
    (a.reduce((s, r, i) => s + (i - (a.length - 1) / 2) * r.MiB, 0) * 72) /
    (a.length * (a.length * a.length - 1));
  console.log(
    start,
    end,
    'mean',
    fmt(avg(a, 'MiB')),
    'slope per minute',
    slope.toFixed(3),
    'min/max',
    Math.min(...a.map((r) => r.MiB)),
    max(a, 'MiB'),
  );
}
console.log(
  'totals',
  sum(rows, 'sent'),
  sum(rows, 'received'),
  sum(rows, 'over100'),
  max(rows, 'swapMiB'),
  max(rows, 'max'),
  max(rows, 'p99'),
  avg(rows, 'cpuPct'),
);
console.log(
  'endpoints',
  summary.filter((_, i) => [0, 4, 9, 14].includes(i)),
);
console.log('stacks', stacks[0], stacks.at(-1));
