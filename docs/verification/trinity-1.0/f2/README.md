# F2 passed · 26 December 2026

The [planned RC2 run](../rc2/f2-plan.json) completed from 01:00 to
09:00 CET with SWI-Prolog 11.0.4. Two peers each started ten remote
actors per second. Each completion required five exchanges. All 576,000
actors completed all 2,880,000 exchanges. There were no crashes, failed
batches, lost replies, unexpected identifier reassignments or remaining
monitors. Each peer returned to its single baseline actor.

| Peer | 15-second samples | Hour 8 minus hour 2 mean RSS | Maximum sampled RSS during load |
|---|---:|---:|---:|
| 0 | 1,920 | −0.998 MiB | 35.21 MiB |
| 1 | 1,920 | −0.485 MiB | 36.61 MiB |

Both peers met the predeclared limit of +5 MiB. The container memory
budget was 1 GiB. The hourly mean across peers went from 34.95 MiB in
hour one to 34.93 MiB in hour eight. This evidence covers eight hours
under this workload.

![Hourly memory comparison with the previous run](memory-comparison.png)

## Applicability to RC5

The tested installation and the verified RC2 and [RC5 archives](../rc5/verified-release.json)
contained the same 84 native files, compared by path and SHA-256.
Both use native revision 7d41c019f07157960b2ca51524639a6bd334954b and
the same SWI-Prolog version. F2 covers this native runtime. The Studio
and browser changes have [separate RC5 checks](../rc5/README.md).

## Evidence and archive recovery

Run `python3 verify.py` in this directory to check the [workload](experiment.pl)
digest and recompute acceptance from the [first](d0.jsonl.gz) and
[second](d1.jsonl.gz) raw logs. See the [time series](timeline.csv),
[hourly means](hours.csv), [comparison](comparison.csv),
[counters](counters.csv) and [cleanup totals](overnight-totals.json).

The original supervisor reported failure after successful validation
because 346 extracted files had timestamps earlier than 1980. The
[archive helper](archive_run.py) limits timestamps to the ZIP range,
checks each entry against the original bytes and replaces the previous
archive only after verification. The local ZIP retains the initial failure
record and the recovered status. The measurements were unchanged.
The full local archive has SHA-256
`415d951136020c962137bdec33fea0ba32a1443a0ad10852eb61dc6f01f3ed74`.
