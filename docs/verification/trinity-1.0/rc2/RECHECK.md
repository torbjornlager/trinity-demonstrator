# RC2 verification · 25 December 2026

[Build identity](verified-release.json) · [Installation](RELEASE.md) · [Overnight plan](f2-plan.json)

The tested archives are unchanged. The source checkouts and the production
manifests exclude the local Observer work. The native supervisor runtime
and its ordinary tests remain part of Trinity.

## R2 and F1

The [native checks](../r2/README.md) passed on the pinned sources, including
674 dependency edges, the historical peer, 34 integration cases and three
independent two-process runs. In each run the remote guard and timeout
returned the expected replies, with no residual route or monitor.
The standalone Linux run also passed WebSocket origins and HTTP visitor
ownership. The [private profile checks](../f1/README.md) passed for ISOBASE,
ISOTOPE and ACTOR. The existing private approval has the same scope.

The first standalone Linux run failed the early stack-size assertion in
oversized_worker_trims_only_after_delay. The first isolated probe also
observed 20,344 bytes against a minimum of 1,572,864. The full unchanged
repeat and ten subsequent isolated probes passed. The test samples after
a 50 ms sleep and the trim delay is 250 ms. The failure does not establish
whether the sample was late or the trim was early. Keep this as a timing
risk. No threshold or deadline was changed.

## R3

All 14 standalone package checks and the Studio WASM tier exited zero.
The Studio fixture now supplies the runtime's consultMainProgram method.
The source checks cover the printed answer argument, fallback exception
path and expanded user goal. Only test files changed. The repeat used
the pinned clean Studio revision plus these two test changes.

The minified application passed all eight browser suites. Session checks
covered 55 worker and 70 main-thread cases plus 61 promise assertions.
The first session run reported no_disposal. A second printed the expected
results but stalled during shutdown and was stopped. The fresh standalone
session rerun exited zero, as did the packaged browser suite. The first
combined Studio run timed out during supervisor shutdown and failed a remote
timeout callback assertion. Both passed separately and in the full rerun
at their original deadlines. The tests establish successful repeats but
leave timing sensitivity under concurrent load unresolved.

## R4

Both Chrome 159 and Playwright WebKit 27.2 passed paging, Abort, reconnect,
Hub discovery and queries on both local nodes. The first fixture assumed
ports 3061 and 3062, already occupied by an earlier build. Only the rerun
against the RC2 nodes on 3063 and 3064 counts. Both engines passed the
20 program and 14 chart catalogue cases and the separate distributed actor
checks, including example 26 in both directions and disconnect cleanup.
Two local Babel clients saw the same door and dog activity and disconnected
cleanly in each browser.

## F2

The existing 26 December job now uses the RC2 native payload. Both peers
completed 300 actors each in a 30-second preflight and returned to their
initial live counts with no monitors or errors. Only the 01:00–09:00 CET
run can establish endurance. The 1 GiB limit and maximum 5 MiB increase
in mean RSS per peer from hour 2 to hour 8 are unchanged.

## F3

[Raw samples and plan](f3/) · [Results](f3/results.json)

The reference remained 991332c. The [driver](f3/run.sh) separately checks
the packaged native files against 7d41c01. The agreed 10% limits apply
to median latency increases and throughput losses. Other verification
processes were active during the measurement.

| Workload | Reference ms | RC2 ms | Change in scored metric |
| --- | ---: | ---: | ---: |
| 100 lifecycles | 57.500 | 62.658 | +8.97% latency |
| 1,000 actor chain | 95.001 | 85.497 | −10.00% latency |
| 1 pair | 41.634 | 42.220 | −1.39% throughput |
| 4 pairs | 56.554 | 58.602 | −3.50% throughput |
| 8 pairs | 95.742 | 86.843 | +10.25% throughput |

All five passed. Recompute from the samples by copying
`../f3/summarize.py` into `f3/` and running it there.

A [concurrent repeat](f3/concurrent/results.json) missed two limits.
Lifecycle latency increased 21.70% and four-pair throughput fell 13.85%.
Both builds showed substantial variation. The reference lifecycle process
medians ranged from 54.938 to 143.514 ms. The cause remains unconfirmed.

Following the [repeat plan](f3/repeat-plan.md), all five checks passed
in each of [run 1](f3/quiet1/results.json), [run 2](f3/quiet2/results.json)
and [run 3](f3/quiet3/results.json) after browser testing ended.
The [pooled medians](f3/pooled.json) use 63 lifecycle batches, 81 chain
batches and 45 batches per pair count per build. Recompute with
`python3 f3/pool.py`.

| Metric | Reference ms | RC2 ms | Change |
| --- | ---: | ---: | ---: |
| Lifecycle latency | 52.998 | 52.543 | −0.86% |
| Chain latency | 80.062 | 81.480 | +1.77% |
| 1 pair throughput | 39.986 | 39.694 | +0.74% |
| 4 pairs throughput | 53.291 | 52.961 | +0.62% |
| 8 pairs throughput | 93.061 | 89.700 | +3.75% |

## F4 and F5

All five [recovery stages](f4-results.json) passed using the
[existing procedure](../f4/README.md) with the RC2 digest. The injected
configuration failure took 3.32 seconds to detect and recovery through
a verified query took 10.145 seconds from outage. The rollback restart
also passed. All 24 notice digests matched and the Terminal icon rendered
in Chrome and WebKit. Release approval and verification of public downloads
remain outstanding.
