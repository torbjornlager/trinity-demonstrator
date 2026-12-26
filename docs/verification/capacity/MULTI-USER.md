# Multi-user Studio baseline

**All 1,560 measured tasks completed with the expected answers.** The
18 trials covered 1, 4 and 8 simultaneous users on each of three profiles
in two passes. Every trial stayed within the single-user reference of
250 ms p95 and one second maximum. Each measured phase lasted about
10–11 seconds. The observation establishes an interactive baseline at
these loads. It does not establish a safe maximum or replace a busy-hour
or endurance qualification.

![Latency, throughput and native memory at each load](multi.svg)

### Eight-user baseline

The following values pool 320 measured tasks per profile. CPU is expressed
as fractions of one core. Throughput includes user pauses.

| Profile | Median | p95 | Slowest | Tasks/s | Peak RSS | Mean CPU | Peak threads |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| ISOBASE | 25.6 ms | 46.1 ms | 247.3 ms | 14.72 | 43.0 MiB | 0.117 | 59 |
| ISOTOPE | 20.4 ms | 38.4 ms | 44.1 ms | 15.02 | 44.8 MiB | 0.067 | 69 |
| ACTOR | 12.9 ms | 22.0 ms | 36.3 ms | 15.19 | 51.6 MiB | 0.062 | 93 |

- **ISOBASE** had four slower tasks in the [second eight-user pass](multi/isobase-8-2.json).
  They began within 114 ms of each other and took 186.5–247.3 ms.
  The cause was not measured. The two pass p95 values were 45.3 and 47.7 ms.
- **ISOTOPE** held one additional live actor per user 800 ms after
  closing all the browser contexts in both passes at every load.
  See the separate observation below.
- **ACTOR** had the highest sampled RSS and thread count. Its response
  times include a different fourth task from the HTTP profiles. The
  sampled live actor count returned to its pre-client value after close
  in both ACTOR and ISOBASE at every load.

The nearly proportional throughput increase reflects more users with
similar pauses. Lower measured p95 at higher user counts is not evidence
that the server speeds up as users join. Retain the current defaults.
Before sizing a larger deployment, repeat with real network latency,
container budgets, representative programs and longer sessions.

### ISOTOPE after closing Studio

A [separate four-user check](idle.json) used a 12-second idle timer
instead of the default 300 seconds. It measured four warmups and four
additional tasks per user, then sampled for 16 more seconds after the
initial post-close reading. The native process had one live actor
before clients connected and five at the initial post-close reading.
It returned to one by 11.1 seconds after that reading. The native
session listing still returned four entries at the final sample.
The listing counts registered sessions separately from live actor
threads. This does not establish a memory leak or a continuing charge
against a user's quota. Check retirement of session records before using
the listing alone to estimate active work.

## Workload and timing

This is a short, paced classroom exercise on a trusted workstation.
A user means one authenticated principal in a separate Chrome context
with its own Studio page. All users in a group share one private node.
The contexts share a headless browser process. No requests go to a
deployed service.

Each trial uses a fresh SWI process. All clients open Studio, verify the
announced transport and complete four warmup tasks. The measured phase
begins when every client is ready. Initial starts are staggered over
400 ms. After each completion, that user waits 350–650 ms before
submitting another task. This models rapid practice with prepared queries.
It excludes human typing, initial page load, sign-in and cold program
loading. A slower response delays that user's next request.

| Profile | Half of tasks | One quarter | Remaining quarter |
| --- | --- | --- | --- |
| ISOBASE | Arithmetic | Generate and count 100 integers | Retrieve two answers from a stateless HTTP query using Next |
| ISOTOPE | Arithmetic | Same list task | Retrieve two answers through a persistent HTTP session |
| ACTOR | Arithmetic | Same list task | Spawn a monitored local child, receive its message and wait for its termination notification over a WebSocket session |

Each user completes five cycles of four tasks. The runner verifies the
expected output in the visible terminal. It waits for the prompt to
accept another query. A two-answer task counts once, including Next.
The first pass runs 1, 4 and 8 users in ascending order, with ISOBASE
first at each size. The second reverses both orders. The two-user pilot
and the separate cleanup check are excluded.

The browser clock runs from query submission to the frame observing
completion. The reported p95 is the nearest-rank 95th percentile of
pooled task times. At one user there are only 40 observations per
profile, so small differences have limited meaning. The CSV also shows
the first-answer p95, each pass separately, the slowest user's per-trial
p95, and the p95 for the profile-specific task. Different workloads and
browser scheduling make this unsuitable for ranking protocol speed.

