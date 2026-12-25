# Trinity 1.0 RC3 · 25 December 2026

[Installation and migration](RELEASE.md) · [Verification record](verified-release.json) · [Recovery results](f4-results.json)

RC3 incorporates the WORKBENCH Settings change in Studio b158d1c.
Native 7d41c01 and browser bd0f584 remain pinned to SWI-Prolog 11.0.4.
Use the [production builder](../../../../tools/production/README.md)
with the revisions and tooling file digests in the verification record.
The two builds used independent, clean source checkouts.

Both builds produced identical archives. All 345 Trinity files and 98
Babel files passed manifest verification. Relative to RC2 only START.md
and five Studio files changed. The Babel payload is identical and the
manifest identifies the new Studio revision. The source companion retains
its reviewed digest. Observer is excluded.

## Scope of verification

- The Studio shell, remote node and full WASM tier passed, including the
  corrected exception-display and bridge checks.
- The minified WORKBENCH UI passed ACTOR, ISOTOPE and ISOBASE queries,
  cancellation, persistence, reset and browser-node visibility checks in
  Chrome 159 and Playwright WebKit 27.2. Chrome also passed the editor,
  terminal preference and language suites on the packaged application.
- Both browsers passed paging, Abort, reconnect, Hub discovery, distributed
  actor messaging and cleanup, plus all 34 catalogue cases per browser. The test hub used port 36497 with its own
  nodes on 3063 and 3064. The initial local configuration used ports outside
  the launcher's range and was corrected before the browser runs.
- The private ISOBASE, ISOTOPE and ACTOR startup and anonymous access
  checks passed. The isolated ACTOR installation passed file verification,
  browser queries before and after restart, and clean shutdown. Babel
  compiled independently and its opening scene loaded.
- The five recovery stages passed with the RC3 digest. Time from injected
  failure to a verified query after rollback was 6.864 seconds.

The [RC2 evidence](../rc2/RECHECK.md) covers the unchanged native and
browser runtime files. Native actor benchmarks and the full language
matrix were not repeated. The [overnight job](../rc2/f2-plan.json)
remains scheduled against RC2. The native payload it exercises matches
RC3 byte for byte. It does not test the new Studio UI. F2 and F5 remain
open. No tag, deployment or publication was performed.

## Verify the delivery

Set ARCHIVES to the directory containing the three archives and run
these commands from this directory.

~~~sh
work=$(mktemp -d)
cp ../f5/verify.py verified-release.json "$work/"
python3 "$work/verify.py" "$ARCHIVES"
python3 "$work/verify.py" "$ARCHIVES" babel-1.0.tar.gz
~~~
