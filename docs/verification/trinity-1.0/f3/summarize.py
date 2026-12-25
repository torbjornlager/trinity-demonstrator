"""Recompute the F3 medians from the unmodified Appendix E JSONL format."""
import json
from pathlib import Path
from statistics import median

root = Path(__file__).resolve().parent
plan = json.loads((root / 'plan.json').read_text())
limit = plan['tolerance_percent'] / 100

def read(name, side):
    return [json.loads(line) for line in (root / f'{name}-{side}.jsonl').read_text().splitlines()]

def batches(side):
    native = read('native', side)
    pairs = read('pairs', side)
    assert len(native) == 24 and len(pairs) == 9
    for row in native[::8]:
        assert row == {'test':'full', 'n':110004, 'us':[]}
    tests = {}
    for offset, name, size, reps in [(3,'lifecycle',100,7),(5,'isolated_chain',1000,9)]:
        rows = native[offset::8]
        assert all(r['test']==name and r['n']==size and len(r['us'])==reps for r in rows)
        tests[name] = [r['us'] for r in rows]
    assert all(len(batch)==5 for batch in pairs)
    for i, count in enumerate([1,4,8]):
        tests[f'pairs_{count}'] = pairs[i::3]
    assert all(t > 0 for groups in tests.values() for g in groups for t in g)
    return tests

def stats(groups):
    values = sum(groups, [])
    return dict(n=len(values), median_ms=median(values)/1000,
                process_medians_ms=[median(g)/1000 for g in groups],
                min_ms=min(values)/1000, max_ms=max(values)/1000)

ref, rc = batches('before'), batches('after')
results = {}
for key in ref:
    a, b = stats(ref[key]), stats(rc[key])
    ratio = b['median_ms'] / a['median_ms']
    if key.startswith('pairs_'):
        count = int(key.split('_')[1])
        for record in (a,b):
            record['round_trips_s'] = round(count*1000000 / record['median_ms'],2)
        change = 1/ratio - 1
        passed = change >= -limit
        metric = 'throughput'
    else:
        change = ratio - 1
        passed = change <= limit
        metric = 'latency'
    results[key] = dict(reference=a,candidate=b,metric=metric,
                        change_percent=round(100*change,3),passed=passed)
print(json.dumps(results,indent=2))
if not all(r['passed'] for r in results.values()):
    raise SystemExit(1)