Throughput divides all completed tasks by combined measured phase time,
including stagger and pauses. Native RSS, threads and live actors are
sampled approximately once per second, including a final sample after
the last task. CPU cores are process CPU seconds divided by elapsed time
between samples, including sampling overhead and up to one second of
quiet time at the end. Peaks may miss short-lived actors. Chrome and
the driver are outside the native measurements.

## Build and reproduction

The runner uses the Observer-free [production inputs](../../../tools/production/README.md)
at Studio `89357bd`, native `249b96a`, browser `40fde19` and packaging
`0b37e6d`. The host was an Apple M3 with 8 logical CPUs and 16 GiB RAM,
macOS arm64, threaded SWI-Prolog 11.0.4 and Chrome 159.0.8154.113.
The package manifest matches the [single-user check](samples.json).
The fixture uses the packaged Studio handler and managed startup
resolver with private authentication and Portable Web Prolog. Each
principal gets only the execute grant. Default limits apply, including
three concurrent calls per principal. All traffic stays on loopback.
The process runs without container CPU or memory quotas.

From this directory, with Playwright, Chrome, Node.js, Python 3 and
SWI-Prolog installed, use a fresh output directory for each run.

```sh
ROOT=/path/to/unpacked/trinity
OUT=$(mktemp -d)
node multi.cjs "$ROOT" "$OUT" --pilot
node multi.cjs "$ROOT" "$OUT"
python3 check_multi.py "$OUT" > "$OUT/summary.csv"
node multi.cjs "$ROOT" "$OUT" --idle
```

[Rescore](check_multi.py) the [saved trials](multi/) with
`python3 check_multi.py`. [The chart](multi.svg) is generated by
`python3 plot_multi.py` from [multi.csv](multi.csv). A trial stops on
a missing result, wrong transport or browser error. Each JSON row holds
user index, send offset in ms, task type, first-answer ms and completion
ms. Sample arrays hold the driver clock in ms, RSS bytes, thread count,
process CPU seconds, live actors, pending spawns and cached continuations.
The cleanup fixture adds the registered ISOTOPE session count. Credentials
and program output are excluded from the saved data.

### ISOTOPE after a client leaves

Run `python3 isotope_cleanup.py "$ROOT"` against the same unpacked build.
The [diagnostic](isotope_cleanup.py) uses a disposable private loopback
node with a two-second idle limit. It samples raw capacity charges before
reading Admin, since reading usage can sweep stale entries.

In the [recorded run](isotope_cleanup.json), three successive pairs of
HTTP sessions expired without polling. Each time, live actors returned
to one (the baseline) and session charges fell to zero. Admin still
listed 2, 4 and then 6 sessions. At 14 seconds all six retained a queue
with a down event, an owner record and a loaded-text record. Polling one
session removed exactly one of each. Polling the other five returned all
measured counters to baseline. These counts do not measure retained bytes.

In native revision 249b96a, node_session.pl releases capacity in
`actors:hook_stop/1` but leaves full cleanup to `session_message_event/3`
when the client consumes the down event. The existing idle test polls
explicitly. No expiry for the unconsumed queue was found. A regression
test should also cover a client that never returns, while preserving
delivery to a delayed poll and an already waiting poll.

### Cleanup fix and repeat measurements

The native stop hook now retires the queue and per-session state on
exit. The existing bounded retirement table stores the reason for one
poll by the former owner. Delivery expires after one hour. Retirements
prune old records and trim the table above 10,000 entries. The poll
itself checks age even if no further retirements occur.

The [same six-session exercise](cleanup/isotope_cleanup.json) now
returns to baseline after each pair, before polling. All six delayed
polls still received down. The [four-browser run](cleanup/idle.json)
went from five live actors and four listed sessions after closing tabs
to one actor and zero sessions at the final sample.

The repeat used a copy of the original unpacked package with only
native node.pl and node_session.pl replaced from the clean checkout
plus the cleanup patch (native revision `4f04b69`). The manifest file hashes were updated locally.
The Observer was excluded. Some first-pass trials overlapped native
tests. Treat small timing differences as noise.

All 1,560 transactions met the latency reference. At eight users,
ISOTOPE delivered 15.02 transactions/s in both runs. Completion p95
changed from 38.4 to 38.7 ms. See [all loads](cleanup/multi.csv)
and [raw trials](cleanup/multi/). Recalculate with
`python3 check_multi.py cleanup/multi`. The diagnostic now asserts
baseline counters before any final poll.
