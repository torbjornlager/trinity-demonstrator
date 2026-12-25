#!/bin/sh
# Use a fresh results directory and a dedicated, network-isolated container.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
cd "$1"
archive=$2
browser=$3
native=$4
preload=$5
test "$(shasum -a 256 "$archive" | cut -d' ' -f1)" = 8f7027e7d5c067ce4f9a3100e85621fad10a882de7c7c9a8030241986f061a42
tar xzf "$archive"
sh "$here/launch.sh" "$archive"
trap 'docker rm -f trinity-r6-eval >/dev/null' EXIT
sleep 2
for f in plain session inventory wire; do docker cp "$here/$f.pl" trinity-r6-eval:/tmp/; done
docker cp "$preload" trinity-r6-eval:/tmp/pre
docker exec trinity-r6-eval sh -c 'find /tmp/pre -name INDEX.pl | swipl -q -f none -s /tmp/inventory.pl' >inventory.jsonl
docker exec trinity-r6-eval swipl -q -f none -s /tmp/wire.pl >wire.txt
node "$here/raw.cjs" trinity/web/swipl-bundle.js >raw.json
cp "$here/features.json" .
python3 "$here/prepare.py"
docker cp fixture.pl trinity-r6-eval:/tmp/
for f in plain session; do
  docker exec -i trinity-r6-eval swipl -q -f none -s /tmp/$f.pl <pack.json >"$f.probes"
done
docker exec -i trinity-r6-eval swipl -q -f none -s /tmp/plain.pl -- chars <pack.json >chars.probes
node "$here/browser.cjs" trinity pack.json >browser.probes
export LIBRARY_RUNTIME_ROOT="$PWD/trinity" LIBRARY_MANIFEST="$browser/tests/fixtures/standard-library.json" LIBRARY_REPORT="$PWD/library.json"
python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["source"])' "$LIBRARY_MANIFEST" >standard.pl
docker cp standard.pl trinity-r6-eval:/tmp/fixture.pl
docker exec -i trinity-r6-eval swipl -q -f none -s /tmp/plain.pl <"$LIBRARY_MANIFEST" >plain.library
docker exec -i trinity-r6-eval swipl -q -f none -s /tmp/plain.pl -- chars <"$LIBRARY_MANIFEST" >chars.library
docker exec -i trinity-r6-eval swipl -q -f none -s /tmp/session.pl <"$LIBRARY_MANIFEST" >session.jsonl
node "$browser/tests/wasm/swi_wasm_library_browser.cjs" >browser.log
python3 "$here/compare.py" "$native" "$browser"
