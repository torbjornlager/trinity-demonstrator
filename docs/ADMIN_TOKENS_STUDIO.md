# Admin Tokens in the Studio style

Tokens now shares Studio's fonts, palette, panels, controls and focus styling.
Issuance and usage guidance sit above a searchable metadata list with explicit
Active/Expired/Revoked badges. The list scrolls internally on narrow screens.

The existing GET/POST/DELETE API is unchanged. Expiry accepts positive finite
seconds, preserving fractions rather than truncating them. Scopes are explicit;
no capabilities are added implicitly by this UI. Revocation is confirmed by
public token ID and principal. Errors retain the form and last loaded metadata;
access denial clears metadata and disables issuance until recovery. Uncertain
issuance requires a successful list refresh before another attempt.

New credentials start masked and support reveal, copy and dismissal. Secrets
are held only in the transient input, never in the list model or browser
storage. API fetches use `cache: no-store`; errors display operation/status
messages rather than response bodies. Tab departure, page departure, access
denial and revocation clear the displayed secret. An issuance response arriving
after tab departure cannot repopulate it, even after returning to Tokens.
Clipboard access failure gives a manual-selection path. Issuing another token
asks before discarding an existing displayed secret.

## Verification

Passed on an isolated ACTOR fixture based on the deployed Principals image:

- Real issuance, capability metadata, fractional expiry and revocation.
- Mask/reveal/copy, clipboard denial, dismissal, tab departure, pending issuance
  across tab departure/return, access-denial clearing and absence from browser
  storage and metadata responses.
- Validation, busy controls, initial denial/recovery, failed issue/revoke/refresh,
  stale-list retention, malformed issue responses and refresh-before-retry.
- Search, Active/Expired/Revoked states, light/dark and 390-pixel layouts.
- Principals, Config and Runtime browser regressions, Studio shell/provenance
  and development proxy checks.

```sh
NODE_PATH=/path/to/playwright/node_modules \
ADMIN_TEST_ORIGIN=http://127.0.0.1:53454 \
node tests/wasm/admin_tokens.cjs
```

Use an isolated fixture: this suite issues real credentials and revokes remaining
active test credentials in cleanup. It omits secrets from diagnostics and
screenshots. The preview fixture contains three synthetic client examples;
their secrets were discarded. No production service has been changed.

## Review

[Local Tokens preview](http://127.0.0.1:53454/admin#tokens), while
`trinity-admin-tokens-preview` is running. Branch: `codex/admin-tokens-studio`.

- [Dark theme](verification/admin-tokens-studio/tokens-dark.png)
- [Light theme](verification/admin-tokens-studio/tokens-light.png)
- [Mobile](verification/admin-tokens-studio/tokens-mobile.png)

The operator guide is updated in [Admin tools](ADMIN_TOOLS.md).
