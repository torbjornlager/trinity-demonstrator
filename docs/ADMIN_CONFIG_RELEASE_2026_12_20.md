# Admin Config release, 20 December 2026

The approved Config layout (`38b800f`) and Studio header adjustments
(`da18196`) are merged into main and deployed on N1–N4 and the separate admin
service. Config now groups the editable settings, keeps Apply/Reload visible,
validates fields and protects pending edits. The header uses Studio's
System/Light/Dark icon buttons and circular spider logo, linking to
[Trinity home](https://trinity.elfenbenstornet.se/).

The [Config guide](ADMIN_CONFIG_STUDIO.md) describes the behavior and review
images. [CI run 50663412580](https://github.com/torbjornlager/trinity-demonstrator/actions/runs/50663412580)
passed native integration and WASM on the final UI commit `da18196`.

## Checks and rollout

The exact release image passed the Config browser suite: access denial and
recovery, loading, fractional/whole-number validation, `infinite`, applying
and reloading settings, request failures preserving edits, discard
confirmation, disabled controls during requests, capability filtering and
keyboard focus, both themes, and mobile bounds. The Runtime browser suite,
Studio shell/provenance checks and development proxy checks also passed.
The header's rendered logo, home link, and theme-control sizes, borders and
colours were compared against deployed N3 Studio in both themes.

Image `trinity-local:admin-config-release-da18196` adds only four Admin files
to the previously deployed Runtime image: `admin.html`, `admin-runtime.css`,
`admin-config.css` and `admin-config.js`. Its parent layers are unchanged.
The admin service was deployed and browser-checked first, followed by N1–N4
one at a time, using captured Compose models and immutable image IDs.

All five passed readiness, health, exact served asset checks, node metadata,
and configuration verification. Commands, environment, mounts, networks and
resource/security settings were preserved; runtime configuration responses
matched their pre-deployment snapshots. Native revision `186146c` and all
three upstream SWI fixes remain installed. Installed library checksums and
actual process mappings were checked on every service. No engine was rebuilt
for this UI release.

## Live acceptance

The five live Admin pages passed checks for nineteen Config fields, eighteen
capability rows, clean Apply state, header controls/link, Runtime sampling,
history controls, keyboard inspection, system/light/dark modes and narrow
layouts. Public Studio on N1–N4 retained its palette and expected transport.
Examples 08 and 09 passed on N3 and N4 in both native and WASM modes, with
exact final datamodels and native inspection events.

Public Studio HTML, manifests and styles still match the previous release.
Caddy, N0 and the other pre-existing containers outside this rollout retained
their identities. A final health/configuration/engine pass succeeded after
browser acceptance. No rollback was needed.

Reload existing Admin tabs to load the new header and Config UI. Stateful
sessions interrupted by service replacement need reconnecting.

## Rollback

Private deployment snapshots and candidate/rollback Compose models are kept
under `.trinity/admin-config-deploy-20261220`. The previous images are tagged
`trinity-rollback:before-admin-config-<node>-20261220` for `admin` and `n1`
through `n4`. Reapply the corresponding `<node>-rollback.private.json` model
with project `deployment`, its single service and `--no-deps --no-build`.
Configuration bodies and credentials remain outside Git.

[Acceptance results](verification/admin-config-release-20261220/acceptance.json)
record source/asset digests, image identifiers and verification results.
