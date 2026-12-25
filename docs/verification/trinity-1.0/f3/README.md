# F3 · Native performance

**Passed 25 December 2026.** The project owner agreed to the [limits](plan.json)
before timing. Codex tested the [production archive](../studio-refresh/verified-release.json)
against the clean native checkout pinned by that archive on one Apple M3 iMac
with macOS 27.3.1 arm64 and SWI-Prolog 11.0.4. The scored run took 19 seconds
(10:51:03–10:51:22 UTC, exit 0).

## Decision

Median latency could increase by at most 10% for either batch. Aggregate
throughput could fall by at most 10% at each concurrency level. Each row
must pass separately. Negative throughput change means fewer round trips
per second. Time is wall-clock milliseconds per batch.

| Batch | Samples per build | Reference ms | Package ms | Reference trips/s | Package trips/s | Change in scored metric |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 100 lifecycles | 21 | 51.971 | 52.038 | — | — | +0.13% latency |
| 1,000 actor isolated chain | 27 | 80.390 | 80.618 | — | — | +0.28% latency |
| 1 pair | 15 | 39.980 | 39.549 | 25,013 | 25,285 | +1.09% throughput |
| 4 pairs | 15 | 43.322 | 45.357 | 92,332 | 88,189 | −4.49% throughput |
| 8 pairs | 15 | 77.264 | 75.328 | 103,541 | 106,202 | +2.57% throughput |

The four-pair difference persisted in a separate [reversed-order run](diagnostic/)
at −4.22%. This is within budget. The small sample does not establish a
cause. All 80 native Prolog files were identical. The comparison tests
packaging overhead on this host. It cannot detect a regression shared by
both copies, and it does not measure network or browser traffic.

## Historical comparison

The published revised-runtime medians were 46.026, 75.878, 35.649, 43.373
and 68.786 ms in table order. In particular, today's package took 13.1%
longer for 100 lifecycles, and the clean checkout took 12.9% longer.
One-pair throughput also fell from about 28,051 to 25,285 trips/s.
The second run reversed the checkout arguments to the same driver
(10:51:30–10:51:48 UTC, exit 0). In table order its reference medians
were 50.977, 79.643, 39.609, 43.868 and 76.860 ms. Package medians were
51.226, 79.998, 39.366, 45.803 and 74.421 ms. The shared slowdown therefore
survived the order reversal. CPU frequency and competing work were not
controlled across days. The cause remains open. The diagnostic samples
were excluded from the scored run.

## Reproduce

Use the [book drivers](https://github.com/torbjornlager/boken/tree/0863bb3b1727f1791fcb261e29678c796abf9e7a/author/companions/benchmarks-2026-12-24)
and a clean 991332c checkout. The runner verifies the archive, extracts
only its native tree and manifest, and supplies the same development
loader to both builds. It never edits the release archive. Use an unused
output directory. Run from this evidence directory.

```sh
bash run.sh "$NATIVE" "$BOOK" "$ARCHIVE" "$OUT"
python3 summarize.py | diff -u results.json -
```

The [runner](run.sh) uses the book's before/after filenames. Before is
the clean reference and after is the extracted candidate. Each driver
starts six fresh processes in reference, candidate, candidate, reference,
reference, candidate order. Each pair warms up with 100 trips before five
timed batches of 1,000 trips per pair. Creation and teardown are excluded
from the pair timings. The [summary script](summarize.py) pools raw
microsecond observations and divides total trips by the median duration.
[Results](results.json) include per-process medians and ranges. The raw
[native reference](native-before.jsonl), [native candidate](native-after.jsonl),
[pair reference](pairs-before.jsonl) and [pair candidate](pairs-after.jsonl)
also retain the driver's auxiliary measurements.
