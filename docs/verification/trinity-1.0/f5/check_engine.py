"""Run against the extracted RC and its local engine build image."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys

here = Path(__file__).resolve().parent
pin = json.loads((here / 'engine-pin.json').read_text())
bundle = Path(sys.argv[1]).resolve() / pin['bundle']
image = sys.argv[2]


def run(*args):
    return subprocess.check_output(args, text=True).strip()


def require(value, message):
    if not value:
        raise ValueError(message)


def inside(script):
    return run('docker', 'run', '--rm', '--network=none', '--entrypoint', 'sh',
               image, '-ec', 'cd /swipl-devel/build.wasm; ' + script)


digest = hashlib.sha256(bundle.read_bytes()).hexdigest()
require(digest == pin['bundle_sha256'], 'bundle')
hashes = inside('sha256sum src/swipl-bundle.js ../source.tar.gz /wasm/p.tar.gz /wasm/z.tar.gz')
for line in hashes.splitlines():
    sha, path = line.split()
    expected = digest if path.endswith('.js') else pin['inputs'][Path(path).name]['sha256']
    require(sha == expected, path)
link = inside('ninja -t commands src/swipl-bundle.js | tail -1')
require(' -o src/swipl-bundle.js ' in link, 'link command')
archives = [f for f in link.split() if f.endswith('.a')]
require('packages/nlp/isub.a' in archives, 'isub')
preload = inside('cd src/wasm-preload; find . -type f | LC_ALL=C sort').splitlines()
clp = [f for f in preload if '/ext/clpqr/' in f and f.endswith('.qlf')]
require(len(clp) == 24, 'CLP(Q,R)')
probe = run('node', '-e', """
require(process.argv[1])({arguments:['-q']}).then(e=>{
  const q = e.prolog.query("current_prolog_flag(version,V),use_module(library(isub)),isub:isub(hello,hello,true,D),current_foreign_library(foreign(isub),_ )").once();
  console.log(JSON.stringify({version:q.V, similarity:q.D}));
});
""", str(bundle))
require(json.loads(probe) == dict(version=110004, similarity=1), 'runtime')
print(json.dumps(dict(bundle=digest, compiler=inside('emcc --version | head -1'),
                      probe=json.loads(probe), archives=archives, preload=preload),
                 indent=2))
