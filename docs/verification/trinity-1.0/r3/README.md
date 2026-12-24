# R3 · Browser and WASM verification

24 December 2026 on macOS, Chrome 159.0.8154.113, Node 22.23.4 and
threaded SWI-Prolog 11.0.4. The target was the [P1 managed tarball](../packaging.md)
built from [R1](../r1-2026-12-24.json). No production files were edited.

## Result

**Passed.** All 14 standalone checks, the Studio WASM tier and all eight
production browser suites exited zero. See [exit codes and hashes](results.json).
The production session suite passed 55 worker and 66 main-thread checks.
The library, selective receive, receive controls, settings and context closure
suites passed 226, 58, 16, 36 and 16 cases respectively. Six statechart
examples passed and both modes halted their charts. The first context closure
report lacked the manifest in its scratch directory. Linking the extracted
manifest and rerunning resolved that harness error without a package change.

## What was tested

* Rebuilt swi-wasm-node from the clean pinned checkout. Its manifest SHA-256
  was `bde9cf19b679b017d312db84c8621ae908be6c55875ae74bb6d690499b327102`.
  Studio setup validation checked the pinned package, tracked aliases and payloads.
  All 320 extracted file hashes matched. The native and browser SXML schemas
  matched byte for byte. The statechart modules matched the rebuilt package.
  The managed shared database matched Studio's tutorial database, as intended.
* The standalone package runner uses its vendored schema. The separate Studio
  WASM tier uses the R1 native revision and includes wire serialization and host
  integration. The extracted Prolog payload also passed 60 statechart unit
  tests and 14 inspection tests.
* For production browser checks, both the HTTP root and the test suite's
  filesystem root pointed at extracted assets. Several tests start their own
  HTTP servers and would otherwise silently exercise the unminified build.
* [Live interoperability check](interop.cjs) starts a loopback-only native node
  from the extracted package. In **each** mode, Chrome queried version 110004,
  spawned a waiting native actor, sent ping and received pong(42). Native
  registrations went from 1 to 2, then back to 1 after disposal while the
  page was still open. No explicit actor stop or page close supplied cleanup.
* The production terminal test passed answers, paging, prompts, reload,
  Abort and recovery with the setup path redirected to the extracted wasm
  directory. Tests that inspect original JS text or Git symlinks run against
  the clean checkout. Applying them directly to bundled files produced
  formatting and symlink assertion failures in preferences, node info,
  Isobase, the tour and Studio shell. These are source checks.

The managed server offers vendor HTML as a download. The standalone example
page was exercised on the static test server. The live test uses the managed
origin and loads the two shipped scripts in their normal order. R4 still
covers end-user workflows and Babel. R5 covers a clean target installation.

## Reproduction

Use the [P1 prerequisites](../../../../tools/production/README.md), Playwright
on NODE_PATH and CHROME_PATH pointing at Chrome. Set S and W to the clean
Studio and browser checkouts, E to this directory and C to the extracted
trinity directory. Use absolute paths and start in an empty scratch directory.

~~~sh
set -e
(cd "$S" && python3 tools/setup_swi.py --validate && ./tools/test.sh WASM)
python3 "$W/tools/package_runtime.py" --output "$PWD/package"
python3 package/tools/test.py --package "$PWD/package" --report "$PWD/results" --browser-executable "$CHROME_PATH"
swipl -f none -q -p browser_prolog="$C/wasm" -s package/tests/test_statechart_wasm.pl -g swi_wasm_statechart_tests:run -t halt
swipl -f none -q -p browser_prolog="$C/wasm" -s package/tests/test_statechart_inspection.pl -g run_tests -t halt
node "$E/interop.cjs" "$C"
mkdir -p harness/web
ln -s "$C"/web/* "$C/wasm" harness/web/
ln -s "$C/manifest.json" harness/manifest.json
cp -R package/tests package/dependencies harness/
python3 -m http.server 35495 --bind 127.0.0.1 --directory harness/web &
server=$!
trap 'kill "$server"' EXIT
export RUNTIME_URL=http://127.0.0.1:35495/
for n in library receive receive_controls node_settings context_closure sessions statechart_examples chart_halt
do
  LIBRARY_REPORT="$PWD/min-$n.json" STATECHART_REPORT="$PWD/min-$n.json" CHART_HALT_REPORT="$PWD/min-$n.json" node "harness/tests/wasm/swi_wasm_${n}_browser.cjs"
done
~~~
