# Production packaging for Trinity 1.0

Use clean sibling checkouts of trinity-demonstrator at `bd49d79`,
swi-prolog-node at `a0368ec` and swi-wasm-node at `40fde19`.
The build checks all three full revisions. Run from this tooling directory
outside those trees. Keep the tooling checkout intact so the build can
read the notices in docs/verification/trinity-1.0/f5/notices. The file
notices.json pins each supplemental file. Publish the matching WASM source
companion separately with Trinity. Set SRC to their absolute parent directory and OUT
to an unused absolute directory outside the checkouts.

~~~sh
npm ci --ignore-scripts
(cd "$SRC/trinity-demonstrator" && python3 tools/setup_swi.py --native-root ../swi-prolog-node --browser-root ../swi-wasm-node)
python3 build.py "$SRC/trinity-demonstrator" "$OUT"
python3 build.py "$SRC/trinity-demonstrator" "$OUT-repeat"
(cd "$OUT-repeat" && shasum -a 256 -c "$OUT/SHA256SUMS")
mkdir "$OUT-check"
cd "$OUT-check"
tar xzf "$OUT/trinity-1.0.tar.gz"
tar xzf "$OUT/babel-1.0.tar.gz"
(cd trinity && WP_CHECK=1 swipl -q -f none -s Deployment/start_node.pl)
swipl -q -f none -s babel/prolog/babel/together.pl -g 'thread_self(T),thread_statistics(T,errors,0)' -t halt
node "$SRC/swi-wasm-node/tests/wasm/engine-version.cjs" trinity/web/swipl-bundle.js
~~~

Follow trinity/START.md in the extracted tree. For the demo smoke test run
this from the extraction directory in another terminal.

~~~sh
python3 -m http.server 35493 --bind 127.0.0.1 --directory babel/web
~~~

From this tooling directory, with Chrome installed and Playwright available
through NODE_PATH, set ORIGIN to the printed Studio origin without /studio.

~~~sh
node smoke.cjs "$ORIGIN" http://127.0.0.1:35493
~~~

Babel includes web assets, service sources and generation tools. The opening
scene runs on a static server. Full multiplayer and WordNet services require
separate configuration, data and routing. Historical development material
remains in Git and the R1 source archive.

## Trinity 1.0 delivery

The builder also produces an independent Babel demo. Keep both build
directories private. Their checksum files include the demo and are
unsuitable for the Trinity release. Use the [source companion instructions](../../docs/verification/trinity-1.0/f5/COMPANION.md)
to create the matching archive. From this tooling directory, set
SOURCE to its absolute path and DELIVERY to an unused directory.

~~~sh
python3 assemble.py "$OUT" "$OUT-repeat" "$SOURCE" "$DELIVERY"
python3 ../../docs/verification/trinity-1.0/final/verify.py "$DELIVERY"
~~~

Only the two archives and SHA256SUMS in DELIVERY belong in the release.
