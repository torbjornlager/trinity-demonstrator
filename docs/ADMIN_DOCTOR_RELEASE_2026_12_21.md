# Doctor release, 21 December 2026

[PR #21](https://github.com/torbjornlager/trinity-demonstrator/pull/21) is merged
into main at `4d4fa09` (feature source `e79750b`). Doctor is
deployed to all five native services and the N7 Admin gateway.

Doctor now uses Studio's cards, themes and responsive layout, with an overall
status, check time, severity counts and diagnostic cards ordered by severity.
Refresh is read-only and preserves unsaved editor changes. Pending requests are
shared with Reload All. Invalid, stale, empty and denied reports have explicit
states; old results cannot appear as a fresh passed report. Server strings are
escaped and keyboard focus is retained during refresh.

[Branch CI](https://github.com/torbjornlager/trinity-demonstrator/actions/runs/50793637551)
and [PR CI](https://github.com/torbjornlager/trinity-demonstrator/actions/runs/50793664401)
passed, including all 38 shared checks, WASM, nine gateway integration checks and
the authenticated gateway, Overview and Doctor browser workflows. Exact release
images also passed those gateway workflows and all six native Admin browser
suites, covering Overview, Config, Principals, Tokens, Runtime and Doctor.

The native image is `sha256:faaa74e1a650746f0a1409d79184d5c36d04e0e0a3aeb1c0c72901fa8e2f364c`;
the gateway image is `sha256:87248fea4de64457ab4504335a9a89c9b9fef29e2a6aaf4fc08a8075d97f99f2`.
Only `admin.html`, `admin-doctor.css` and `admin-doctor.js` were overlaid on the
previous deployed images. The shared patched SWI 11.0.3 engine, its three upstream
fixes, native dependency pin and allocator settings are unchanged. Installed
library checksums and actual process mappings were verified after replacement.
This preserves the engine used in the eight-hour memory experiment.

The native services were replaced one at a time, preserving commands,
environment, mounts, resource limits, runtime configuration and principal
policies. No issued tokens, API sessions or WebSocket actors were present at
cutover. Transport-only connections were reset by service replacement.
N1 remains ISOBASE, N2 ISOTOPE, and N3/N4 ACTOR.

The gateway update preserves OAuth settings, owner/node authorization, session
volumes, Redis and the OAuth service. N7 health and anonymous denial passed both
on the public ingress and the internal alternate TLS listener with normal
certificate verification. Public native Admin paths remain closed. Caddy's
configuration and all four public Studio bundles are unchanged.

Read-only live acceptance passed on all five native Admin pages and four public
Studio pages. Doctor report/counts, refresh, themes and 320/390-pixel layouts
passed, alongside the other Admin tabs and the existing Studio header behavior.
No production queries, token issuance, policy edits or maintenance writes were
used in live browser checks. Unrelated production containers retain their prior
identity and start time.

[Acceptance evidence](verification/admin-doctor-release-20261221/acceptance.json)
records immutable image IDs, asset hashes, CI runs and checks. Private snapshots,
rollout receipts and rollback models remain in
`.trinity/admin-doctor-release-20261221`. Prior images are retained under
`trinity-rollback:before-admin-doctor-*-20261221` tags.
