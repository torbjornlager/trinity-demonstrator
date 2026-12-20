# Studio Admin integration release, 20 December 2026

The Admin integration and Tokens UI are merged into main at `40ace7d` and
deployed. Studio on N1–N4 has a shield-marked Admin entry that opens the matching
workspace at `https://n7.elfenbenstornet.se/nodes/<node>/admin` in a separate tab.
Browser-only mode has no Admin entry. The existing N7 GitHub app is reused;
the Eclipse runtime remains retired.

The gateway requires an explicitly allowed GitHub login and verified primary
email, an allowed node, and native Admin authorization on every operation.
Session-bound CSRF tokens and exact Origin checks protect writes. The GitHub
provider uses `user:email read:org`; no repository permission is requested.
The native principal mapping is preserved separately from the verified email.
Public native `/admin*` routes remain closed.

[CI run 50688006004](https://github.com/torbjornlager/trinity-demonstrator/actions/runs/50688006004)
passed all 38 shared checks, WASM, nine gateway integration tests and the isolated
Admin browser workflow. The startup-image fixture was corrected to copy the new
shared owner module. All 25 startup regressions also passed on the patched
release engine. The exact native release image passed Tokens, Principals, Config
and Runtime browser suites, including real fixture token issuance/revocation.

Deployment began with the separate admin service, then replaced N1–N4 one at a
time. Current Compose models, runtime settings, principal policies and engine
manifests were captured privately. Startup owner settings were added to the
custom launchers, and existing policies were preserved with the deliberate
owner grant merged in. No in-memory tokens were present at replacement. Commands,
mounts, network addresses, limits and other environment settings were preserved.
N1 retains ISOBASE, N2 ISOTOPE, and N3/N4 ACTOR.

The shared SWI 11.0.3 engine and its three pinned upstream fixes are unchanged.
Installed library checksums and actual process mappings were verified on all five
native services. The gateway deployment preserves OAuth credentials, Redis and
Django session volumes. Its explicit registry now covers N1–N4.

Studio publication used versioned copies of the existing bundles. Only the Studio
HTML, host configuration helper, node links, shield icon and responsive header
stylesheet changed, with manifest overlays recording provenance. Browser runtimes,
native schemas, examples and other assets are preserved. Caddy's active
configuration was checked against the validated proposal after switching the four
static roots. Both N7 HTTPS ingress paths continue to serve the protected gateway.

Live acceptance passed on the five native Admin pages and four public Studio
pages, including themes, narrow layouts, Config, Principals and Runtime. The
Studio entry opened authenticated Admin successfully. Node switching loaded the
correct heading and live metrics for N1–N4. Public response bytes matched the
release, native Admin URLs returned 404, and anonymous gateway requests required
login. N0, N5 and N6 remained healthy and unchanged. Real GitHub login, protected
logout and a fresh callback were qualified; an existing session also remained
usable after more than twenty minutes.

The manuscript administration discussion and rebuilt PDF are merged and pushed
in book main at `f81a098`. The source distinguishes GitHub identity, node policy,
API tokens and session lifetime.

[Acceptance evidence](verification/admin-integration-release-20261220/acceptance.json)
contains source revisions, image IDs, manifest digests and verification results.
Credentials, email values, configuration bodies and policy snapshots remain
outside Git. Private candidate/rollback models and the captured Caddy configuration
are retained under `.trinity/admin-integration-release-20261220`; prior native
images have `trinity-rollback:before-admin-integration-<node>-20261220` tags.
Rollback restores the captured Studio roots and gateway/native models, preserving
the corresponding captured runtime settings and policies.
