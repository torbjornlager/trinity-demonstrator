# SWI engine release, 20 December 2026

The shared build at `b715b7d` adds the three upstream fixes to the pinned
SWI-Prolog 11.0.3 archive. Both CI jobs and the production Dockerfile now
use the same recipe. The complete patch bytes and their digests are tracked
in `Deployment/swi-patches`; [the build guide](SWI_ENGINE_BUILD.md) explains
the installed provenance and verification commands.

## Integrated fixes

| Issue | Upstream revision | Change |
| --- | --- | --- |
| 1668 | `47959a7` | Reuse atom slots after promotion/collection |
| 1671 | `cbac036` | Update and collect deep clause indexes after retraction |
| 1673 | `b702ff9` | Free the generational GC root buffer on thread exit |

This is a clean build from the official source archive plus these vendored
patches. It has no dependency on the earlier experimental Docker images.
The version string remains 11.0.3, so use the installed manifest and library
checksum to identify the engine.

## Validation

[Pre-merge CI](https://github.com/torbjornlager/trinity-demonstrator/actions/runs/50648667873)
passed both native integration and WASM jobs on the patched engine. The
Linux arm64 candidate independently passed all five upstream CTest groups
(db, GC, thread, thread_wait and engines), the 2,000-thread minor-GC exercise,
127 actor tests, 20 PID/monitor tests, and the four-arena allocator check.
The isolated admin browser test also passed sampling, pause, recovery,
access denial, accessible charts and narrow-screen layout.

The exact candidate then completed a 600-second isolated, bidirectional
actor workload: two peers, five two-actor batches per second per peer.
All 12,000 actor lifecycles completed with zero failed batches, remaining
monitors, ordinary message drops or stale-address reassignments. All 1,200
immediate stale probes were dropped. This run does not cover probes delayed
beyond the ten-minute quarantine and does not establish a long-term memory
plateau. The earlier two-hour matched retention study remains the evidence
for the specific leak's measured memory effect.

## Deployment

N1, N2, N3, N4 and the separate admin service now run the same full candidate
image, pinned to native revision `186146c`. Each service was replaced
individually using its captured Compose configuration. The admin service
was the first canary. Existing commands, environment values, mounts,
network membership and resource/security settings were preserved; the
standard `MALLOC_ARENA_MAX=4` now also applies to the legacy admin service.

Every service passed health, readiness, metadata, exact served-admin-HTML,
manifest and actual installed-library checks. Each running SWI process was
confirmed to map the patched library. On this arm64 image its SHA-256 is:

`9dff65367f9fe00cf5a139686b25545007a5fabadff92cf288af4504ed473d62`

Caddy and N0 retained their original container IDs and images. Public routes
were not changed. Rollback images and complete private Compose snapshots
remain under `.trinity/engine-release-20261220`; the immutable rollback tags
are `trinity-rollback:before-engine-fixes-<node>-20261220` for `admin` and
`n1` through `n4`. Reapply the corresponding private rollback model with
project `deployment`, its single service and `--no-deps --no-build` to restore
that service. No rollback was needed in this engine rollout.

N4 had an open WebSocket session before replacement. Stateful sessions end
on container replacement; their browser tabs may need reconnecting.

## Deployed application checks

Local and cross-node actor spawning/monitoring passed in both directions
between N3 and N4. Examples 08 and 09 passed on each public Studio with both
native and WASM execution, including exact final facts and native inspection
events. The smoke check's obsolete completion-banner selector was repaired
to wait for the current **Return to editing** toolbar control, and
`STUDIO_ORIGIN` now selects a deployed node. The original assertions remain.
All five live admin pages passed chart, sampling, accessible-summary and
narrow-screen checks. This also completes the earlier deferred admin layout
rollout on N3/N4 and enables the current metrics page on the admin service.

The manuscript source and rebuilt PDF are merged into book main at
`de2e01a`, including upstream references, the shared-build explanation and
the limits of the retention evidence. The admin work can continue from this
verified engine baseline.

[Machine-readable acceptance results](verification/swi-engine-20261220/acceptance.json)
contain only provenance, test counters and image identifiers. Credentials,
private Compose models and unrelated staged deployment evidence were kept
outside the commits.
