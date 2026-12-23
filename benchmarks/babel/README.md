# Babel multiplayer benchmark

Run from this directory on a machine with Node 22+, Docker Desktop with Linux cgroup v2 and the Babel server image. Each run creates a fresh container bound only to a random loopback port. It never uses the public service. The client supplies the browser origin required by Babel. Run sequentially to avoid competing for resources.

```sh
node run.cjs trinity-babel-together:6 > run1.jsonl
node run.cjs trinity-babel-together:6 > run2.jsonl
node run.cjs trinity-babel-together:6 hold > hold.jsonl
node report.cjs run1.jsonl run2.jsonl > baseline.html
```

For comparisons, substitute the candidate's image tag and save results in separate files. The first JSON line records the image ID, Node version, UTC start time and idle usage. The recorded baseline used an Apple M3, Docker Desktop engine 29.9.3, Node 22.23.4 and SWI-Prolog 11.0.3 for aarch64-linux. Server limits match deployment at one CPU, 256 MiB memory and 320 tasks.

## Workload

The ramp keeps existing players connected while filling groups of four with independent invitations. Each player walks a circular path in the same room and sends pose deltas on a staggered 100 ms schedule, independently of replies. Each step has 2.2 seconds to settle followed by 10 seconds of measurement. Hold mode uses six consecutive windows at 64 players, with ongoing movement between windows. Its readings separate elapsed time from new connections. The timer may send a few more or fewer updates at window boundaries.

The client checks the count of peers, room and absence of self in each measured snapshot. Latency uses the sender's monotonic clock from WebSocket send to the corresponding ordered response, excluding JSON processing on receipt. Percentiles use nearest ranks. The generator's p99 scheduling delay is sendLag99 in ms. Replies per second counts only responses to measured sends received within the window. Received totals also allow up to 2.5 seconds to drain late replies.

CPU is container CPU time divided by wall time, as a percentage of one core. MiB is cgroup memory.current sampled at the end of each window, including kernel charges. Tasks is pids.current, including a persistent measurement shell. Anonymous memory was added for the second sweep and swap for the hold test. These are endpoint samples, not peaks. The Node generator runs outside the server container.

These tests exclude TLS, the public proxy, internet latency, voice, shared rides and browser rendering. Another player may wait for its own next poll to observe a change. This workload measures the current server end to end on loopback. It cannot isolate actor overhead or establish maximum sustained capacity.

## Findings for v6

Both sweeps reached 96 players. All 68,198 measured sends received replies. At the final step the two runs reached 960 replies/s, 31.1–31.8% CPU and over 255 MiB. The results are sensitive to elapsed time. At 64 fixed players the six samples went from 82.4 MiB to 255.9 MiB plus 214.8 MiB swap while task count stayed at 154. The fifth window had 65 replies above 100 ms and p99 of 100.638 ms. All 38,400 measured updates in the hold test received replies. Profile memory retention before using short ramps to size deployments. The cause of growth remains open.

## 15-minute endurance test

[Chart and table](fifo-15m.html) · [Container and response data](fifo-15m.jsonl) · [Stack telemetry](fifo-15m-stacks.log)

Run `bash endurance.sh` here to replace the measurements and report. This uses the locally cached image ID in fifo-soak.jsonl and adds a read-only Prolog sampler. To regenerate just the report, use `node endurance-report.cjs`. Unlike the stepped benchmarks, endurance mode has one initial warmup and 90 contiguous 10-second windows with the same 64 connections. The sampler thread is excluded from stack totals. It records wall time, running thread count, clause count, aggregate allocated bytes for local, global and trail stacks, their respective bytes in use, and summed stack collection counts. No collections were forced. Samples are paired to their nearest 10-second endpoint. The 256 MiB cgroup limit includes the sampler.

Memory at 5, 10 and 15 minutes was 115.4, 122.9 and 125.1 MiB. The least-squares slopes fitted separately to the three five-minute blocks were +11.79, +1.95 and +0.28 MiB/minute. The last three minutes ranged from 124.19 to 125.13 MiB. This is consistent with approaching a plateau, with small residual growth. No swap was observed. It does not establish a permanent bound.
