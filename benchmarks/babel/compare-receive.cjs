// Run from benchmarks/babel after the v6 and expansion sweeps.
const fs = require('node:fs');
const assert = require('node:assert/strict');
function load(name) {
  const [meta, ...rows] = fs
    .readFileSync(name + '.jsonl', 'utf8')
    .trim()
    .split('\n')
    .map((s) => JSON.parse(s));
  assert.equal(rows.length, !name.includes('run') ? 6 : 8);
  assert(rows.every((r) => r.sent === r.received));
  return { meta, rows };
}
const variants = ['', 'expanded-'].map((prefix) => ['hold', 'run1', 'run2'].map((n) => load(prefix + n)));
for (const group of variants) assert(group.every((x) => x.meta.image === group[0].meta.image));
const colors = ['#804400', '#006964','#4e56ad'];
const labels = ['Original v6', 'Goal expansion','Expansion repeat'];
function chart(title, unit, values, xs, max) {
  const x = (i) => 48 + (320 * i) / (xs.length - 1);
  const y = (n) => 178 - (150 * n) / max;
  return `<section><h2>${title}</h2><svg viewBox="0 0 390 216" role="img" aria-label="${title}">
 ${[0, max / 2, max].map((v) => `<path d="M48 ${y(v)}h320" stroke="#deded6"/><text x="40" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
 ${xs.map((v, i) => `<text x="${x(i)}" y="200" text-anchor="middle">${v}</text>`).join('')}
 ${values.map((vs, j) => `<g stroke="${colors[j]}" fill="${colors[j]}"><polyline stroke-width="2.5" fill="none" points="${vs.map((v, i) => x(i) + ',' + y(v)).join(' ')}"/>${vs.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="3.5"><title>${labels[j]} · ${v.toFixed(2)} ${unit}</title></circle>`).join('')}</g>`).join('')}</svg></section>`;
}
const repeat = load('expanded-repeat');
assert.equal(repeat.meta.image, variants[1][0].meta.image);
const holds = [...variants.map((g) => g[0].rows),repeat.rows];
const times = [12, 24, 37, 49, 61, 73];
const table = (head, rows) =>
  '<div><table><thead><tr>' +
  head.map((t) => '<th>' + t + '</th>').join('') +
  '</tr></thead><tbody>' +
  rows.map((r) => '<tr>' + r.map((t) => '<td>' + t + '</td>').join('') + '</tr>').join('') +
  '</tbody></table></div>';
console.log(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Babel · Web Prolog receive</title>
<style>body{max-width:1100px;margin:3% auto;padding:0 3%;background:#faf9f5;color:#182f2f;font:16px/1.5 system-ui}h1{letter-spacing:-.04em}div{overflow:auto}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px}section{background:white;border:1px solid #d6dfdd;padding:0 14px;border-radius:12px}h2{font-size:19px}text{font:12px system-ui;fill:#375557}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{text-align:right;white-space:nowrap;padding:6px;border-bottom:1px solid #ccd7d4}th:first-child,td:first-child{text-align:left}b{margin-right:20px}</style>
<h1>Babel · Compiling Web Prolog receive blocks</h1>
<p>Up to 96 moving players · 10 updates per second · One CPU core · 256 MiB memory limit · Voice off</p>
<p>${labels.map((v, j) => `<b style="color:${colors[j]}">● ${v}</b>`).join('')} Elapsed seconds on the horizontal axis</p>
<main>${chart(
  'Container memory (MiB)',
  'MiB',
  holds.map((rows) => rows.map((r) => r.MiB)),
  times,
  256,
)}${chart(
  'Swap (MiB)',
  'MiB',
  holds.map((rows) => rows.map((r) => r.swapMiB)),
  times,
  256,
)}</main>
<h2>Fixed load · 64 players</h2>
${table(
  ['Server', 'Seconds', 'Memory MiB', 'Swap MiB', 'CPU %', 'p99 ms', 'Max ms', '>100 ms'],
  holds.flatMap((rows, j) =>
    rows.map((r, i) => [labels[j], times[i], r.MiB, r.swapMiB, r.cpuPct, r.p99, r.max, r.over100]),
  ),
)}
<h2>Increasing load · two sweeps per server</h2>
${table(
  ['Server', 'Run', 'Players', 'Replies/s', 'p50 ms', 'p99 ms', 'Max ms', 'CPU %', 'MiB', '>100 ms'],
  variants.flatMap((g, j) =>
    g
      .slice(1)
      .flatMap(({ rows }, k) =>
        rows.map((r) => [
          labels[j],
          k + 1,
          r.players,
          r.repliesPerSec,
          r.p50,
          r.p99,
          r.max,
          r.cpuPct,
          r.MiB,
          r.over100,
        ]),
      ),
  ),
)}
<p>Each window follows 2.2 seconds of warmup and measures 10 seconds of movement on loopback. Memory and swap are endpoint samples. Replies/s excludes replies after the window. All measured messages received replies. The first expanded fixed-load window overlapped local test activity. These are short runs on a shared host.</p>`);
