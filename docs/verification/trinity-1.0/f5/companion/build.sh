#!/bin/sh
set -eu
cd "$(dirname "$0")"
mode=${1:-reference}
case "$mode" in reference|modified|fresh) ;; *) echo "Use reference, fresh or modified" >&2; exit 2;; esac
work=$(mktemp -d)
container=
cleanup() {
  if [ -n "$container" ]; then docker rm "$container" >/dev/null; fi
  rm -rf "$work"
}
trap cleanup EXIT
python3 - "$work" "$mode" <<'PY'
import hashlib, json, pathlib, shutil, sys
work = pathlib.Path(sys.argv[1])
pin = json.loads(pathlib.Path('browser/dependencies/swi-wasm.json').read_text())
for name, meta in pin['inputs'].items():
    src = pathlib.Path('inputs') / name
    if hashlib.sha256(src.read_bytes()).hexdigest() != meta['sha256']:
        raise SystemExit('Original input mismatch: ' + name)
    shutil.copyfile(src, work / name)
recipe = pathlib.Path('browser/tools/engine.Dockerfile').read_text()
if sys.argv[2] == 'modified':
    if not pathlib.Path('local-isub.c').is_file():
        raise SystemExit('Provide local-isub.c first')
    shutil.copyfile('local-isub.c', work / 'local-isub.c')
    recipe = recipe.replace('RUN ninja -j4\n', 'COPY local-isub.c /swipl-devel/packages/nlp/isub.c\nRUN ninja -j4\n')
    assert 'COPY local-isub.c' in recipe
if sys.argv[2] != 'fresh':
    shutil.copyfile('inputs/preload.tar.gz', work / 'preload.tar.gz')
    steps = """COPY preload.tar.gz /tmp/
ARG REBUILD
ENV SOURCE_DATE_EPOCH=1798102639
RUN ninja -j4 && tar xzf /tmp/preload.tar.gz -C src/wasm-preload && rm src/swipl-bundle.js && ninja -t commands src/swipl-bundle.js | tail -1 | sh -e
"""
else:
    steps = 'ARG REBUILD\nRUN ninja -j4\n'
(work / 'Dockerfile').write_text(recipe.replace('RUN ninja -j4\n', steps))
PY
docker build --build-arg REBUILD="$(basename "$work")" --iidfile "$work/image" "$work"
container=$(docker create "$(cat "$work/image")")
docker cp "$container:/swipl-devel/build.wasm/src/swipl-bundle.js" "$work/swipl-bundle.js"
node browser/tests/wasm/engine-version.cjs "$work/swipl-bundle.js"
python3 - "$work" "$mode" <<'PY'
import hashlib, json, pathlib, sys
src = pathlib.Path(sys.argv[1]) / 'swipl-bundle.js'
data = src.read_bytes()
digest = hashlib.sha256(data).hexdigest()
print(digest)
if sys.argv[2] == 'reference' and digest != json.loads(pathlib.Path('browser/dependencies/swi-wasm.json').read_text())['bundle_sha256']:
    raise SystemExit('Reference digest mismatch')
pathlib.Path(sys.argv[2] + '.js').write_bytes(data)
PY
