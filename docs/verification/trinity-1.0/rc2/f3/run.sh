#!/bin/bash
# Usage: bash run.sh reference-checkout book-checkout trinity-1.0.tar.gz fresh-output-directory candidate-checkout
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
native=$(cd "$1" && pwd)
book=$(cd "$2" && pwd)
archive=$3
out=$4
test "$(git -C "$native" rev-parse HEAD)" = 991332c990d353aa5f4d4c4356da731f23ca3c06
test -z "$(git -C "$native" status --porcelain)"
test "$(shasum -a 256 "$archive" | cut -d' ' -f1)" = 4a04d05d75b73e1e5fa2c83501892295879ebbc76be3e3d48bf28c9db17cec29
mkdir "$out"
tar xzf "$archive" -C "$out" trinity/native trinity/manifest.json
git -C "$book" archive 0863bb3b1727f1791fcb261e29678c796abf9e7a:author/companions/benchmarks-2026-12-24 actor_benchmarks.pl native.pl pairs.pl compare-native.sh | tar xf - -C "$out"
cp "$native/load.pl" "$out/trinity/native/"
cp "$here/../../f3/summarize.py" "$here/plan.json" "$out/"
cd "$out"
python3 - "$native" "$5" <<'PY'
import sys,json,hashlib
from pathlib import Path
src = Path(sys.argv[1])
candidate = Path('trinity/native')
manifest = json.loads(Path('trinity/manifest.json').read_text())
assert manifest['inputs']['swi-prolog-node'] == '7d41c019f07157960b2ca51524639a6bd334954b'
for name,digest in manifest['files'].items():
    if name.startswith('native/'):
        assert hashlib.sha256((Path('trinity')/name).read_bytes()).hexdigest()==digest
def sources(root):
    return {f.relative_to(root): f.read_bytes() for f in (root/'prolog').rglob('*.pl')}
assert sources(Path(sys.argv[2]))==sources(candidate)
PY
date -u
swipl --version
bash compare-native.sh "$native" "$PWD/trinity/native"
date -u
python3 summarize.py >results.json
