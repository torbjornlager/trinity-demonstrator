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

## Local rehearsal on 17 December 2026

N3 and N4 still reported 11.0.0 and neither advertised native inspection. The candidate uses [SWI-Prolog stable 11.0.3](https://www.swi-prolog.org/download/stable), the latest maintenance release at the time of the check. The official Docker stable tag still resolved to 11.0.2. CI and both container recipes build the verified archive with `Deployment/build-swi.sh`. The browser engine stays separately pinned.

The isolated Linux ARM64 rehearsal used local archives of the pinned Git inputs in place of remote fetches. Browser tests passed on 11.0.0, after replacement with 11.0.3 and after restoring 11.0.0. Both images contain the WebSocket inspector. The candidate also passed three simultaneous client checks. The opted-in session received four closure snapshots. An ordinary session and a session with an explicit chart opt-out received none. The local service used the local Studio route and a loopback host port. No public registration, live volumes or production configuration were used.

| Local image | Docker image ID |
|---|---|
| trinity-inspection:baseline | 35bd85c4228b4355359bcb403a51988f4f3e407550b78e2048db3a4b21a617ea |
| trinity-inspection:candidate | a1b59ba8e9864121d0d775de20c2f66d1340734beb4c1a6d12594e9a7c9741be |

These images test engine replacement only. Production rollback requires the exact live image and configuration of each target. Repeat the rehearsal on the target architecture with the actual release recipe, including authenticated dependency fetches, the previous public runtime and the proposed Studio hosting configuration.

## Before requesting deployment approval

1. Require green CI on the exact candidate. Check the [native pin](../dependencies/swi-prolog-node.json) against [61d50fb](https://github.com/torbjornlager/swi-prolog-node/commit/61d50fb1f2c0b9ec1c5ee4b86c1039c1317da285). Keep that native object reachable after merging. If the pin changes, rebuild and rerun checks. WASM remains at ee77ff7.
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
