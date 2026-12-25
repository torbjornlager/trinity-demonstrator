# Trinity 1.0 · Publication review

**Draft, 25 December 2026.** F2 and publication approval remain outstanding.
[Installation and migration](RELEASE.md) describes the isolated F5 production
build. The earlier [Studio refresh](../studio-refresh/README.md) was
superseded by [RC2](../rc2/RECHECK.md) for the scheduled endurance run.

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

## Manual correction for RC1

The shared [language manual](../../../../web/manual.html) discusses other
engines and points to a service README omitted from this distribution.
Use the following paragraph in place of the setup links in the introduction
when preparing the release copy.

> Each predicate has a stable anchor based on its indicator. Trinity 1.0
> supports SWI-Prolog 11.0.4 on the [native node](https://github.com/torbjornlager/swi-prolog-node/blob/991332c990d353aa5f4d4c4356da731f23ca3c06/README.md)
> and [browser node](https://github.com/torbjornlager/swi-wasm-node/blob/e6f718681be485d837ec40bfde07bd700249e716/README.md).
> The [service examples](https://github.com/torbjornlager/trinity-demonstrator/blob/e1088f05912b9bd59db0393a88cb5f152ef14850/examples/services/README.md)
> explain application-specific text handling. References to other engines
> describe the wider Web Prolog project.

## Notices and publication steps

Keep LICENSE, ATTRIBUTION.md, native/LICENSE, licenses/ and the ELK notice.
[Supplemental notices](notices/) come from the corresponding npm package
licence files for CodeMirror 5.65.16, Bootstrap 5.3.3, Vue 3.5.38,
jQuery 3.7.1, jQuery Terminal 2.45.2 and globe.gl 2.46.2, plus the
[IBM Plex Mono notice](https://github.com/google/fonts/blob/main/ofl/ibmplexmono/OFL.txt).
Tabler 1.4.0 uses the copyright lines in web/tabler.min.css and the MIT
text from Bootstrap. See the [completed inventory](NOTICE-REVIEW.md).

1. Record F2 against its original inputs. Review the unchanged runtime
   hashes when deciding whether to carry that result forward.
2. Deliver the manual correction and obtain distribution review for the
   source and licence terms. Record any new checks for changed artifacts.
3. Download and verify the staged files against the final reviewed record.
4. Record the approver, decision, date, exact revisions and hashes. The
   Studio input is 1f4d2b8. Record the packaging revision separately.
5. After approval, tag and publish the reviewed revisions. Download again
   from the published URLs, verify independently and record URLs and results
   in the [checklist](../../../TRINITY_1_0_RELEASE.md).
