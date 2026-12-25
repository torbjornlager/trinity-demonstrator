# Trinity 1.0 RC4 · 25 December 2026

[Installation and migration](RELEASE.md) · [Verification record](verified-release.json) · [Recovery results](f4-results.json)

Studio 056d41d includes the revised manual, the Help link and the full-size
SWI owl. Browser 40fde19 preserves genuine strings in Portable answers.
Native 7d41c01 and both SWI-Prolog engines remain at their RC3 versions.
Observer is excluded.

Two independent clean builds produced identical archives. The
[production builder](../../../../tools/production/README.md) pins all three
inputs. The verification record gives the tooling file hashes. All 345
Trinity files and 98 separate Babel files passed verification. Six Trinity
files changed from RC3. The Babel payload and engine source companion
are unchanged. Babel's manifest records the new revisions.

## Checks

- A preliminary build linked to /manual.html, which worked in the development
  preview but returned 404 on the native node. The final build uses /manual.
  Chrome and WebKit opened the manual from Help on an isolated installation.
  The response matched the packaged file. Only the inline theme script
  changed through minification. The owl matched the Portable emblem's outer
  diameter on the toolbar and welcome screen.
- The [R6 comparison](../r6/recheck/README.md) and 42 boundary checks
  reproduced the recorded CSVs byte for byte with the pinned nodes.
  All 102 manual queries matched the reviewed results on the final package.
- The Studio shell, remote node, WORKBENCH profiles, editor preferences,
  terminal preferences and language changes passed. Chrome and WebKit
  exercised paging, Abort, reconnect, Hub discovery, distributed messaging,
  cleanup and 34 catalogue cases each. These latter workflow and distributed
  results use the preliminary build. Only the Help URL in the header changed
  in the packaged payload afterwards. The final build repeated the Help,
  WORKBENCH, installation, profile and recovery checks.
- ISOBASE, ISOTOPE and ACTOR denied anonymous execution. The isolated
  installation returned 42 before restart and 54 after, then exited cleanly.
  All five recovery stages passed. The interval from injected failure to
  a verified query after rollback was 18.936 seconds. Babel compiled
  independently and loaded its opening scene.

## Timing observations

The full WASM tier passed on the final checkout with unchanged timeouts.
During the preliminary build, a supervisor shutdown scenario exceeded
60 seconds and the tier exceeded 360 seconds. The timeout handler reported
a permission error during cleanup. The supervisor check passed in both
final runs. In the first final run one main-thread remote timeout callback
assertion failed. It passed three isolated runs per browser execution
model and the subsequent full run. The cause remains unconfirmed.

The native payload matches RC2 byte for byte. The [overnight job](../rc2/f2-plan.json)
remains scheduled against RC2. It cannot cover the UI or browser changes.
Native actor benchmarks were not repeated. F2 and F5 remain open.
No tag, publication or deployment was performed.

## Recheck

Run from this directory with ARCHIVES set to the download directory and
ORIGIN set to the isolated Studio origin. The browser check needs Playwright,
Chrome and WebKit. WEBKIT_DRIVER can specify another Playwright installation.

~~~sh
work=$(mktemp -d)
cp ../f5/verify.py verified-release.json "$work/"
python3 "$work/verify.py" "$ARCHIVES"
python3 "$work/verify.py" "$ARCHIVES" babel-1.0.tar.gz
node help.cjs "$ORIGIN"
~~~
