"""Validate the complete paired browser run and emit a compact CSV on stdout."""
import csv
from collections import Counter
import json
import math
from pathlib import Path
from statistics import median
import sys

here = Path(__file__).resolve().parent
directory = Path(sys.argv[1]) if len(sys.argv) > 1 else here / "multi"
target = json.loads((here / "budgets.json").read_text())["interactive"]
writer = csv.writer(sys.stdout, lineterminator="\n")
writer.writerow(["profile", "users", "completed", "transactions_s", "first_p95_ms",
                 "median_ms", "p95_ms", "max_ms", "trial1_p95_ms", "trial2_p95_ms",
                 "special_p95_ms", "peak_rss_mib", "mean_cpu_cores", "peak_threads",
                 "peak_live_actors", "max_post_close_actor_delta", "worst_user_p95_ms"])

def p95(values):
    return sorted(values)[math.ceil(.95 * len(values)) - 1]

builds = set()
misses = []
for profile in ("isobase", "isotope", "actor"):
    special = "message" if profile == "actor" else "page"
    for users in (1, 4, 8):
        elapsed = cpu = sampled = 0
        data, readings, deltas, tails, user_tails = [], [], [], [], []
        for trial in (1, 2):
            file = directory / f"{profile}-{users}-{trial}.json"
            run = json.loads(file.read_text())
            builds.add((run["manifest"], run["chrome"]))
            if (run["profile"], run["users"], run["trial"]) != (profile, users, trial):
                raise ValueError(f"{file}: run identity")
            rows = run["rows"]
            if len(rows) != users * 20 or not all(0 < r[3] <= r[4] and 0 <= r[1] < run["elapsed"] for r in rows):
                raise ValueError(f"{file}: invalid or missing transactions")
            for user in range(users):
                own = [r for r in rows if r[0] == user]
                if Counter(r[2] for r in own) != {"arithmetic":10, "list":5, special:5}:
                    raise ValueError(f"{file}: unexpected workload for user {user}")
                user_tails.append(p95([r[4] for r in own]))
            obs = run["samples"]
            if len(obs) < 3 or not all(a[0] < b[0] and a[3] <= b[3] for a,b in zip(obs,obs[1:])):
                raise ValueError(f"{file}: invalid resource samples")
            data.extend(rows)
            readings.extend(obs)
            deltas.append(sum(run["closed"][4:6]) - sum(run["idle"][4:6]))
            elapsed += run["elapsed"] / 1000
            sampled += (obs[-1][0] - obs[0][0]) / 1000
            cpu += obs[-1][3] - obs[0][3]
            tails.append(p95([r[4] for r in rows]))
        durations = [r[4] for r in data]
        if max(tails) > target["p95_ms"] or max(durations) > target["maximum_ms"]:
            misses.append(f"{profile}/{users}")
        writer.writerow([profile, users, len(data), round(len(data)/elapsed,2),
                         p95([r[3] for r in data]), round(median(durations),1), p95(durations),
                         max(durations), *tails, p95([r[4] for r in data if r[2] == special]),
                         round(max(r[1] for r in readings)/2**20,1), round(cpu/sampled,3),
                         max(r[2] for r in readings), max(r[4] for r in readings),
                         max(deltas), max(user_tails)])
if len(builds) != 1:
    raise ValueError("Mixed package or browser versions")
print("Manifest and Chrome:", builds.pop(), file=sys.stderr)
print("Outside single-user latency reference:", misses or "none", file=sys.stderr)
