#!/bin/sh
# Use a fresh directory, clean native source, browser package and WASM preload tree.
set -eu
here=$(cd "$(dirname "$0")/.." && pwd)
cd "$1"
native=$2
browser=$3
preload=$4
cp "$here/features.json" .
python3 "$here/prepare.py"
mkdir runtime
ln -s "$browser/web" runtime/web
ln -s "$browser/web/wasm" runtime/wasm
cp "$browser/tests/fixtures/standard-library.json" library.json
cp "$here/"*.pl "$here/recheck/paired.pl" "$here/recheck/boundaries.json" .
echo ":- use_module(library(web_prolog/node),[]).
:- initialization(main,main).
main :- node:node(36646,[profile(actor),sandbox(blacklist),auth(open)]), thread_get_message(stop)." >boot.pl
container=$(docker create --network none trinity-swi:11.0.4 swipl -q -f none -p library=/opt/trinity/native/prolog -s /work/boot.pl)
trap 'docker rm -f "$container" >/dev/null' EXIT
mkdir -p input/opt/trinity/native input/work
cp *.pl input/work/
docker cp input/. "$container:/"
docker cp "$native/prolog" "$container:/opt/trinity/native/"
docker cp "$preload" "$container:/pre"
docker start "$container"
sleep 2
docker logs "$container"
run() { docker exec -i "$container" swipl -q -f none -s "/work/$1.pl" -- "$2"; }
docker exec "$container" find /pre -name INDEX.pl | run inventory default >inventory.jsonl
run wire default >wire.txt
node "$here/raw.cjs" runtime/web/swipl-bundle.js >raw.json
for suite in pack library; do
  python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["source"])' "$suite.json" >source.txt
  docker cp source.txt "$container:/tmp/fixture.pl"
  for mode in default chars expanded; do run plain "$mode" <"$suite.json" >"$suite.$mode"; done
  for mode in portable swi; do
    run session "$mode" <"$suite.json" >"$suite.$mode.native"
    node "$here/browser.cjs" runtime "$suite.json" "$mode" >"$suite.$mode.browser"
  done
done
run paired default
for mode in portable swi; do
  run session "$mode" <boundaries.json >"boundaries.$mode.native"
  node "$here/browser.cjs" runtime boundaries.json "$mode" >"boundaries.$mode.browser"
done
python3 "$here/compare.py" "$native" "$browser" --inventory-only
python3 "$here/recheck/report.py"
LIBRARY_RUNTIME_ROOT="$browser" LIBRARY_REPORT="$PWD/library-report.json" node "$browser/tests/wasm/swi_wasm_library_browser.cjs" >library.log
