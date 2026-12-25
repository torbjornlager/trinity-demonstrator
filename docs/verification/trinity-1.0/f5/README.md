# Trinity 1.0 · Publication review

**Draft, 25 December 2026.** F2 and publication approval remain outstanding.
[Installation and migration](RELEASE.md) accompanies the unchanged RC1.
The manual correction below and supplemental notices are staged separately
so the overnight test keeps its original inputs.

## Local verification

Run `python3 verify.py /path/to/downloads` from here. For Trinity alone,
append `trinity-1.0.tar.gz`. The verifier uses the [reviewed record](../studio-refresh/verified-release.json)
independently of checksums supplied with a download. It checks lengths,
archive hashes, engine, all three revisions, exact member lists and file hashes.
On 25 December both local archives passed, including 320 Trinity files
and 97 separate Babel files. No published download has been verified.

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
text from Bootstrap. See the [dependency review](NOTICE-REVIEW.md) for remaining work before
closing the notice review.

1. Record F2 against the tested revisions. Resolve any failures before approval.
2. Finish the notice review and deliver the notices and corrected manual
   with the release. If repacking, regenerate hashes, compare every changed
   file and repeat affected checks. Never overwrite the tested RC record.
3. Stage the final files, including a Trinity-only checksum list if Babel
   is omitted. Download and verify them against the final reviewed record.
4. Record the approver, decision, date, exact revisions and hashes. Distinguish
   the packaging tooling revision fb26b26 from Studio e1088f0 and the evidence
   commit. Avoid tagging an unreviewed branch tip.
5. After approval, tag and publish the reviewed revisions. Download again
   from the published URLs, verify independently and record URLs and results
   in the [checklist](../../../TRINITY_1_0_RELEASE.md).
