const fs = require('node:fs');
const assert = require('node:assert/strict');

function load(name, count) {
  const [, ...rows] = fs
    .readFileSync(name + '.jsonl', 'utf8')
    .trim()
    .split('\n')
    .map((s) => JSON.parse(s));
  assert.equal(rows.length, count);
  assert(rows.every((r) => r.received === r.sent));
  return rows;
}

const runs = [
  ['Original', '#9d4e24', load('hold', 6), load('run2', 8)],
  ['Expansion', '#455b9f', load('expanded-repeat', 6), load('expanded-run2', 8)],
  ['Expansion + FIFO', '#007660', load('fifo-soak', 12), load('fifo-ramp', 8)],
];
const legend = runs.map(([label, c]) => `<b style="color:${c}">● ${label}</b>`).join(' ');
const x = (i) => 50 + 60 * i,
  y = (m) => 260 - 0.93 * m;
function series([label, c, rows]) {
  const points = rows.map((r, i) => [x(i), y(r.MiB)]);
  return `<g stroke="${c}" fill="${c}"><polyline stroke-width="3" fill="none" points="${points.join(' ')}"/>${points.map(([a, b], i) => `<circle cx="${a}" cy="${b}" r="4"><title>${label} · ${rows[i].MiB} MiB</title></circle>`).join('')}</g>`;
}
const num = (n) => n.toFixed(1);
function table(headers, rows) {
  return (
    '<div><table><thead><tr>' +
    headers.map((t) => '<th>' + t + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows.map((r) => '<tr>' + r.map((v) => '<td>' + v + '</td>').join('') + '</tr>').join('') +
    '</tbody></table></div>'
  );
}
const selected = runs[2][2];
const summary = runs.flatMap(([label, , rows]) =>
  [5, 11]
    .filter((i) => rows[i])
    .map((i) => [
      label,
      Math.round((i + 1) * 12.2),
      num(rows[i].MiB),
      num(rows[i].swapMiB),
      num(rows[i].cpuPct),
      rows[i].p99,
    ]),
);
console.log(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Babel · Deferred messages</title>
<style>body{color:#193535;background:#faf9f5;font:16px/1.5 system-ui;max-width:950px;margin:3% auto;padding:0 4%}svg{background:white;border:1px solid #d5dfdc;border-radius:12px;width:100%}text{fill:#33544e;font:12px system-ui}h1{letter-spacing:-.04em}h2{font-size:20px;margin-top:30px}b{margin-right:20px}div{overflow:auto}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}td,th{padding:7px;white-space:nowrap;text-align:right;border-bottom:1px solid #d5dfdc}td:first-child,th:first-child{text-align:left}</style>
<h1>Babel · Deferred message storage</h1>
<p>64 moving players in 16 groups · 10 updates per second each · Voice off · Local WebSocket</p>
<h2>Container memory in MiB over time</h2><p>${legend}</p>
<svg viewBox="0 0 760 310" role="img" aria-label="Container memory at fixed load">
${[0, 64, 128, 192, 256].map((n) => `<path d="M50 ${y(n)}h660" stroke="#d7dddc"/><text x="40" y="${y(n) + 4}" text-anchor="end">${n}</text>`).join('')}
${selected.map((_, i) => `<text x="${x(i)}" y="283" text-anchor="middle">${Math.round((i + 1) * 12.2)}s</text>`).join('')}
${runs.map(series).join('')}</svg>
<p>Only the FIFO test continued beyond 73 seconds. Memory excludes swap. The container has one CPU and 256 MiB of memory.</p>
${table(['Runtime', 'Seconds', 'Memory MiB', 'Swap MiB', 'CPU %', 'p99 ms'], summary)}
<h2>Increasing load · memory in MiB</h2>
${table(
  ['Players', ...runs.map((r) => r[0]), 'FIFO replies/s', 'FIFO p99 ms'],
  runs[2][3].map((r, i) => [r.players, ...runs.map((a) => num(a[3][i].MiB)), r.repliesPerSec, r.p99]),
)}
<h2>Fixed load · FIFO measurements</h2>
${table(
  ['Seconds', 'Memory MiB', 'CPU %', 'Replies / sent', 'p50 ms', 'p99 ms', 'Max ms'],
  selected.map((r, i) => [
    Math.round((i + 1) * 12.2),
    num(r.MiB),
    num(r.cpuPct),
    r.received + '/' + r.sent,
    r.p50,
    r.p99,
    r.max,
  ]),
)}
<p>Each step includes 2.2 seconds to settle followed by a 10-second measurement window. Memory and swap are endpoint samples. Latency is the sender’s round trip. Comparisons use the second original and expansion sweeps and the isolated expansion repeat. Each server used the same v6 application.</p>`);
