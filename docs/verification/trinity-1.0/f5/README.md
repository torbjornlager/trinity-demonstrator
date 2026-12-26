# Trinity 1.0 · Publication review

**Draft, 26 December 2026.** F2 passed. Publication approval remains outstanding.
Use the [final distribution record](../final/README.md) for staging.
The RC5 source archive and application hashes have both changed.

## Earlier verification

[Installation and migration](RELEASE.md) describes the isolated F5 production
build. The earlier [Studio refresh](../studio-refresh/README.md) was
superseded by [RC2](../rc2/RECHECK.md) for the completed endurance run.

## Local verification

Run `python3 verify.py /path/to/downloads` for Trinity and its source
companion. Append `trinity-1.0.tar.gz` for the application alone or
`babel-1.0.tar.gz` for the separate demo. The [record](verified-release.json)
pins the archives independently of downloaded checksums. No public
download has been tested.

Two [production builds](../../../../tools/production/README.md) yielded
identical archives. Of the original 320 Trinity files, 318 are unchanged,
including all native and WASM runtime files. Only START.md and the Terminal
vendor script changed. All 24 additional files match the [notice hashes](../../../../tools/production/notices.json).
The 97 Babel files are unchanged. Its manifest now identifies the new
Studio revision. Babel is excluded from the staged Trinity release.

A clean Docker installation on arm64 verified all 344 manifest entries and
served the updated script. Chrome 159 opened Studio, Discovery Hub and Admin.
Protected admin requests returned 403 without credentials. SWI-WASM returned
42 before restart and 54 after. Both stops drained and the final exit was 0.
The new icon and the optional pager passed in Chrome and Playwright WebKit
27.2. The engine inventory matched the original and the ELK and globe.gl
bundle checks passed.

## Language manual and browser answers

The [Trinity 1.0 manual](../../../../web/manual.html) now covers the
[R6 language contract](../r6/CONTRACT.md) and links to the pinned runtime
and service guides. [RC4](../rc4/README.md) includes the revised manual and browser
runtime. The RC5 [installation guide](../rc5/RELEASE.md) and
[verification record](../rc5/verified-release.json) supersede the
original F5 build for candidate review.

On 25 December, 17 queries in each language ran against the RC3 native
ACTOR session, browser worker and browser main thread. The 102 queries covered reader overrides, DCGs, dict access,
succ/2, rejected zero-argument and cyclic answers, and session recovery.
With the RC3 browser runtime, both Portable browser paths displayed
`T = ab` even though `string(T)` succeeded.

Repeating all 102 checks with browser revision `40fde19` changed only
those two answers. All six sessions now display `T = "ab"` when the
reader explicitly requests a string. The Studio regression test also
checks a string created with `atom_string/2` alongside a literal and
an unbound variable.

The bridge smoke test passed. Chrome found all 106 original IDs,
no duplicate IDs and no broken fragment links. The page fit widths
of 320, 390, 768 and 1280 pixels. Long code blocks scroll independently.

## Notices and publication steps

Keep LICENSE, ATTRIBUTION.md, native/LICENSE, licenses/ and the ELK notice.
[Supplemental notices](notices/) come from the corresponding npm package
licence files for CodeMirror 5.65.16, Bootstrap 5.3.3, Vue 3.5.38,
jQuery 3.7.1, jQuery Terminal 2.45.2 and globe.gl 2.46.2, plus the
[IBM Plex Mono notice](https://github.com/google/fonts/blob/main/ofl/ibmplexmono/OFL.txt).
Tabler 1.4.0 uses the copyright lines in web/tabler.min.css and the MIT
text from Bootstrap. See the [completed inventory](NOTICE-REVIEW.md).

1. [F2 passed](../f2/README.md) on RC2. All 84 native files matched RC5.
2. [Engineering review](../final/README.md) passed for the final archives.
   Record the owner’s distribution decision on the terms and source delivery.
3. [Draft downloads](../final/staging.json) verified against the final record on 26 December.
4. Record the approver, decision, date, exact revisions and hashes. The
   Studio input is 9513e4d. The packaging commit is f13b109.
5. After approval, tag and publish the reviewed revisions. Download again
   from the published URLs, verify independently and record URLs and results
   in the [checklist](../../../TRINITY_1_0_RELEASE.md).
