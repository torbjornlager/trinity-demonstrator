# Trinity 1.0 release checklist

**26 December 2026 · SWI-only · Trinity 1.0 published · F5 passed**

[Final distribution](verification/trinity-1.0/final/README.md) verified from [public downloads](https://github.com/torbjornlager/trinity-demonstrator/releases/tag/v1.0.0). The RC5 hashes are historical.

[RC5](verification/trinity-1.0/rc5/README.md) includes the new Statechart
template. Both browser engines passed the starter workflow on native and WASM nodes.

[RC4](verification/trinity-1.0/rc4/README.md) updates browser string display,
the manual, Help and the SWI logo. The full WASM rerun passed. See the
verification notes for intermittent failures on earlier runs.

[RC3](verification/trinity-1.0/rc3/README.md) includes the WORKBENCH settings change. Affected checks passed. The overnight job used RC2 with the same native payload.

[RC2](verification/trinity-1.0/rc2/README.md) passed repeat builds, archive verification, installation and restart checks, and the complete R6 comparison. See the [RC2 recheck](verification/trinity-1.0/rc2/RECHECK.md) for updated evidence. Earlier results apply to their recorded revisions.

**RC1 history · R1–R5, P1, F1, F3 and F4 passed.** The [Studio refresh](verification/trinity-1.0/studio-refresh/README.md)
pins Studio `e1088f0`, native `991332c` and browser `e6f7186`.
The [F1 review](verification/trinity-1.0/f1/README.md) covers private managed
ISOBASE, ISOTOPE and ACTOR. F2 and F5 passed. Publication did not deploy a service.

## Language review before publication

- [x] **R6 · Language contract** — [Recorded semantics](verification/trinity-1.0/r6/CONTRACT.md)
  and [comparison](verification/trinity-1.0/r6/recheck/README.md) completed on local
  development builds and repeated on RC2. All 335 cases agree across the three execution paths
  in each language. All 42 boundary checks passed. RC2 supersedes the RC1 inputs for the scheduled endurance run.

## Scope and decision rule

The proposed support target is local development, teaching and managed deployments
of Trinity Studio, the native Web Prolog node and the SWI-WASM browser node on
SWI-Prolog 11.0.4. Include actor behaviours, distribution, RPC, sessions, statecharts,
Discovery Hub, administration and shipped examples. Use Babel as an application test.
Exclude experimental server and supervisor inspection, other Prolog engines and new
language features. General public hosting of untrusted code needs a separate review
before making that support claim.

Use **blocked** for a reproduced failure in scope, **open** for missing evidence,
and **pass** only for the build and conditions actually tested. A check stays open
if a prerequisite prevents it from running. A known limitation can be documented
only if it leaves the supported workflows intact.

- **RC1** requires R1–R5 and P1 below, no unresolved blocker in scope and a recorded candidate manifest.
- **1.0** requires the same candidate to pass F1–F5 as well. If a binary, pin or
  configuration changes, identify and rerun affected checks. Record the decision
  and supporting evidence before tagging or publishing.

## Blocker history

| ID | Reproduction and impact | Closure evidence required |
| --- | --- | --- |
| B1 · Native dependency · Studio maintainer | [Studio's native pin](../dependencies/swi-prolog-node.json) selects `f3360d8`. A remotely spawned actor fails before replying because the expanded goal calls private `receive_dispatch/2`. Reproduced on a clean archive. | Pin [991332c](https://github.com/torbjornlager/swi-prolog-node/commit/991332c990d353aa5f4d4c4356da731f23ca3c06) or a verified successor. Rebuild through normal setup. Pass remote ping, guarded selection and timeout on the assembled candidate and confirm the running revision. Record the Studio commit and logs. |
| B2 · Browser source portability | Browser example 26 ships a private WASM receive dispatcher to a native node, which rejects the clause. Both browsers reproduced this with the pinned package. | Pin the corrected browser package, rebuild and pass the two-browser distributed test with five rounds and cleanup. |
| B3 · Studio example 12 | Studio disables the spawn command in Box Shop 2 because its datamodel is inside a state. | Ship the corrected XML in the rebuilt candidate. Verify red and small reach Respond in both browsers. |

**F5 packaging verified.** The [new production build](verification/trinity-1.0/f5/README.md)
uses Studio 1f4d2b8 with the updated Terminal icon, 24 supplemental notice
files and the same runtime bytes as the original RC1 endurance input. The source companion is
distributed separately. Final approval is recorded below.

**B2 and B3 closed on the rebuilt candidate.** See [R4 verification](verification/trinity-1.0/r4/README.md).

**B1 closed for R1 on 24 December.** Local Studio commit `51a1d36` changes
only the native pin relative to [the checklist base](https://github.com/torbjornlager/trinity-demonstrator/commit/e5df83cc8c8f35ac5429b16addf1a26e055f55ee).
Each of three clean assemblies passed all three round-trip cases and reported
the expected native revision over HTTP. The source and site archives matched
byte for byte. The candidate commit and rebuild bundle are held locally.
The previous Studio revision remains affected.
Uncommitted inspection work can stay in its own workspace. Exclude it by building
from committed sources. Historical timing differences, unfinished ports and optional
inspection features do not block this scope.

## RC1 acceptance

- [x] **R1 · Release maintainer · Reproducible inputs** — Close B1. Record Studio,
  native and WASM commits, both engine versions, package versions, manifest digest,
  target OS and build command. From clean trees, setup succeeds without local
  overrides. The resulting package contains no experimental inspection additions.
- [x] **R2 · Native maintainer · Actor and protocol tests** — Run the native
  and integration tiers below. Require successful exit, no unexpected skips or
  failures, and a passing historical-peer test. On separate processes, verify
  remote spawn, guarded receive, timeout, reply, monitor notification and cleanup.
- [x] **P1 · Release maintainer · Production packaging** — Build twice from R1
  and compare SHA-256 digests. Ship Babel separately and exclude historical
  development material from both archives. Minify authored JavaScript, retain
  licences and record compressed sizes. Verify both inventories after extraction,
  load Admin and Discovery Hub, run a Studio query and load Babel separately.
  See the [packaging record](verification/trinity-1.0/packaging.md).
- [x] **R3 · Browser maintainer · Browser package** — Build the pinned package
  from source. Verify the manifest, aliases and shared schema. Run the
  [package tests](https://github.com/torbjornlager/swi-wasm-node/blob/7fcfb38/README.md)
  and WASM tier. Confirm worker and main-thread sessions return version 110004,
  exchange messages with the native node and release actors on session close.
- [x] **R4 · Studio maintainer · User workflows** — Record supported browser
  versions and results. In each, open Studio from a fresh profile, run and page
  a query, switch nodes, stop a running query, reconnect and run another query.
  Discover a managed node, open it and execute a query. Run all examples labelled
  for SWI 1.0, including distributed actors and statecharts. Require expected
  answers and no unexpected errors. In the separate Babel demo, two clients join, share a door
  action and observe the same dog response, then disconnect cleanly.
  [R4 evidence](verification/trinity-1.0/r4/README.md) records both the original
  blockers and their resolution in the pinned production archives.
- [x] **R5 · Operator · Install and identify** — Install from the documented
  candidate artifacts on a clean target without developer directories. Start,
  restart and stop the managed service. Match the native `/version` response,
  browser engine query and package digests to R1. Confirm a fresh Studio session
  works after restart. Archive the manifest, instructions and smoke-test results.

## Final 1.0 acceptance

- [x] **F1 · Operator · Deployment boundary** — Document supported profiles,
  operator and user roles, peer trust, resource limits and network assumptions.
  Reconcile the [native security report](https://github.com/torbjornlager/swi-prolog-node/blob/991332c/docs/SECURITY_REPORT.md)
  with the [deployment manual](ADMIN-DEPLOYMENT-MANUAL.public.md). Record reviewer
  sign-off for each supported profile. Require passing origin, session ownership,
  access-policy and quota regression suites under the documented settings.
  Resolve or explicitly document any test timeout changes with repeatable evidence.
  [Evidence and profile approvals](verification/trinity-1.0/f1/README.md) recorded
  25 December. The macOS visitor retest passed at the original deadline.
- [x] **F2 · Runtime maintainer · Endurance** — Repeat the eight-hour workload
  from Appendix E on the candidate. Two nodes each start ten actors per second
  on the peer. Each actor answers five pings and exits. Require 576,000 completions,
  2,880,000 exchanges, no lost replies, crashes or leftover test actors or monitors.
  Sample RSS every 15 seconds. Before the run record the target's memory budget
  and acceptable post-warm-up drift. Compare hours 2 and 8 against that limit.
  Attach the raw series, graph and cleanup counts. A reduced or interrupted run
  remains partial evidence. The [RC2 plan](verification/trinity-1.0/rc2/f2-plan.json)
  covers 26 December 2026 from 01:00 to 09:00 CET. The [completed run](verification/trinity-1.0/f2/README.md)
  passed all criteria. All 84 native files matched RC5. Both peers returned
  to baseline with no monitors. RSS drift was −0.998 and −0.485 MiB.
- [x] **F3 · Runtime maintainer · Performance** — Repeat the Appendix E lifecycle,
  chain and 1/4/8-pair benchmarks on the same host as a reference build. Record
  samples and medians. Agree latency and throughput budgets before testing. Require
  results within budget and explain material deviations. The Mac measurements
  below are reference values, not universal thresholds.
  [F3 results and raw samples](verification/trinity-1.0/f3/README.md) passed the
  agreed 10% limits on 25 December. The report also records the shared
  slowdown relative to the book.
- [x] **F4 · Operator · Recovery** — In staging, install the candidate over the
  previous supported build, check application data and configuration, restore
  the previous artifacts and configuration, and repeat the R5 smoke test. Record
  elapsed recovery time, expected session loss and any manual steps. Verify that
  operators can identify the running build and find service errors in logs.
  [F4 rehearsal](verification/trinity-1.0/f4/README.md) passed on 25 December.
  Recovery through a browser query took 6.085 seconds on RC1 and
  [10.145 seconds on RC2](verification/trinity-1.0/rc2/f4-results.json).
- [x] **F5 · Release maintainer · Publication** — Align version metadata, engine
  requirements, [manual](../web/manual.html), installation guide, licence notices,
  migration notes, supported platforms and known limitations with the tested
  artifacts. Record the mapping from Trinity 1.0 to independently versioned
  packages. Verify downloadable artifacts against recorded checksums. Record
  approval, then tag and publish the reviewed revisions and verify published hashes.
  [F5 preparation](verification/trinity-1.0/f5/README.md) verified both local archives.
  [Notice inventory](verification/trinity-1.0/f5/NOTICE-REVIEW.md) and local packaging passed.
  [Approval](verification/trinity-1.0/final/approval.json) preceded [publication](https://github.com/torbjornlager/trinity-demonstrator/releases/tag/v1.0.0).
  [Public downloads and installation](verification/trinity-1.0/final/publication.json) passed.

## Evidence register

E1–E11 record the 24 December inputs. E12–E15 cover the 25 December refresh.

| Evidence | Result and applicability |
| --- | --- |
| E1 · Studio | [836e25e](https://github.com/torbjornlager/trinity-demonstrator/commit/836e25e47022c10e431ffb85901d07f660f1c3a6) pins native `f3360d830e67fe1ef4f35ed12c6c38a764148674` and [browser 0.2.3](../dependencies/swi-wasm-node.json). **Blocked** by B1. |
| E2 · Native A/B | On SWI-Prolog 11.0.4 for macOS, the same cross-node round trip exited 1 on `f3360d8` with `Unknown procedure: receive_dispatch/2` and 0 on `991332c990d353aa5f4d4c4356da731f23ca3c06`. Fresh Git archives, no startup file. Command below. |
| E3 · Native suites | [Fresh native test record](verification/trinity-1.0/native-2026-12-24.json). T0 passed all 139 numbered tests and T4 native passed all 1,225, including the guarded and timeout cases. Both processes exited 0 on the proposed native archive. T4 used the local Studio asset tree. An earlier separate-process guarded ping passed in development. See E9 for the assembled build. |
| E4 · Browser | The installed package at `7fcfb38e2c68b5fbcfb4b3d9b5fb76ec62f56599` passed `tools.pinned_browser.check` against the proposed native schema. Manifest SHA-256 `bde9cf19b679b017d312db84c8621ae908be6c55875ae74bb6d690499b327102`. [Engine release notes](STUDIO_RELEASE_2026_12_24.md). This checks package identity and compatibility only. |
| E5 · Timings | [Appendix E data and drivers](https://github.com/torbjornlager/boken/tree/0863bb3b1727f1791fcb261e29678c796abf9e7a/author/companions/benchmarks-2026-12-24). On the M3 iMac, 100 lifecycles fell from 65.683 to 46.026 ms and eight pairs from 249.699 to 68.786 ms. The latter is 1,000 round trips per pair. |
| E6 · Memory | [Earlier eight-hour run](https://github.com/torbjornlager/boken/tree/0863bb3b1727f1791fcb261e29678c796abf9e7a/author/companions/benchmarks-2026-12-24/overnight) completed all exchanges. It predates the mailbox and routing changes. The [new F2 run](verification/trinity-1.0/f2/README.md) passed. |
| E7 · HTTP | Origin tests passed in development. The HTTP visitor suite exceeded its default five-second client timeout and passed with an extended timeout. See [F1-HTTP](verification/trinity-1.0/r2/README.md#f1-http) for the candidate results and required retest. |
| E8 · Versioning | The [native pack](https://github.com/torbjornlager/swi-prolog-node/blob/991332c/pack.pl) declares 0.2.0 and its README cites 11.0.0 as verified. Record the intended support range and package mapping under F5. |
| E9 · R2 | [Native and protocol report](verification/trinity-1.0/r2/README.md). All 1,958 numbered native and integration tests passed, including the historical peer. Three process pairs verified remote cleanup. Linux passed the default standalone runner. The additional macOS HTTP visitor timeout was resolved in E13. |
| E10 · R3 | [Browser and WASM report](verification/trinity-1.0/r3/README.md). Both minified execution modes returned 110004, exchanged messages with the native node and released the actor on disposal. |
| E11 · R4 | [Rebuilt candidate and workflow results](verification/trinity-1.0/r4/verified-release.json). Reproducible archives, clean browser build, WASM tier, eight production browser suites and both R4 browser runs passed. |
| E12 · Studio refresh | [Candidate record](verification/trinity-1.0/studio-refresh/verified-release.json). Reproducible archives, source and minified browser checks, Studio workflows, Babel and clean restart. |
| E13 · F1 | [Deployment boundary](verification/trinity-1.0/f1/README.md). Private startup, native policy and quota tests, origin and ownership results, and profile decisions. |
| E14 · F3 | [Same-host medians](verification/trinity-1.0/f3/results.json). Both latency and all three throughput comparisons passed. |
| E15 · F4 | [Recovery timings and build identities](verification/trinity-1.0/f4/results.json). Restored Studio 2026.12.24 and verified restart. |

## Reproduction and sign-off

For E2, run this in each clean native revision. The test starts its own local nodes.

```sh
swipl -q -f none -s tests/tiers/t4_node.pl \
  -g 'run_tests(cross_node_lifecycle:cross_node_send_round_trip)' -t halt
```

For R1–R4, use clean sibling checkouts at the candidate pins and the
[setup prerequisites](../README.md). Run from the Studio repository.
Keep each command's exit status and log separately. Also run the native
repository's own test runner for standalone checks including HTTP and origins.

```sh
python3 tools/setup_swi.py --native-root ../swi-prolog-node --browser-root ../swi-wasm-node
./tools/test.sh LINT TEXT T0 T1_NATIVE T2 T3_NATIVE T4_NATIVE T5
./tools/test.sh T1_INTEGRATION T3_INTEGRATION T4_INTEGRATION
./tools/test.sh DEMONSTRATOR DISCOVERY WASM
```

For each check, append the candidate ID, date, tester, environment, exact command
or manual steps, expected and actual result, exit status, duration and a durable
link to a redacted report. Link any failure to an issue with an owner and retest.
Keep earlier results when superseding them.

| Decision | Candidate manifest | Evidence and open issues | Reviewer and date |
| --- | --- | --- | --- |
| RC1 · ready for review | [Refresh manifest](verification/trinity-1.0/studio-refresh/verified-release.json) | B1–B3 closed. R5 repeated. | Pending |
| F1 · private managed use | [Profile record](verification/trinity-1.0/f1/README.md) | All three approved | Project owner · 25 Dec 2026 |
| F3 · performance | [Comparison](verification/trinity-1.0/f3/README.md) | Five checks passed | Codex · 25 Dec 2026 |
| F4 · recovery | [Rollback](verification/trinity-1.0/f4/README.md) | Five checks passed | Codex · 25 Dec 2026 |
| R6 · development checks | [Language comparison](verification/trinity-1.0/r6/recheck/README.md) | Three discrepancies resolved | Codex · 25 Dec 2026 |
| RC2 · assembled | [Verification](verification/trinity-1.0/rc2/README.md) | Repeat builds, installation, restart and R6 passed | Pending |
| RC2 · recheck | [Report](verification/trinity-1.0/rc2/RECHECK.md) | R2–R4, F1, F3 and F4 repeated. Timing variations recorded. | Codex · 25 Dec 2026 |
| RC3 · assembled | [Verification](verification/trinity-1.0/rc3/README.md) | Repeat builds, WASM, Studio, profiles, restart and recovery passed | Pending |
| RC4 · assembled | [Verification](verification/trinity-1.0/rc4/README.md) | Repeat builds, language, Studio, WASM rerun, profiles, restart and recovery passed | Pending |
| RC5 · assembled | [Verification](verification/trinity-1.0/rc5/README.md) | Repeat builds, starter chart, profiles, restart and recovery passed | Pending |
| 1.0 · published | [Final manifest](verification/trinity-1.0/final/verified-release.json) | [Staging](verification/trinity-1.0/final/staging.json) and [public verification](verification/trinity-1.0/final/publication.json) passed | Project owner · 26 Dec 2026 |
