# Overview and Studio adjustments release, 21 December 2026

[PR #20](https://github.com/torbjornlager/trinity-demonstrator/pull/20) is merged
into main at `7e2de40` (feature source `1d829b6`). The Overview tab and Studio
header adjustments are deployed to the five native services, the N7 Admin
gateway and the N1–N4 public Studio bundles.

Overview uses Studio's cards and themes for startup limits, log rotation,
security posture, maintenance and build details. Read-only values have explicit
units and zero meanings. Its refresh preserves unsaved editor changes.
Maintenance requires a known state, confirms entry and recovers from unconfirmed
writes without enabling blind retries.

The signed-in header keeps account, node selection and Sign out compact, with
appearance controls at the far right. The shared Studio header applies the same
placement across its available views, with narrow layouts checked down to
320 pixels. Dark help marks use near-black ink. The Admin entry has wider
padding, a tighter shield/label gap and no underline. Network's redundant
“Hub page” link is removed; the Discovery Hub tab remains.

[Branch CI](https://github.com/torbjornlager/trinity-demonstrator/actions/runs/50775000684)
and [PR CI](https://github.com/torbjornlager/trinity-demonstrator/actions/runs/50775979127)
passed, including all 38 shared checks, WASM, nine gateway integration checks and
both authenticated browser workflows. Exact native and gateway release images
passed browser qualification, including Config, Principals, Tokens and Runtime
regressions. All four versioned Studio bundles passed staged browser checks.

The native image is `sha256:cd0bdfa67e00c2088e46fb8320861d338b8fe325173439f7bf29798d99da34ee`;
the gateway image is `sha256:751d6c56bc70656f0ac190b26270617611a4cc6078878d5f8503341084d4a505`.
Only UI assets were overlaid on the prior images. The shared patched SWI 11.0.3
engine, its three upstream fixes and native dependency pin are unchanged.
Installed library checksums and actual process mappings were verified after
replacement. This preserves the engine used in the eight-hour memory experiment.

Deployment replaced the native services one at a time, preserving commands,
environment, mounts, resource limits, runtime configuration and principal
policies. No issued tokens, API sessions or WebSocket actors were present at cutover.
N3 had one transport-only connection, which was reset during its replacement.
N1 remains ISOBASE, N2 ISOTOPE, and N3/N4 ACTOR.

The gateway update preserves OAuth settings, owner/node authorization, session
volumes, Redis and the OAuth service. An initial verification attempt rolled back
because an optional Docker `Init` field was absent. The verifier was corrected;
the retry passed all configuration, source-byte and health checks. Both the
public N7 ingress and its internal alternate TLS listener were checked with the
canonical Host and normal certificate validation. Anonymous sessions remain
denied. The internal listener is not published as a host port, as before.

Studio publication changes only the owned header stylesheet, header component
and Network component in copies of the existing bundles. Manifests record the
source revision and parent hashes. Browser runtimes, native schemas, host
settings, examples and other assets are preserved. Caddy validation and active
configuration comparison confirm that only the four static roots changed.

Live acceptance passed on all five native Admin pages and four public Studio
pages: Overview, read-only tab loading, refresh, themes, dark help, Admin links,
Network link removal and narrow header layouts. No production queries, token
issuance, policy edits or maintenance writes were used in live browser checks.
Public asset bytes and manifests match the release, native public `/admin*`
paths remain closed, and the gateway requires login. N0, N5, N6, Redis, OAuth
and unrelated production containers retain their prior identity and start time.

[Acceptance evidence](verification/admin-overview-release-20261221/acceptance.json)
records immutable image IDs, asset and manifest hashes, CI runs and checks.
Private configuration snapshots, rollout receipts and rollback models remain in
`.trinity/admin-overview-release-20261221`. Prior native/gateway images have
`trinity-rollback:before-admin-overview-*-20261221` tags; Caddy retains its validated
previous configuration and asset roots for rollback.
