# Admin Principals release, 20 December 2026

The approved Principals UI at `35b2a4a` is merged into main and deployed on
N1–N4 and the separate admin service. It uses Studio's shared light/dark
surfaces, fonts, controls and focus styling, with an editor status bar,
capability reference, inline validation and protection for pending edits.
The [Principals guide](ADMIN_PRINCIPALS_STUDIO.md) describes the interactions
and review images.

## Checks before integration

[CI run 50666041907](https://github.com/torbjornlager/trinity-demonstrator/actions/runs/50666041907)
passed native integration and WASM on the approved commit. The exact release
image passed the Principals, Config and Runtime browser suites. Studio
shell/provenance and development proxy checks passed as well.

Principals checks covered initial denial/recovery, JSON and policy validation,
real saves and server normalization, explicit empty-array saves, formatting
and object key order, reset/reload confirmation, failures preserving edits,
malformed responses, disabled controls during requests, combined Reload All
protection, keyboard caret movement, both themes and mobile bounds. The
fixture's original policy was restored during cleanup.

A separate isolated replacement test changed both the runtime policy and
configuration, recreated the container, then used the deployment helper to
restore the exact captured values. This exercised preservation of changes
that differ from startup defaults.

## Service rollout and preservation

Image `trinity-local:admin-principals-release-35b2a4a` adds only `admin.html`,
`admin-principals.css` and `admin-principals.js` to the deployed Config release
image. Parent layers are unchanged. The admin service was deployed and
browser-checked as the canary, followed by N1–N4 one at a time.

Each deployment used a captured Compose model and immutable image ID. Startup
commands, environment, mounts, networks and resource/security settings were
preserved. Runtime configuration and principal policies were captured
privately before deployment, checked again before replacement, reapplied if
needed after restart, and compared exactly after deployment and acceptance.

All five passed readiness, health, node metadata, exact served asset checks,
and configuration/policy verification. Native revision `186146c` and the
three upstream SWI fixes remain installed. Installed library checksums and
actual process mappings matched the pre-deployment engine manifests. No
engine was rebuilt for this UI release.

## Live acceptance

The live Admin pages on all five services passed policy loading, formatting,
validation, discard protection, local reset, clean Save state, system/light/dark
modes and narrow layouts, alongside Config and Runtime regression checks.
Live UI checks blocked policy POSTs and confirmed that policy values remained
unchanged.

Public Studio on N1–N4 retained its palette and expected transport. Its HTML,
manifests and shared styles match the previous release. Statechart examples
08 and 09 passed on N3 and N4 in native and WASM modes, with exact final
facts and native inspection events. Caddy, N0 and other pre-existing
containers outside this rollout retained their identities. The final
health/configuration/policy/engine pass succeeded. No rollback was needed.

Reload existing Admin tabs to load Principals. Stateful sessions interrupted
by service replacement need reconnecting.

## Rollback

Private candidate/rollback Compose models and configuration/policy snapshots
are retained under `.trinity/admin-principals-deploy-20261220`. Previous images
are tagged `trinity-rollback:before-admin-principals-<node>-20261220` for
`admin` and `n1` through `n4`.

The rollout helper automatically reapplies the affected service's rollback
model and preserves its captured runtime settings if verification fails. For
manual rollback, reapply the corresponding `<node>-rollback.private.json`
model with project `deployment`, its single service and `--no-deps --no-build`,
then restore captured runtime settings with the private `preserve_runtime`
helper if needed. Configuration bodies, principal policies and credentials
remain outside Git.

[Acceptance results](verification/admin-principals-release-20261220/acceptance.json)
record source/asset digests, image identifiers and verification results.
