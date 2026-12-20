# Admin Runtime release, 20 December 2026

The approved UI at `a241a11` is merged into main and deployed on N1–N4 and
the separate admin service. It uses Studio's shared palette, font families,
appearance preferences and control styling, with interactive metric history.
The [UI guide](ADMIN_RUNTIME_STUDIO.md) describes the layout and interactions.

## Checks before integration

[CI run 50655642674](https://github.com/torbjornlager/trinity-demonstrator/actions/runs/50655642674)
passed both native integration and WASM jobs on the approved commit. The
Studio shell/provenance and local proxy checks passed. The exact release
image independently passed the Admin browser suite: sampling, pause/manual
refresh, expiry, failure/recovery, access denial, history windows, counter
deltas, keyboard/pointer inspection, focus/action stability, gaps and missing
values, clear history, restart/clock resets, theme persistence/system changes,
Studio palette parity and narrow-screen bounds.

## Service rollout

The release image adds only the six changed HTML/CSS/JavaScript files to the
previous verified engine image. The base layers are unchanged. Each service
was replaced individually, admin first as the canary, using its captured
Compose model and an immutable candidate image. Commands, environment,
mounts, networks and resource/security settings were preserved.

All five passed readiness, health, profile/capability metadata, exact served
HTML/vendor assets and startup configuration checks. Native revision
`186146c` and all three upstream engine fixes were retained. Actual library
checksums matched the pre-deployment manifests, and each live SWI process
was verified to map the patched library. No engine was rebuilt for this UI
release.

N4 had an open WebSocket session before replacement. Stateful sessions end
on container replacement; browser tabs may need reconnecting. Reload an
existing Admin tab to load the new UI.

## Public Studio assets

N1–N4's separately served Studio bundles now also load the shared palette.
Each bundle changes only its stylesheet link and `wp-studio.css`, and adds
`studio-theme.css`. The manifest records the parent manifest digest and the
`a241a11` overlay. Host settings, browser/runtime schema assets and all other
bundle files were preserved. All 848 staged files were checksummed before
activation, using the gateway's BusyBox-compatible checksum command.

The gateway configuration was validated and compared structurally with its
live predecessor: only the four static Studio roots changed. Caddy was
reloaded, not recreated. Caddy and N0 retained their container IDs and images;
public Admin and metrics API routing remained blocked as before.

## Live acceptance

The live Admin pages on all five services passed sampling, history controls,
keyboard inspection, light/dark palette and narrow-layout checks. Public
Studio on all four nodes matched the Admin palette and retained its expected
transport. Cross-node spawn/monitor queries passed in both directions between
N3 and N4. Examples 08 and 09 passed on each of those public Studios with both
native and WASM execution, including exact final facts and inspection events.
A final health/engine/configuration pass succeeded after the browser checks.
No rollback was needed.

## Rollback

Private candidate/rollback Compose models and gateway snapshots are retained
under `.trinity/admin-runtime-deploy-20261220`. Node rollback images are tagged
`trinity-rollback:before-admin-runtime-<node>-20261220` for `admin` and `n1`
through `n4`. Reapply the corresponding `<node>-rollback.private.json` model
with project `deployment`, its single service and `--no-deps --no-build`.
The private `studio-rollout.py restore` helper restores the previous gateway
file and configuration; the old Studio assets remain available. These
private records, credentials and configuration bodies are outside Git.

[Acceptance results](verification/admin-runtime-release-20261220/acceptance.json)
record only source/asset digests, test results and image identifiers.
