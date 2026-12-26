"""Recompute F2 acceptance checks from the two raw peer logs."""
import gzip
import hashlib
import json
from pathlib import Path
from statistics import mean

root = Path(__file__).resolve().parent
plan = json.loads((root.parent / 'rc2/f2-plan.json').read_text())
totals = json.loads((root / 'overnight-totals.json').read_text())


def require(ok, label):
    if not ok:
        raise ValueError(label)


require(hashlib.sha256((root / 'experiment.pl').read_bytes()).hexdigest()
        == plan['workload_sha256'], 'workload digest')
completed = 0
for peer in range(2):
    with gzip.open(root / f'd{peer}.jsonl.gz') as stream:
        samples = [json.loads(line) for line in stream]
    start, end = samples[0], samples[-1]
    require(start['phase'] == 'start' and end['phase'] == 'after', 'cleanup sample')
    load = [s for s in samples if s['phase'] == 'load']
    require(len(load) == 1920, 'sample count')
    for index, sample in enumerate(load, 1):
        require(abs(sample['seconds'] - index * 15) < 1, 'sampling gap')
    require(end['live'] == start['live'] == 1, 'actor cleanup')
    for key in ('errors', 'monitors', 'ping_drop', 'pong_drop', 'other_drop', 'reassigned'):
        require(end[key] == 0, key)
    require(end['done'] == 288000, 'peer completions')
    completed += end['done']
    rss = [s['rss'] / 1024 for s in load]
    drift = mean(rss[-240:]) - mean(rss[240:480])
    require(drift <= plan['max_hour8_minus_hour2_mean_rss_mib_per_peer'], 'RSS limit')
    require(abs(drift - totals['drift_mib'][peer]) < 1e-8, 'reported drift')
    print(f'Peer {peer}: {len(load)} samples, {drift:+.3f} MiB drift')
require(completed == totals['done'] == plan['expected_actors'], 'total completions')
require(completed * plan['exchanges_per_actor'] == totals['exchanges']
        == plan['expected_exchanges'], 'exchange count')
print('F2 passed')
