# Admin finishing release, 21 December 2026

[PR #22](https://github.com/torbjornlager/trinity-demonstrator/pull/22) is merged
into main at `b46ba32` (feature source `40be846`). The
finishing pass is deployed to all five native Admin services and the N7 gateway.

Admin now uses Studio's selected-tab treatment with keyboard navigation,
explicit tab/panel associations and visible selected tabs on small screens.
Only the selected panel is displayed. The regression introduced during preview,
where a shared card rule exposed every panel, is fixed and covered by explicit
visibility assertions after clicks, keyboard navigation, hash changes and reloads.
Help icons have stronger borders in both themes. Admin opens Studio rather than
the Demonstrator; direct native N1–N4 pages choose their matching public Studio,
while local/shared Admin pages use N3. The gateway retains its registered node URL.

Global feedback has accessible announcements and explicit dismissal; warnings
and errors persist. Help supports Escape without focus loss. Untouched token
fields are neutral while invalid issuance remains blocked. Runtime termination
confirms its target; pending actions prevent duplicates, restore focus and require
a fresh snapshot after an uncertain result. The request payloads and APIs are
unchanged. Access-ended pages now use Studio's brand, themes and mobile layout,
with self-contained nonce-protected assets and the existing recovery messages.

[Branch CI](https://github.com/torbjornlager/trinity-demonstrator/actions/runs/50814422416)
and [PR CI](https://github.com/torbjornlager/trinity-demonstrator/actions/runs/50814519871)
passed, including all 38 shared checks, WASM, ten gateway integration checks and
four authenticated browser workflows. Exact release images passed all six native
tab suites plus the finishing suite, and gateway access, Overview, Doctor and
finishing workflows. These include the tab-visibility regression, stronger help
outlines, Studio routing, populated actions, uncertain recovery, themes and
320/390/768/1440-pixel layouts. Local shell/provenance, theme preferences,
Studio Admin-entry and four access edge/startup-owner checks also passed.

The native image is `sha256:e0f2fad306e754b03861d726b04205a3754799e0cbe913b90d3bac840ef317dc`;
the gateway image is `sha256:5987008591231eea9baa039cb5008194efc462400830e65eb8d4239f93f6f92d`.
Only owned Admin UI assets and the gateway's access-ended renderer were overlaid
on the previous deployed images. All other gateway functions, middleware,
settings and routes are unchanged. The login adapter changes only its Studio-link
selector. Owner checks, CSRF/origin enforcement, OAuth flow, session rotation,
cookies, volumes and provider configuration are preserved. Recovery requires no
new public asset permissions; anonymous APIs/assets remain denied and its HTML
retains no-store, framing denial and a restrictive nonce CSP.

The shared patched SWI 11.0.3 engine, its three upstream fixes, native dependency
pin and allocator settings are unchanged. Installed library checksums and actual
process mappings were verified after replacement. This preserves the engine used
in the eight-hour memory experiment.

Native services were replaced one at a time, preserving commands, environment,
mounts, resource limits, runtime configuration and principal policies. No issued
tokens, API sessions or WebSocket actors were present at cutover. Transport-only
connections, if present, reset during service replacement. N1 remains ISOBASE,
N2 ISOTOPE, and N3/N4 ACTOR. The gateway replacement preserves the existing OAuth
and Redis services and their session state.

Live read-only acceptance passed on all five native Admin pages and four public
Studio pages. It checks only-selected-panel visibility, keyboard navigation,
Studio destinations, help borders, neutral token fields, Doctor reports, themes
and mobile layouts. Both recovery-page variants passed for N1–N4 with their
registered links, CSP and theme behavior. Public native Admin paths remain
closed. N7's public ingress and internal alternate TLS listener retain normal
certificate verification and anonymous-session denial. Caddy, public Studio
bundles and unrelated production containers retain their prior configuration,
identity and start time. No production query, token issuance, policy change or
maintenance write was used for live acceptance.

[Acceptance evidence](verification/admin-finishing-release-20261221/acceptance.json)
records immutable images, source hashes and checks. Private snapshots, receipts
and rollback models remain in `.trinity/admin-finishing-release-20261221`.
Previous images are retained under
`trinity-rollback:before-admin-finishing-*-20261221` tags.
