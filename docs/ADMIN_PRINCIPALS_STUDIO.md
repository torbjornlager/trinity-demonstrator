# Admin Principals in the Studio style

Principals shares Studio's theme tokens, fonts, surfaces, controls and focus
styling. The JSON editor sits beside a policy-format example and capability
reference, with the reference below it on mobile. A persistent action bar
shows pending/invalid/loading/saved states and keeps Save and Reload visible.
The editor footer shows principal and logical line counts and caret position.

## Editing behavior

Save replaces the runtime policy, using the existing `/admin/principals`
endpoint and `{principals: [...]}` body. The running engine remains the
source of truth: the editor displays its normalized response, including
implicit `public_read`, lowercase capability names, deduplication and sorting.
Changes reset on node restart.

Syntax and schema validation block invalid saves. A policy must be an array
of entries with a non-empty string `id` and an array of supported capability
names. Principal-specific profiles and reserved/unknown capabilities are not
accepted. An explicit `[]` can clear the listed policies; blank text cannot.
The guide now lists the capabilities accepted by the pinned engine instead
of the invalid historical `introspect`/`open` examples.

Format JSON changes indentation locally. Formatting or object key order
alone does not require saving. Reset edits restores the last loaded/saved
text; Reload fetches fresh data. Both ask before discarding edits. Reload All
uses one confirmation for pending Config and Principals edits together.
The editor and actions are disabled during requests to prevent response/edit
races. Request failures preserve the draft, and malformed responses are
reported instead of silently replacing the policy with an empty array.
Tab changes preserve the draft. The textarea has a programmatic label,
validation description and invalid state; status and request errors are
announced without rebuilding the editor.

## Verification

Passed against an isolated ACTOR node based on the deployed Config release:

- Initial access denial/recovery, syntax and policy validation, real policy
  saves and server normalization, explicit empty-array saves and restoration.
- Formatting-only/key-order changes, reset/reload confirmation cancellation
  and acceptance, and one Reload All confirmation preserving both drafts.
- Save/reload failures preserving text, malformed responses, disabled editor
  and controls during a pending POST, and keyboard caret movement.
- Light/dark screenshots and a 390-pixel viewport without document overflow.
- Existing Config and Runtime browser suites, Studio shell/provenance checks,
  and the Studio development proxy checks.

```sh
NODE_PATH=/path/to/playwright/node_modules \
ADMIN_TEST_ORIGIN=http://127.0.0.1:51101 \
node tests/wasm/admin_principals.cjs
```

Run against an isolated fixture: this test replaces its principal policy and
restores the original in cleanup. Config tests write runtime settings;
Runtime tests create a WebSocket actor. `ADMIN_PREVIEW_DIR` optionally captures
screenshots. The review images use synthetic `alice` and `maintainer` policies.

## Review

[Local Principals preview](http://127.0.0.1:51101/admin#principals), while the
`trinity-admin-principals-preview` fixture is running. The approved feature
is merged into main and deployed on N1–N4 and the admin service.
[Live Admin Principals](http://127.0.0.1:3054/admin#principals) and the
[release record](ADMIN_PRINCIPALS_RELEASE_2026_12_20.md) describe the current release.

- [Dark theme](verification/admin-principals-studio/principals-dark.png)
- [Light theme](verification/admin-principals-studio/principals-light.png)
- [Mobile layout](verification/admin-principals-studio/principals-mobile.png)

The operator guide is updated in [Admin tools](ADMIN_TOOLS.md).
