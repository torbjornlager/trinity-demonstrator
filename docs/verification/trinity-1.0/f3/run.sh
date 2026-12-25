#!/bin/bash
# Usage: bash run.sh native-checkout book-checkout trinity-1.0.tar.gz fresh-output-directory
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
native=$(cd "$1" && pwd)
book=$(cd "$2" && pwd)
archive=$3
out=$4
test "$(git -C "$native" rev-parse HEAD)" = 991332c990d353aa5f4d4c4356da731f23ca3c06
test -z "$(git -C "$native" status --porcelain)"
test "$(shasum -a 256 "$archive" | cut -d' ' -f1)" = 94ccbd42c1e120ca4849e4b78f8055c23cc9ab77438b6fc9d377dff66be4d20e
mkdir "$out"
tar xzf "$archive" -C "$out" trinity/native trinity/manifest.json
git -C "$book" archive 0863bb3b1727f1791fcb261e29678c796abf9e7a:author/companions/benchmarks-2026-12-24 actor_benchmarks.pl native.pl pairs.pl compare-native.sh | tar xf - -C "$out"
cp "$native/load.pl" "$out/trinity/native/"
cp "$here"/{summarize.py,plan.json} "$out/"
cd "$out"
python3 - "$native" <<'PY'
import sys,json,hashlib
from pathlib import Path
src = Path(sys.argv[1])
candidate = Path('trinity/native')
manifest = json.loads(Path('trinity/manifest.json').read_text())
assert manifest['inputs']['swi-prolog-node'] == '991332c990d353aa5f4d4c4356da731f23ca3c06'
for name,digest in manifest['files'].items():
    if name.startswith('native/'):
        assert hashlib.sha256((Path('trinity')/name).read_bytes()).hexdigest()==digest
def sources(root):
    return {f.relative_to(root): f.read_bytes() for f in (root/'prolog').rglob('*.pl')}
assert sources(src)==sources(candidate)
PY
date -u
swipl --version
bash compare-native.sh "$native" "$PWD/trinity/native"
date -u
python3 summarize.py >results.json
