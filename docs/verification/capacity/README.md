# Private deployment capacity budgets

**Decision for planning.** Keep the current resource defaults. Use these
proposed budgets to qualify each private deployment before changing them.
The figures describe one SWI process per container. They do not establish
a maximum user count or approve a public deployment.

See the [multi-user Studio baseline](MULTI-USER.md) for two passes with
1, 4 and 8 private users per profile, including measurements after close.

## Per-node operating budgets

| Deployment | Container limit | CPU quota | Target memory | Target CPU | Concurrent /call per principal |
| --- | ---: | ---: | ---: | ---: | ---: |
| ISOBASE · N1 scale | 512 MiB | 0.50 core | 384 MiB | 0.375 core | 2 |
| ISOTOPE · N2 scale | 768 MiB | 0.75 core | 576 MiB | 0.5625 core | 3 |
| ACTOR · N3 or N4 scale | 1,024 MiB | 1 core | 768 MiB | 0.75 core | 3 |

The sizes follow the [Compose service declarations](../../../Deployment/compose.yaml).
The per-principal concurrency references come from
[N1](../../../Deployment/start_n1.pl), [N2](../../../Deployment/start_n2.pl),
[N3](../../../Deployment/start_n3.pl) and [N4](../../../Deployment/start_n4.pl).
They describe reference shapes. The generic managed launcher defaults to
three concurrent calls for all profiles, including the ISOBASE sample below.
No live settings were read or changed.

For a representative busy hour, sample the container every 15 seconds.
Keep peak memory and the busiest five-minute mean CPU within 75% of their
respective limits. The remaining quarter allows for bursts and variation.
Require zero failed operations, out-of-memory events or unplanned restarts.
If a target is missed, retain the previous operating load and investigate
before increasing the number of users.

Budget **384 MiB per node for interaction logs** with the managed defaults
of 50 MiB per file and five backups. Six files nominally occupy 300 MiB.
The remaining 84 MiB allows for rotation and filesystem overhead. Check
actual growth and required retention time separately. Size-based rotation
does not guarantee a number of days. Recalculate for custom policies.
For one node of each reference service N1 through N4, reserve 1,536 MiB
for logs and 3,328 MiB of container memory, plus independent allowances
for the OS, proxy, storage and other services.

## Interactive baseline on the new package

For the single-user workstation check, the proposed target is a 95th
percentile at or below 250 ms, no individual result over one second and
zero failed queries. The quarter-second target leaves room for variation
in ordinary interactive use. It applies only to the simple arithmetic
query in this fixture. It is not a deadline for arbitrary programs.

| Profile | Median | p95 | Slowest | Peak sampled node RSS | Peak sampled Prolog threads |
| --- | ---: | ---: | ---: | ---: | ---: |
| ISOBASE | 38.5 ms | 43.4 ms | 66.6 ms | 27.1 MiB | 11 |
| ISOTOPE | 26.6 ms | 37.7 ms | 42.9 ms | 26.3 MiB | 12 |
| ACTOR | 22.2 ms | 26.8 ms | 34.9 ms | 25.9 MiB | 15 |

All 90 measured queries returned the expected answer. The run used
macOS arm64, headless Chrome 159, SWI-Prolog 11.0.4, Studio `89357bd`,
native `249b96a`, browser `40fde19` and packaging `0b37e6d`.
The [samples](samples.json) identify the package manifest by SHA-256.

Each profile ran in a fresh private loopback process with the managed
launcher options, the bundled Studio page and one authenticated client
in Portable mode. After three warmups, the browser timed 30 distinct
queries from submission until the expected answer and ready prompt were
observable on an animation frame. A half-second pause followed each
sample. The p95 is the 29th ordered observation. RSS and thread counts
were sampled after each answer. They exclude Chrome and may miss peaks
during computation. These are local observations without container CPU
or memory restrictions. They do not qualify the busy-hour targets.

## Release and workload checks

- **ISOBASE** should exercise the expected mix of short calls and paged
  results. Record concurrency, continuation cache use and request latency.
- **ISOTOPE** should include idle sessions, paging, reconnects and normal
  session closure. Verify session counts return to baseline.
- **ACTOR** should include long-lived WebSocket sessions, distributed
  messages and actor turnover. Track live and reserved slots separately.
  For endurance, retain the [F2 workload](../trinity-1.0/f2/README.md)
  of two peers, ten remote starts per second per peer, five exchanges
  each for eight hours. Require 576,000 completions, no failed batches
  or lost replies, baseline actor counts, no leftover monitors and at
  most 5 MiB growth per peer in mean RSS from hour two to hour eight.
  The historical run used a 1 GiB container. Rechecking its saved logs
  confirmed −0.998 and −0.485 MiB drift. It predates the new metrics.
- **Performance regression** retains the [F3 comparison](../trinity-1.0/rc2/RECHECK.md#f3).
  On a quiet matched host allow up to 10% higher median lifecycle and
  chain latency and 10% lower throughput at each of one, four and eight
  pairs against the agreed reference. Use equivalent builds and workloads.

Record the intended concurrent users, request mix, language and host
before running a deployment qualification. Check each deployed language
separately. The new package still requires representative multi-user,
CPU, disk, endurance and regression measurements before sign-off.

## Reproduce the local check

[Budgets](budgets.json) and [raw observations](samples.json) are separate.
From this directory use Python 3 to rescore the saved observations.
To collect new data use the [production build](../../../tools/production/README.md),
threaded SWI-Prolog 11.0.4, Chrome and Playwright. Pass a path to the
unpacked application. The runner creates fresh credentials and temporary
loopback nodes and stops on a failed answer.

```sh
python3 check.py
node interactive.cjs /path/to/trinity > /tmp/trinity-samples.json
python3 check.py /tmp/trinity-samples.json
```
