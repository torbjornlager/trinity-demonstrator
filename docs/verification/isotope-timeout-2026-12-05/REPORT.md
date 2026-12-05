# ISOTOPE timeout fix — live verification, 5 December 2026 (late evening)

**Deployed and verified.** N0–N4 and the local admin node run native
swi-prolog-node `3b46067`. Caddy serves N0–N6 a page that keeps a timed-out
ISOTOPE query running and forgets a session the node has ended. Every service was
switched on its own and passed all its gates. No rollback was needed. N5, N6
and N7 kept their containers, and N7 kept its own shell.

## What the release fixes

The bug was found by the sweep after the lineage/prompt release earlier the same
day. It was already in that day's earlier sweeps.

| Layer | Commit | Before | After |
|---|---|---|---|
| node | swi-prolog-node `3b46067` "Refuse an ISOTOPE call while the previous goal still runs" | An HTTP `timeout` ends only that wait: the goal keeps running, as it should. But a further `/toplevel_call` was queued in the toplevel's mailbox, ran after the earlier goal, and each later request got some other request's answer. After `repeat, fail`, Abort, `X = 1`, the answer was `X = 2`. | The call is refused at once with `permission_error(call, busy_isotope_session, Pid)` until the earlier goal has produced its final event. Unpolled events of a finished goal are discarded when the next call is admitted. DEVIATIONS row dated 5 December. |
| page | trinity-demonstrator `a1bc707` "Keep an ISOTOPE query running after a request timeout" | On `timeout` the page printed "Timeout exceeded" and went idle, so Abort did nothing. Every later call in that session timed out, including the whole ISOTOPE API tutorial after the profile tutorial's loop step. | The query stays active. The Logger says once that it is still running, and the page polls again. Abort sends `/toplevel_abort`. |
| page | trinity-demonstrator `fbf975b` "Forget an ISOTOPE session the node has ended" | Found while gating this release. On N2 the per-visitor CPU allowance (`principal_cpu_seconds` 30 per 60 s window) ends a looping session after about 40 s with a `down` event. The page printed "Unexpected response from node." and kept the dead pid, so the next query failed with `session_lost`. | A `down`, or an error with code `session_lost`, ends the query with a plain message and forgets the session. The next query starts a new one with the current program. The two ISOTOPE tutorials now say that either the time limit or the CPU allowance may end a loop. |

ECLiPSe (N7) already refuses a call to a busy session. Trealla (N5) has the same
queued-call bug, which is not fixed here (see open items).

## Sources

| Repository | Revision | Notes |
|---|---|---|
| swi-prolog-node | `3b46067f03689858f20e9de0b2ce28144d8213c8` | branch `isotope-http-timeout`, on `main` `f688932` |
| swi-wasm-node | `ca47dc473f66d6fc0c1263a9f7dfd7ead59767c8` | branch `isotope-http-timeout`: schema provenance sync only; the schema bytes are unchanged (`968c0cc1…`) |
| trinity-demonstrator | `fbf975bb092adfe3abd7db5314f7d75356752859` | branch `isotope-timeout-20261205`: `main` `afd817e`, then `a1bc707` (from `fd4d3f1`), the pins `b3dddf5`, and `fbf975b` (from `207127b`) |
| SWI-Prolog | 11.0.0 | The engine tree in every candidate is byte-identical to its base image's. |

Browser package manifest sha256: `4dca64c86383c29a02fb36bc5d92cfea09f92917792448c35244961774554a15`.

## Qualification

| Suite | Result |
|---|---|
| Native, SWI 11.0.0, `3b46067` | All tiers pass. T4_NATIVE 1136 → 1139: three new tests for the busy refusal, discarding unpolled events, and Abort clearing the busy state. They fail on `f688932`. LINT 631 edges. |
| Demonstrator consumer (`b3dddf5`) | `setup_swi.py` passes. LINT, DEMONSTRATOR, DISCOVERY, SERVICE_TEXT, LINDA, MODEL, MODEL_SXML and JEV all pass. |
| Demonstrator after `fbf975b` | LINT and DEMONSTRATOR pass. `tests/wasm/ui_isotope_timeout.cjs` passes; its timeout, `down` and `session_lost` cases fail without the page changes. |
| Gate (`isotope_gate.cjs`) | `http`, run against the node: spawn, `repeat, fail` until `timeout`, call `X = 2` (must be refused as busy within 2 s), Abort, `X = 1` (must answer `X = 1`). `ui`, run in the real page: `repeat, fail.` past two timeouts (the query must stay active with no "Timeout exceeded"), Abort ("Computation aborted."), then `X = 1.` |

The page was checked against the old live N2 with the candidate injected in a
test browser only. That showed the page is safe to release before the nodes,
and it surfaced the `down` handling above. The first `ui` gate also had a bug: it
waited on the terminal's `exec` promise, which resolves only when the query
ends, so it read the state after N2 had already ended the session. It was fixed
before any live change.

## Candidate images

