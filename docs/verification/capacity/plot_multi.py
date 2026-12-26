"""Generate a small, dependency-free chart from multi.csv."""
import csv
from pathlib import Path

here = Path(__file__).resolve().parent
with (here / 'multi.csv').open() as f:
    rows = list(csv.DictReader(f))
assert len(rows) == 9
parts = ['''<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="518" viewBox="0 0 1000 518" role="img" aria-labelledby="title description">
<title id="title">Trinity Studio workload by simultaneous user count</title>
<desc id="description">Bars show pooled p95 transaction latency, completed transactions per second and peak sampled node resident memory. Exact values follow each bar.</desc>
<style>text{font-family:system-ui,sans-serif;fill:#173348;font-variant-numeric:tabular-nums;font-size:15px}.muted{fill:#4c6575;font-size:13px}.heading{font-weight:650}.title{font-weight:700;font-size:24px}</style>
<rect width="1000" height="518" rx="14" fill="#f7fafb"/>
<text x="26" y="40" class="title">Studio with 1, 4 and 8 simultaneous users</text>
<text x="26" y="67" class="muted">Private SWI nodes   /   Portable Web Prolog   /   Two runs per group   /   Short interactive tasks</text>''']
cols = [('p95_ms','p95 latency','ms'), ('transactions_s','Throughput','tasks/s'), ('peak_rss_mib','Node RSS peak','MiB')]
for index, (_, label, unit) in enumerate(cols):
    x=208+index*260
    parts.append(f'<text x="{x}" y="106" class="heading">{label} ({unit})</text>')
parts.append('<text x="26" y="106" class="heading">Profile</text><text x="130" y="106" class="heading">Users</text>')
for i,row in enumerate(rows):
    y=140+i*36+(i//3)*13
    fill=['#116d75','#365cb4','#935127'][i//3]
    if i%3==0:
        parts.append(f'<rect x="15" y="{y-20}" width="970" height="109" rx="8" fill="#fff"/>')
        parts.append(f'<text x="26" y="{y+41}" class="heading">{row["profile"].upper()}</text>')
    parts.append(f'<text x="150" y="{y+5}">{row["users"]}</text>')
    for j,(k,_,_) in enumerate(cols):
        x=208+j*260
        w=168*float(row[k])/max(float(r[k]) for r in rows)
        parts.append(f'<rect x="{x}" y="{y-7}" width="{w:.1f}" height="14" rx="3" fill="{fill}"/>')
        parts.append(f'<text x="{x+w+8:.1f}" y="{y+5}">{row[k]}</text>')
parts.append('<text x="26" y="494" class="muted">Each column starts at zero and uses its own scale. Throughput includes pauses between tasks. Memory excludes Chrome.</text></svg>')
(here / 'multi.svg').write_text('\n'.join(parts)+'\n')
