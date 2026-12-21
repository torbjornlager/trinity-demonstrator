# Admin Doctor in the Studio style

Doctor uses Trinity Studio's shared palette, fonts, cards, focus treatment and
System/Light/Dark preferences. The signed-in header layout, rightmost appearance
controls, logo and dark help symbols are retained.

The summary reports the latest overall status, check time and counts of passed
checks, warnings and failures. Individual cards have readable names, original
identifiers, text status badges and the original diagnostic messages. Failures
appear first, followed by warnings and passed checks; order within a status is
preserved. Unknown check names remain readable and all server strings are
escaped. The Forwarded HTTPS label describes the native check's request-context
signal rather than claiming certificate verification.

The diagnostic API and server authorization are unchanged. Run checks makes a
GET through the existing Admin access adapter. It neither edits settings nor
runs automatic fixes. Independent refresh preserves unsaved editor changes.
Reload All includes Doctor and shares any pending Doctor request rather than
starting another. Refresh disables the action and announces its busy state;
keyboard activation retains focus when the operator stays in Doctor.

On refresh, previous results are explicitly labelled with their last successful
time. A failed or malformed response makes the header and summary neutral and
unavailable, retaining only clearly marked previous results. Native 401/403
responses clear prior results; the gateway continues its existing access-loss
navigation. An empty report displays No checks reported with no passing badge.
Missing, invalid or contradictory statuses cannot appear as a fresh passed report.
No diagnostic report is saved to browser storage.

## Preview

[Isolated Doctor preview](http://127.0.0.1:56230/admin#doctor), while
`trinity-admin-doctor-preview` is running. Branch: `codex/admin-doctor-studio`.
The synthetic local ACTOR fixture uses the deployed patched engine. Its open
access and startup defaults produce real warnings; it is not a production node.

- [Dark theme](verification/admin-doctor-studio/doctor-dark.png)
- [Light theme](verification/admin-doctor-studio/doctor-light.png)
- [Mobile layout](verification/admin-doctor-studio/doctor-mobile.png)

## Verification

The read-only browser suite checks the real report, synthetic pass/warning/fail
reports, summary counts and ordering, pending-request deduplication with Reload
All, header navigation, preservation of a Config edit, stale-result labels,
transient and contradictory responses, empty reports, native denial/recovery,
first-load failure/retry, escaped messages, keyboard refresh/focus, both themes
and 320/390-pixel layouts without document overflow.

```sh
NODE_PATH=/path/to/playwright/node_modules \
ADMIN_TEST_ORIGIN=http://127.0.0.1:56230 \
node tests/wasm/admin_doctor.cjs
```

`ADMIN_GATEWAY_ORIGIN` targets the isolated OAuth-stub gateway instead. Its
normal session-loss behavior is covered by the gateway suite; the local native
fixture additionally checks in-place denial recovery. `ADMIN_PREVIEW_DIR` saves
screenshots. The Doctor suite is included in `tools/test-admin-access.py` when
`ADMIN_RUN_BROWSER=1`, after the gateway and Overview suites.

The preview verification above did not change production. The approved feature is now
merged and deployed; see the [release record](ADMIN_DOCTOR_RELEASE_2026_12_21.md).

Passed: native Doctor checks on the final preview image, authenticated Doctor
checks, nine gateway integration checks, existing gateway/Overview browser
workflows, Config/Principals/Tokens/Runtime browser regressions, Studio shell and
provenance checks, and Studio proxy checks. Served preview bytes match the source;
the preview image retains the deployed engine as its base. See the
[verification record](verification/admin-doctor-studio/acceptance.json).