| Unit | Base (predecessor) | Candidate |
|---|---|---|
| N1, N3, N4 | `4ae123e6` | `df83e4839cad2a730e5a059619ff748e851178a49ac1da88d2f8eaaadcff8651` |
| N2 | `4cffa1b7` | `a6f2b88a66686e5055952ef1db71e32db56faf0fafcc9c98b66f4fb323b97589` |
| admin | `ac24a35e` | `89bc294582eddfe4778ff1b805eb5b1b39998a5baa76a72674118fd9d3b98c87` |
| N0 | `04f8d801` | `6b0fdc3b7e746028c61b18bd529ec7c794075bfd7b806aeb8374eb6af7424954` |

## Rehearsal (19:31–19:39 UTC)

The rehearsal used the same procedure as the two earlier releases that day: an isolated clone per
service, gates recorded on the predecessor, a full switch and back, and a second
switch with an injected failure that must roll back automatically with the volume
marker intact. All six services passed.

| Service | `http` on predecessor | `http` on candidate | race (regression guard for `f688932`) |
|---|---|---|---|
| N4 | fails: the second call times out; `X = 1` answers `X = 2` | passes | 0 of 20 refused |
| N3 | fails, as N4 | passes | 0 of 20 refused |
| N2 | fails, as N4 | passes | — |

## Live changes, in order

| UTC | Unit | Container | Gates |
|---|---|---|---|
| 19:40:18 | Caddy pages N0–N6 | `56591dbdf62b` (not recreated) | `ui` on N2 passes; prompt check on N2–N5 passes |
| 19:41 | admin | `2a49b59758a0` | health, `/node_info`, configuration preserved |
| 19:41 | N4 | `8e0338ab841a` | probes match the baseline; §7 5/5; `http`; race 0 of 20 |
| 19:42 | N3 | `dce39df71a2f` | probes match; §7 7/7; `http`; race 0 of 20 |
| 19:44 | N1 | `85a7cc91b020` | probes match |
| 19:44 | N2 | `ff9284acdbfa` | probes match; ISOTOPE `read/1`; `http` (busy refusal in 43 ms) |
| 19:44 | N0 | `1c749c435c7e` | probes match |

The page went first because it is safe with the old nodes, and the gate showed
that. Every node switch checked that environment, command, entrypoint, user,
mounts, addresses and host settings were preserved, and that Caddy, N5, N5
admission, N6 and N7 kept their container IDs.

### Edge release

- The new root `/srv/trinity/isotope-timeout-20261205` is a `cp -a` of
  `prompt-ref-20261205`. Of its 524 files, only the seven `demonstrator.html`
  files differ. The page change was applied as one patch to each live page.
- In the Caddyfile, exactly 8 `root` lines were repointed. It was validated in a
  throwaway container and in place, then reloaded gracefully.

| Node | Page |
|---|---|
| N0–N4 | `ed6abd46a1dc…` |
| N5 | `ad1fcbbc8250…`, byte-identical to `fbf975b:web/demonstrator.html` |
| N6 | `e6be116e8309…`, keeps its host line |
| N7 | `1385cd06…`, unchanged |

The ISOTOPE tutorials are not edge files. N2–N4 serve them from the node image,
and N5 proxies them to N3. After the switches, all four serve the `fbf975b`
versions.

## Verification after the release

| Check | Result |
|---|---|
| `isotope_gate.cjs ui,http` on N2 | both pass |
| Site checks N0–N7 | as before; the hub directory lists N0–N7 |
| Full UI sweep, compared row by row with the sweep after the lineage/prompt release | **N2:** the whole ISOTOPE API tutorial now works (append paging, assert then read, output lab, prompt lab). Both loop steps keep running until Abort ends them with "Computation aborted.". **N0, N1, N3–N6:** identical. **N7:** example 09 (`alarm.pl`) failed once and passes on a rerun. N7 was not touched, and every N7 public engine starts its own container. |

## Rollback

- **Nodes:** `.trinity/isotope-timeout-release-20261205/swi/deploy_swi.py`
  (sha256 `11691500…`).
  - `--check` shows the selection.
  - `--rollback <service>` restores that service's predecessor (`ac24a35e`,
    `4ae123e6`, `4cffa1b7`, `04f8d801`).
- **Pages:** see `.trinity/isotope-timeout-edge-20261205/RELEASE.md`. It
  restores the predecessor Caddyfile (sha256 `33907be4…`) and reloads.
- **Rolling back either part alone:** the old page with the new nodes works, but
  after a timeout it gives up on the query, and the next query is refused as busy
  until the loop ends.

## Open items

- Trealla (N5) queues a call to a busy session in the same way. It also reports
  the timeout as `error(timeout)`, not as a `timeout` event.
- Two smaller ISOTOPE gaps remain:
  - a new call while more answers are pending is still held until Stop, but the
    API tutorial says it replaces the pending search;
  - `/toplevel_next` is not yet refused while busy.
- The live N0–N4 and N6 pages are still `0886105` plus today's two patches,
  behind `main`'s page.
