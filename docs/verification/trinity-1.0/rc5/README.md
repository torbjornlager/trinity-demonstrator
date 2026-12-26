# Trinity 1.0 RC5 · 25 December 2026

[Installation and migration](RELEASE.md) · [Verification record](verified-release.json) · [Recovery](f4-results.json)

Studio 9513e4d adds the two-state starter chart to New document.
The first build failed the SXML provenance check. The final revision
keeps the starter in Studio's editor and restores the upstream model
byte for byte. The original provenance checks pass unchanged.

Two clean builds produced identical archives. See the [production
builder](../../../../tools/production/README.md) for reproduction.
All 345 Trinity files, all 98 separate Babel files and the WASM source
companion verified. Only START.md and the editor component changed
from RC4. The Babel payload is unchanged. Observer is excluded.

## Affected checks

- Chrome and WebKit opened New document in Statechart mode on both
  native ACTOR and SWI-WASM. The source matched [the template](template.xml)
  before and after the run. The three menu queries spawned the chart in
  s0, sent e0 to reach s1 and halted the chart.
- The Studio document, program examples and shell tests passed. Ten
  toolbar checks passed on the packaged browser node after correcting
  the test's outdated Native-mode homepage expectation. This included
  validation, event handling, Abort, chart tracking and return to editing.
- WORKBENCH profiles passed in both browsers. Chrome also passed the
  editor preferences and language tests. Both browsers opened Help on
  the installed package. The private profiles denied anonymous execution.
  The isolated installation verified all files, returned 42 and 54 before
  and after restart respectively, and exited cleanly. Babel compiled
  independently and loaded its opening scene.

The first recovery rehearsal timed out during a Docker archive copy.
A fresh rehearsal with the same digest and timeouts passed all five
stages. From the injected failure to a verified query after rollback
took 7.605 seconds.

The native and browser runtimes match [RC4](../rc4/README.md). Its
language matrix, full WASM tier and distributed checks were not repeated.
The native payload matches RC2. The [eight-hour RC2 test](../f2/README.md)
passed on 26 December. F2 is closed for RC5. F5 remains open.

## Recheck

Set ARCHIVES to the directory containing the three archives and ORIGIN
to the Studio WORKBENCH origin. The browser check needs Playwright,
Chrome and WebKit. WEBKIT_DRIVER can specify another Playwright installation.

~~~sh
work=$(mktemp -d)
cp ../f5/verify.py verified-release.json "$work/"
python3 "$work/verify.py" "$ARCHIVES"
python3 "$work/verify.py" "$ARCHIVES" babel-1.0.tar.gz
node starter.cjs "$ORIGIN"
~~~
