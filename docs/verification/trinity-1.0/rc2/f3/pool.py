"""Recompute F3 medians from three complete runs of the Appendix E driver."""
import json
from pathlib import Path
from statistics import median

root = Path(__file__).resolve().parent
limit = json.loads((root / "plan.json").read_text())["tolerance_percent"] / 100


def rows(batch, side):
    for i in range(1, 4):
        path = root / f"quiet{i}" / f"{batch}-{side}.jsonl"
        data = [json.loads(line) for line in path.read_text().splitlines()]
        assert len(data) == (24 if batch == "native" else 9)
        yield from data


def medians(side):
    native = list(rows("native", side))
    pairs = list(rows("pairs", side))
    values = {}
    for offset, name, size, reps in [(3, "lifecycle", 100, 7), (5, "isolated_chain", 1000, 9)]:
        batches = native[offset::8]
        assert all(r["test"] == name and r["n"] == size and len(r["us"]) == reps for r in batches)
        values[name] = [t for r in batches for t in r["us"]]
    for i, count in enumerate([1, 4, 8]):
        assert all(len(batch) == 5 for batch in pairs[i::3])
        values[f"pairs_{count}"] = [t for batch in pairs[i::3] for t in batch]
    return {name: median(samples) / 1000 for name, samples in values.items()}


ref, rc = medians("before"), medians("after")
results = {}
for key in ref:
    throughput = key.startswith("pairs_")
    change = (ref[key] / rc[key] if throughput else rc[key] / ref[key]) - 1
    results[key] = dict(reference_ms=ref[key], candidate_ms=rc[key],
                        metric="throughput" if throughput else "latency",
                        change_percent=round(100 * change, 3),
                        passed=change >= -limit if throughput else change <= limit)
print(json.dumps(results, indent=2))
raise SystemExit(int(not all(r["passed"] for r in results.values())))
