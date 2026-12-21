# Admin finishing pass

All six Admin tabs retain Studio's shared palette, typography and controls.
This pass finishes the shared shell and interaction details without changing
the native APIs, engine, runtime settings or authentication/session protections.

## Navigation, feedback and help

The tab bar uses Studio's selected-tab treatment, explicit tab/panel associations
and one tab stop. Left/Right wrap between tabs; Home/End reach the first/last.
Only the selected panel is displayed; inactive panels remain hidden.
The selected tab stays visible on narrow screens, including navigation from the
Doctor header button, cross-tab links and resizing. Tab changes retain editor
contents. Appearance controls remain at the far right.

Global notices announce their text to assistive technology and have an explicit
Dismiss notification button. Warnings and errors remain available until another
action or dismissal; success/info messages are transient. Dismissal returns focus
to the active panel. Help text is associated with its focused trigger and Escape
closes it without moving focus. The existing dark help-mark treatment is kept.

An untouched Tokens form is neutral. Required/invalid field errors appear after
interaction; invalid issuance remains disabled and the existing request checks
are unchanged. Form values and transient-secret protections are retained.

## Runtime actions

Terminate identifies the session/actor in its confirmation. All action buttons
have accessible target labels. Pending actions disable duplicate actions and
snapshot refresh, show Working, and mark the panel busy. Completion restores
focus to the corresponding action or Refresh snapshot when the item disappears.

An unconfirmed action keeps a persistent notice and requires a successful
snapshot refresh before another action. No action is automatically retried.
Access denial clears the displayed Runtime lists. The existing reclaim endpoint,
payloads and server behavior are unchanged. Clearing a principal's rate limits
continues to use the same operation without a termination confirmation.

## Access recovery

The normal and unconfirmed-sign-out variants of Admin access ended now use the
Studio brand, shared themes, a responsive card and Open Admin/Open Studio links.
The original recovery messages and reopen destination selection are preserved.
Theme preferences behave like Admin, including System mode.

This public page embeds its owned styles, logo and preferences with a fresh CSP
nonce. It needs no authenticated asset requests after a session ends. Protected
assets and APIs remain protected; no middleware exceptions were added. The page
has no-store responses, restrictive CSP, framing denial and no automatic retries.
Owner checks, CSRF/origin enforcement, OAuth redirects, session rotation,
logout handling and the API's JSON error responses are unchanged. GitHub and
OAuth-provider error pages remain under their existing provider flow.

Authenticated Admin keeps its registry-based Open Studio destination. Direct
native Admin opens the matching published N1–N4 Studio; local fixtures and the
shared Admin service open N3 Studio. Admin no longer links to the Demonstrator.
Help icons have a slightly stronger two-pixel outline in light and dark themes.

## Shared styles

`admin-shell.css` owns the Admin header, tabs, controls, palette bridges and
notices. `admin-runtime.css` now contains metrics/activity layout only. Verified
obsolete inline Tabler shell overrides were removed; Tabler and the remaining
legacy widget defaults are retained. The recovery page has a small layout sheet
on top of the same shell and theme styles.

## Preview and verification

[Isolated native preview](http://127.0.0.1:56430/admin#overview), while
`trinity-admin-finishing-preview` is running. It uses the deployed Doctor image
and unchanged patched engine as its base. Its synthetic open ACTOR configuration
produces expected diagnostic warnings and is not a production node.

The native and OAuth-stub gateway finishing suites cover keyboard/mobile tabs,
editor preservation, tooltip Escape/focus, untouched/touched token validation,
all three Runtime action payloads, confirmation/cancellation, pending controls,
uncertain-result recovery, persistent notices and focus. All six tabs are checked
in light/dark at 1440/768/390/320 CSS pixels, with System-mode changes and a narrow
viewport equivalent to a zoomed desktop. Recovery-page checks cover both variants,
theme changes, small screens and CSP violations. This is focused browser and DOM
verification, not a complete screen-reader or accessibility-conformance audit.

Existing native Overview, Config, Principals, Tokens, Runtime/chart and Doctor
regressions pass, alongside gateway workflows, ten gateway integration checks,
Studio shell/provenance, theme preferences, Studio Admin entry and four access
edge/startup-owner checks. No production service was replaced or reconfigured.
See the [acceptance record](verification/admin-finishing-studio/acceptance.json).

- [Signed-in dark layout](verification/admin-finishing-studio/admin-dark.png)
- [Signed-in mobile layout](verification/admin-finishing-studio/admin-mobile.png)
- [Access recovery](verification/admin-finishing-studio/access-ended.png)

```sh
ADMIN_TEST_ORIGIN=http://127.0.0.1:56430 \
NODE_PATH=/path/to/playwright/node_modules node tests/wasm/admin_finishing.cjs
```

`ADMIN_GATEWAY_ORIGIN` targets the isolated OAuth-stub fixture instead. The suite
is included after Doctor in `tools/test-admin-access.py` when
`ADMIN_RUN_BROWSER=1`. Runtime writes in this suite are synthetic; real write,
authorization and logout regressions run only in isolated fixtures.

The approved finishing pass is now merged and deployed; see the
[release record](ADMIN_FINISHING_RELEASE_2026_12_21.md). The preview verification
above used isolated fixtures and did not itself change production.
