# Admin Config in the Studio style

Config shares Studio's existing theme tokens, fonts, appearance preference,
control styling and focus treatment. The shared Admin header uses Studio's
System/Light/Dark icon buttons and circular spider logo, linking to the same
Trinity home page. The nineteen editable settings are grouped
into Node and access, Execution limits, Concurrent capacity, Continuation cache,
Payload sizes and Rate limits, followed by the capability matrix.

The Apply/Reload bar stays visible while scrolling. Pending changes are counted
and changed fields are marked. Positive durations accept fractions; execution
and idle limits also accept `infinite`. Counts and byte limits require positive
whole numbers. Inline validation blocks invalid submissions. Fields are disabled
while loading or applying settings so edits cannot race a response. Failed
requests preserve edits and display an inline error. Reload and Reload All ask
before discarding pending changes.

The capability matrix has named checkboxes, table semantics, a search filter,
and visible markers for missing default offerings. Filtering keeps hidden
settings in the submission. Changing a checkbox preserves keyboard focus.
Nonconformant custom offerings remain applicable, and the existing confirmation
for OPEN authentication with NO SANDBOX is retained. The API payload and runtime
versus startup lifetime are unchanged; resource ceilings remain on Overview.

## Verification

Passed against an isolated ACTOR fixture using the deployed patched engine:

- Config initial access denial/recovery, load, positive/fractional validation,
  `infinite`, integer validation, successful apply/reload and restoration.
- Failed apply/reload preserving edits, discard confirmation cancellation and
  acceptance, Reload All protection, and disabled controls during a pending POST.
- Capability focus stability, filtering with pending changes, both themes, and
  a 390-pixel viewport without document overflow.
- Existing Runtime charts, history, sampling, recovery, access denial and theme
  parity suite; Studio shell/provenance checks; Studio proxy checks.

```sh
NODE_PATH=/path/to/playwright/node_modules \
ADMIN_TEST_ORIGIN=http://127.0.0.1:63371 \
node tests/wasm/admin_config.cjs
NODE_PATH=/path/to/playwright/node_modules \
ADMIN_TEST_ORIGIN=http://127.0.0.1:63371 \
node tests/wasm/admin_metrics.cjs
node tests/wasm/studio_shell.cjs
node tools/test-serve-studio.cjs
```

Use an isolated fixture: Config tests write runtime configuration, and Runtime
tests create a WebSocket actor. `ADMIN_PREVIEW_DIR` optionally captures images.

## Preview

[Local Config preview](http://127.0.0.1:63371/admin#config), while the
`trinity-admin-config-preview` fixture is running. The approved feature is
merged into main and deployed on N1–N4 and the admin service.
[Live Admin Config](http://127.0.0.1:3054/admin#config) and the
[release record](ADMIN_CONFIG_RELEASE_2026_12_20.md) describe the current release.

- [Dark theme](verification/admin-config-studio/config-dark.png)
- [Light theme](verification/admin-config-studio/config-light.png)
- [Mobile layout](verification/admin-config-studio/config-mobile.png)

The operator guide is updated in [Admin tools](ADMIN_TOOLS.md).
