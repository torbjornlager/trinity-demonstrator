# Admin Overview in the Studio style

Overview shares Trinity Studio's existing palette, fonts, controls, focus
treatment and System/Light/Dark preferences. It uses the same bordered card
surfaces as the other Admin tabs. The existing Studio logo and link are retained.

Resource ceilings and log rotation are read-only summaries, not disabled form
inputs. Zero values have explicit meanings: Unlimited for actors and inferences,
SWI default for actor stacks, Rotation off for log size, and None for zero
backups. Nonzero byte limits have readable units and exact byte counts.

Security posture presents the existing capability, anonymous-identity,
source-origin, advertised-pattern, IP-list, auto-ban and event-log information.
Server strings are escaped. Empty lists and missing values are distinguished;
missing values do not imply permissive policy. Build details are separately
labelled Web Prolog, Protocol, SWI-Prolog and Revision.

Refresh overview reads only Overview's endpoints. It does not reload the Config
editor or principal policy and therefore preserves unsaved edits there. Failed
cards hide stale values and offer a retry through the refresh control; other
cards remain usable. All reads continue through the existing Admin access
adapter, including node routing and session handling in the gateway.

Maintenance requires a known state before changes are enabled. Entering asks for
confirmation; reads and writes disable competing actions while pending. A write
failure or malformed response clears the known state, requiring a refresh before
retrying. The existing native maintenance API, owner checks and gateway CSRF
protection are unchanged. Draining refuses new execution work and makes readiness
return 503; exiting resumes normal admission.

## Preview

[Isolated Overview preview](http://127.0.0.1:60918/admin#overview), while
`trinity-admin-overview-preview` is running. Branch: `codex/admin-overview-studio`.
This is a synthetic local ACTOR fixture with the deployed patched engine, not a
production node or the public GitHub login workspace.

- [Dark theme](verification/admin-overview-studio/overview-dark.png)
- [Light theme](verification/admin-overview-studio/overview-light.png)
- [Mobile layout](verification/admin-overview-studio/overview-mobile.png)

## Verification

The focused browser suite checks read-only limits and units, independent refresh
with an unsaved Config edit, maintenance confirmation cancellation, actual
entry/exit, pending controls, unconfirmed-write recovery, partial read failure,
malformed maintenance responses, escaped policy strings, themes, keyboard focus
and a 390-pixel viewport without document overflow. It restores maintenance off
in cleanup. Run it only against an isolated fixture:

```sh
NODE_PATH=/path/to/playwright/node_modules \
ADMIN_TEST_ORIGIN=http://127.0.0.1:60918 \
node tests/wasm/admin_overview.cjs
```

It also supports `ADMIN_GATEWAY_ORIGIN` for the isolated OAuth-stub gateway
fixture and is included after the existing gateway browser checks by
`tools/test-admin-access.py` when `ADMIN_RUN_BROWSER=1`. This path exercises the
same node-scoped requests and CSRF-protected maintenance writes as the deployed
gateway. `ADMIN_PREVIEW_DIR` optionally captures screenshots.

Passed against the final isolated preview image and authenticated gateway:
the Overview suites, nine gateway integration checks, existing gateway browser
workflow, Config/Principals/Tokens/Runtime browser regressions, Studio shell and
provenance checks, and Studio proxy checks. Served preview assets matched the
working source byte-for-byte. See the [verification record](verification/admin-overview-studio/acceptance.json).
The preview verification above did not change production. The approved feature is now
merged and deployed; see the [release record](ADMIN_OVERVIEW_RELEASE_2026_12_21.md).

## Header and Studio review adjustments

The signed-in header keeps the account, compact node selector and Sign out
control together. Appearance controls sit at the far right; secondary Admin
actions use a separate row when signed in. Dark-mode help circles use near-black
question marks on a pale background, including Config and Overview help.

Studio's shared header places appearance controls last in both visual and
keyboard order across Web Prolog, Statechart and Discovery Hub. Narrow layouts
put the mode tabs on a second row. The Admin entry has more horizontal padding,
a tighter shield/label gap and no underline. Network no longer offers the
redundant Hub page link; the Discovery Hub tab remains available.

The Studio entry browser check covers these changes, including 320–1440-pixel
header layouts and browser-node exclusion. Authenticated Overview checks cover
compact account controls, right-edge appearance and dark help glyphs.

- [Signed-in header, light](verification/admin-overview-studio/admin-header-light.png)
- [Signed-in header, dark](verification/admin-overview-studio/admin-header-dark.png)
- [Signed-in header, mobile](verification/admin-overview-studio/admin-header-mobile.png)
- [Studio toolbar, desktop](verification/admin-overview-studio/studio-toolbar-1440.png)
- [Studio toolbar, mobile](verification/admin-overview-studio/studio-toolbar-390.png)
