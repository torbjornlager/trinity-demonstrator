# Public rollout plan for native statechart inspection

Prepared 16 December 2026. **Pending approval. No public changes made.**

Start with N4. It has the same SWI ACTOR profile as N3, which hosts the statechart demonstrator. Keeping N3 on its current runtime during the first release preserves that service and gives us a comparison node. The two nodes exchange messages, so check both directions before proceeding.

## Scope from public metadata

Read-only checks of the eight public `/node_info` responses on 16 December gave the following results. Recheck them before scheduling work. Tutorial listings indicate intended support. Confirm the live statechart family policy with the operator before including a target.

| Nodes | Observed profile and engine | Decision |
|---|---|---|
| [N4](https://n4.elfenbenstornet.se/node_info) | SWI-Prolog 11.0.0 ACTOR, statecharts listed | First candidate |
| [N3](https://n3.elfenbenstornet.se/node_info) | SWI-Prolog 11.0.0 ACTOR, statecharts listed | Second candidate after N4 passes |
| N0, N1, N2 | SWI-Prolog RELATION, ISOBASE, ISOTOPE respectively | Exclude. Preserve the N0 Hub override and existing profile limits |
| N5, N7 | Trealla and ECLiPSe ACTOR respectively | Exclude. Different runtimes, no statechart listing |
| N6 | GNU Prolog ISOBASE | Exclude |

Neither candidate advertised `statechart_inspection`. Both returned 404 for public `/studio` and `/readyz`. Use container readiness internally and the public node metadata plus WebSocket checks externally. A runtime upgrade alone will not publish Studio.

## Before requesting deployment approval

1. Require green CI on the exact candidate. The tested Studio code is [1cbd9d6](https://github.com/torbjornlager/trinity-demonstrator/commit/1cbd9d61e0ee00f9656670f64c9de4501182b42b). Its native pin is [bc23fc2](https://github.com/torbjornlager/swi-prolog-node/commit/bc23fc2c645bd95ecb410cc6a8f4f7d6761c075d). Keep that native object reachable after merging. If the pin changes, rebuild and rerun checks. WASM remains at ee77ff7.
2. Record each running service's exact image digest, platform, resolved Compose inputs and overrides, volumes, limits, authentication, sandbox, permitted origins, current connections, error rates and restart count privately. Preserve a runnable rollback image per node. Confirm that the proposed change affects only the named service. Never recreate the stack or reuse the N0 release image.
3. Build from a clean checkout using the active node build recipe and pinned dependencies. Validate with `python3 tools/setup_swi.py --validate`. Rehearse upgrade and rollback on isolated copies with fresh volumes and no public registration or peering. Compare the candidate configuration with each live baseline. Reject unintended changes.
4. Run the native statechart and profile tests. With local Studio on the candidate and Chrome and Playwright installed, run `STUDIO_PORT=<port> node tools/test-studio-datamodel.cjs`. Verify old Studio with the candidate and new Studio with the old runtime. Check simultaneous sessions, explicit opt-out, trace suppression and large datamodels. Compare memory, latency and trace volume with baseline. Full snapshots have no clause cap.
5. Prepare a private Studio preview from the same commit using `tools/package_demonstrator.py` with the target HTTPS node URL and an already permitted origin. Verify the served assets, credentials policy and WebSocket origin. If no approved origin is available, stop and resolve hosting separately. Public Studio publication needs its own approval.
6. Obtain explicit approval naming the target, image digest, maintenance window, session drain and rollback. Warn users that recreation ends remaining actors and sessions. Stop if the baseline changes or active sessions cannot be drained as agreed.

## Per-node procedure after approval

1. Drain the target, replace only that service using its reviewed configuration and immutable image, then check internal readiness, restart count, public TLS, discovery registration and unchanged peers.
2. Confirm `/node_info` still reports ACTOR and now returns `statechart_inspection: true`. From the preview verify the negotiated flag on `toplevel_spawn`, direct `statechart_trace` WebSocket frames, matching chart PIDs and no HTTP inspection requests. Confirm ordinary clients still receive ordinary traces and HTTP ISOTOPE still rejects chart spawning.
3. Run 08 from the Queries menu. Expect four snapshots growing from three to six facts including p(a,c), p(b,d) and p(a,d). Run 09, verify an empty note, then send `$Pid ! integers([25,10,15,30]).` Expect nine snapshots, four copies of int(5) and terminal output 5. Confirm final notes persist through termination, inspection events stay out of the ordinary logger and Return to editing clears the run. Repeat both in SWI-WASM.
4. Exercise an approved harmless N3–N4 message exchange in both directions. Observe health, error rates, latency, memory, disconnects and discovery for at least 15 minutes under representative traffic. Record results. Require a separate go decision before N3 and repeat every check there.

## Stop and rollback

Stop on failed readiness, unexpected permission changes, cross-session data, incorrect or missing snapshots, broken messaging, repeated restarts or sustained regression against baseline. Pause further rollout. Restore the affected service's recorded image and configuration with the same volumes. Verify its prior metadata, ordinary chart execution, discovery and messaging. Confirm new Studio falls back to ordinary traces. Roll back any separately released Studio assets independently. Preserve evidence and obtain a new decision before retrying.
