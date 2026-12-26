"""Score a local interactive sample. This does not qualify a deployment."""
import json
import math
from pathlib import Path
import statistics
import sys

here = Path(__file__).resolve().parent
budget = json.loads((here / "budgets.json").read_text())
data = json.loads((Path(sys.argv[1]) if len(sys.argv) > 1 else here / "samples.json").read_text())
target = budget["interactive"]
failed = []
for name, profile in budget["profiles"].items():
    rows = data[name]
    if len(rows) != target["samples"]:
        raise SystemExit(f"{name} incomplete")
    for row in rows:
        if not all(math.isfinite(row[k]) and row[k] > 0 for k in ("ms", "rss", "threads")):
            raise SystemExit(f"{name} invalid sample")
    times = sorted(r["ms"] for r in rows)
    p95 = times[math.ceil(.95 * len(times)) - 1]
    rss = max(r["rss"] for r in rows) / 2**20
    threads = max(r["threads"] for r in rows)
    print(f"{name} median {statistics.median(times):.1f} ms, p95 {p95:.1f} ms, "
          f"max {max(times):.1f} ms, sampled peak {rss:.1f} MiB, {threads} threads")
    if p95 > target["p95_ms"] or max(times) > target["maximum_ms"]:
        failed.append(name + " latency")
    if rss > profile["memory_mib"] * budget["operating_target_percent"] / 100:
        failed.append(name + " process memory")
if failed:
    raise SystemExit("Outside target: " + ", ".join(failed))
