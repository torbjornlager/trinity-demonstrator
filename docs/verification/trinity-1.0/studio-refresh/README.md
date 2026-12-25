# Studio refresh · 25 December 2026

Codex tested the [pinned production build](../../../../tools/production/README.md)
at tooling revision `fb26b26`. The [release record](verified-release.json)
identifies the artifacts and the files changed since the R4 build.
Both builds used Studio `e1088f0`, native `991332c` (0.2.0), browser
`e6f7186` (0.2.4) and SWI-Prolog 11.0.4. The test host was macOS arm64
with Node 22.23.4. The clean installation used Debian 12 arm64.

## What changed

The two builds produced identical SHA-256 digests for each archive.
All 320 Trinity files and 97 Babel files matched their extracted manifests.
Compared with the previous release candidate, five Studio assets and the
comments of 26 examples changed. Prolog code and example queries were
compared independently of comment lines. No Babel payload file changed.
The Babel archive has a new digest because its manifest identifies Studio.
The native and browser commits and standalone browser manifest are unchanged.
The earlier [native integration](../r2/README.md) and [standalone browser
results](../r4/verified-release.json) remain applicable.

## Studio and installation results

* The packaging smoke test opened Admin, Discovery Hub and Studio with
  HTTP 200, returned 42 and loaded the separate Babel scene.
* Chrome 159 and Playwright WebKit 27.2 on desktop passed the [R4 workflows](../r4/README.md).
  That includes both Hub nodes, Abort, reconnect, 34 catalogue cases and
  distributed example 26 in each engine. Both main and worker probes
  reported 110004, returned pong(42) and released the actor. Two Babel
  clients saw the same door and dog activity and disconnected.
* [Focused controls check](controls.cjs) passed on both engines. It measured
  70 and 65 columns respectively in the Prolog and chart editors, checked
  automatic fitting from 1,024 to 1,800 pixels, manual zoom retention,
  toolbar visibility, chart halting, unlocked editing and clearing the
  marker on final or ordinary state selection, save attempt or edit.
  The save test cancels the file picker. It checks intent, not disk writes.
* [R5](../r5/README.md) repeated with the new archive and the same base
  runtime image. All 320 checksums matched in the container. A fresh
  SWI-WASM session returned 42 before restart and 54 after. Both stops
  drained. The final exit code was 0 and there were no mounts.
* See [F1](../f1/README.md) for private startup checks on all three
  profiles and the native Linux and macOS results.

## Repeating the checks

Build twice with the linked production recipe. Set TRINITY_ROOT to the
extracted trinity directory and follow the [browser recipe](../r3/README.md)
with TEST_TIER_TIMEOUT_SECONDS=900. Use the same R4 workflow harness and
the browser dependencies documented there. This run used local ports
3063 and 3064 for alpha and beta because a preview occupied the default
ports. Substitute these two ports in local_web.pl and scratch copies of
flow.cjs and catalogue.cjs, or use the documented defaults on a clean host.

For the additional controls run, start the extracted managed node with
the environment from [R5](../r5/start.sh), using the same port for
WP_PORT, WP_PUBLIC_URL and WP_LOCAL_WEB_HUB. From this directory run

```sh
node controls.cjs chrome http://localhost:36501
node controls.cjs webkit http://localhost:36501
```

The operator verification reuses the [R5 smoke script](../r5/smoke.cjs).
Use this build's manifest for the comparison.

## Retest history

An early draft modified the vendored renderer and failed Studio's
provenance test. The upstream file was restored. The Studio component
now controls fitting. WebKit also reported a ResizeObserver loop during
a two-tab test. Deferring the width write to the next animation frame
resolved it on the repeated run. An early fixed-delay assertion observed
Chrome during layout. The controls check now waits for the geometry
it actually verifies.

Two time limits were reached while suites ran concurrently. Worker
receive-controls case RG-008 reported a browser-close deadline and the
Studio WASM tier reported a child process timeout in
`compatibility_supervisor_startup_cleanup`. The same artifacts passed
all eight minified suites (113.252 s) and the entire Studio WASM tier
(202.783 s) when run sequentially. Both commands exited 0 with unchanged
deadlines. This result leaves the cause under concurrent load unconfirmed.

The additional Chrome run selected `chartToolbar` and `auditRegressions`
from `tests/wasm/studio_terminal_browser.cjs` with the extracted web
directory and local managed target on 36511. All 24 checks passed, exit 0.
The test now checks the terminal's 4 px gap and the other toolbars' 5 px
gap separately. It inserts and undoes a long XML comment to test horizontal
scrolling, since the example fits at 65 columns. It verifies Clear is hidden
at the narrower size, widens the pane, then checks draft preservation.
These harness changes do not enter either production archive.
