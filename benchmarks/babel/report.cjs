const fs = require('node:fs');
const runs = process.argv.slice(2).map((f) =>
  fs
    .readFileSync(f, 'utf8')
    .trim()
    .split('\n')
    .slice(1)
    .map((s) => JSON.parse(s)),
);
const colors = ['#006a68', '#a34315'];
function plot(key, title, unit) {
  const max = Math.ceil((Math.max(...runs.flat().map((row) => row[key])) * 1.1) / 2) * 2;
  const x = (n) => 40 + 3 * n,
    y = (v) => 171 - (144 * v) / max;
  return `<section><h2>${title}</h2><svg viewBox="0 0 360 210" role="img" aria-label="${title}">
${[0, max / 2, max].map((v) => `<path d="M40 ${y(v)}h288" stroke="#d6dfdd"/><text x="34" y="${y(v) + 4}" text-anchor="end">${v}${unit}</text>`).join('')}
${[1, 16, 32, 48, 64, 80, 96].map((n) => `<text x="${x(n)}" y="192" text-anchor="middle">${n}</text>`).join('')}
${runs.map((rows, i) => `<g stroke="${colors[i]}" fill="${colors[i]}"><polyline stroke-width="2" fill="none" points="${rows.map((r) => x(r.players) + ',' + y(r[key])).join(' ')}"/>${rows.map((r) => `<circle cx="${x(r.players)}" cy="${y(r[key])}" r="3"><title>${r.players} players · ${r[key]} ${unit}</title></circle>`).join('')}</g>`).join('')}
</svg></section>`;
}
console.log(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Babel multiplayer baseline</title>
<style>body{max-width:1160px;margin:4% auto;padding:0 3%;background:#f6f7f3;color:#193535;font:16px/1.5 system-ui}h1{letter-spacing:-.04em;margin-bottom:0}h2{font-size:17px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px}section{background:white;border:1px solid #d6dfdd;padding:0 14px;border-radius:12px}text{font:12px system-ui;fill:#375557}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{text-align:right;white-space:nowrap;padding:6px;border-bottom:1px solid #ccd7d4}article{overflow:auto}b{margin-right:16px}</style>
<h1>Babel multiplayer baseline</h1>
<p>Moving players · 10 updates per second each · Four seats per group · Local WebSocket · Voice off</p>
<p>${runs.map((_, i) => `<b style="color:${colors[i]}">● Run ${i + 1}</b>`).join('')} Horizontal axis shows concurrent players.</p>
<main>${plot('p99', '99th percentile round trip (ms)', '')}${plot('cpuPct', 'CPU use · one core', '%')}${plot('MiB', 'Container memory (MiB)', '')}</main>
${runs.map((rows, i) => `<h2>Run ${i + 1}</h2><article><table><tr>${['Players', 'Replies / sent', 'Replies/s', 'p50 ms', 'p95 ms', 'p99 ms', 'Max ms', '>100 ms', 'CPU %', 'MiB'].map((t) => '<th>' + t + '</th>').join('')}</tr>${rows.map((r) => '<tr>' + [r.players, r.received + '/' + r.sent, r.repliesPerSec, r.p50, r.p95, r.p99, r.max, r.over100, r.cpuPct, r.MiB].map((v) => '<td>' + v + '</td>').join('') + '</tr>').join('')}</table></article>`).join('')}
<p>Each step includes 2.2 seconds of warmup and 10 seconds of measurement. Replies/s counts measured requests answered within the window. Totals include late replies. Latency ends when the sender receives its snapshot. Internet transit, TLS, rendering and other players’ polling delay are excluded.</p>`);
if (fs.existsSync('hold.jsonl')) {
  const data = fs
    .readFileSync('hold.jsonl', 'utf8')
    .trim()
    .split('\n')
    .slice(1)
    .map((s) => JSON.parse(s));
  console.log(`<h2>Fixed load · 64 players</h2><p>Same 64 connections throughout. Movement continues between windows. Memory limit is 256 MiB. Swap is shown separately.</p>
 <article><table><tr><th>Approx. seconds</th><th>Tasks</th><th>Memory MiB</th><th>Swap MiB</th><th>CPU %</th><th>p99 ms</th><th>Replies / sent</th></tr>
 ${data.map((r, i) => '<tr>' + [Math.round((i + 1) * 12.2), r.tasks, r.MiB, r.swapMiB, r.cpuPct, r.p99, r.received + '/' + r.sent].map((v) => '<td>' + v + '</td>').join('') + '</tr>').join('')}</table></article>`);
}
