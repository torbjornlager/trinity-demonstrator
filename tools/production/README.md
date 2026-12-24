# Production packaging

Use the [R1 inputs](../../docs/verification/trinity-1.0/r1-2026-12-24.json)
in clean sibling checkouts named trinity-demonstrator, swi-prolog-node and
swi-wasm-node. The Studio pin is on the local R1 branch. Keep this tooling
outside those trees. Set R1 to their absolute parent directory and OUT to
an unused absolute directory outside the checkouts. Run from here.

~~~sh
npm ci --ignore-scripts
(cd "$R1/trinity-demonstrator" && python3 tools/setup_swi.py --native-root ../swi-prolog-node --browser-root ../swi-wasm-node)
python3 build.py "$R1/trinity-demonstrator" "$OUT"
python3 build.py "$R1/trinity-demonstrator" "$OUT-repeat"
(cd "$OUT-repeat" && shasum -a 256 -c "$OUT/SHA256SUMS")
mkdir "$OUT-check"
cd "$OUT-check"
tar xzf "$OUT/trinity-1.0.tar.gz"
tar xzf "$OUT/babel-1.0.tar.gz"
(cd trinity && WP_CHECK=1 swipl -q -f none -s Deployment/start_node.pl)
swipl -q -f none -s babel/prolog/babel/together.pl -t halt
node "$R1/swi-wasm-node/tests/wasm/engine-version.cjs" trinity/web/swipl-bundle.js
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
