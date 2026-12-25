"""Pack the release companion from a local browser checkout and pinned inputs."""
import gzip, hashlib, io, json, pathlib, subprocess, sys, tarfile

here = pathlib.Path(__file__).resolve().parent
repo, inputs, preload, dest = map(pathlib.Path, sys.argv[1:])

def write_tar(out, members, prefix):
    with gzip.GzipFile(filename='', fileobj=out, mode='wb', mtime=0) as gz, tarfile.open(fileobj=gz, mode='w|') as tar:
        for name in sorted(members):
            m = tarfile.TarInfo(prefix + name)
            m.mode = 0o755 if name.endswith('.sh') else 0o644
            m.size = len(members[name])
            tar.addfile(m, io.BytesIO(members[name]))


rev = 'e6f718681be485d837ec40bfde07bd700249e716'
tree = subprocess.check_output(['git', '-C', repo, 'archive', rev])
files = {}
with tarfile.open(fileobj=io.BytesIO(tree)) as archive:
    for m in archive:
        if m.isfile() and m.name != 'web/swipl-bundle.js':
            files['browser/' + m.name] = archive.extractfile(m).read()
pin = json.loads(files['browser/dependencies/swi-wasm.json'])
assert pin == json.loads((here.parent / 'engine-pin.json').read_text())
for name, meta in pin['inputs'].items():
    data = (inputs / name).read_bytes()
    if hashlib.sha256(data).hexdigest() != meta['sha256']:
        raise SystemExit('Input mismatch: ' + name)
    files['inputs/' + name] = data
inventory = json.loads((here.parent / 'engine-inventory.json').read_text())
members = {str(f.relative_to(preload)): f.read_bytes() for f in preload.rglob('*') if f.is_file()}
if set(members) != {name[2:] for name in inventory['preload']}:
    raise SystemExit('Unexpected preload file list')
data = io.BytesIO()
write_tar(data, members, '')
files['inputs/preload.tar.gz'] = data.getvalue()
for p in (here.parent / 'notices/wasm').glob('*.txt'):
    files['notices/' + p.name] = p.read_bytes()
for name in ['build.sh', 'README.md']:
    files[name] = (here / name).read_bytes()
files['SHA256SUMS'] = ''.join(hashlib.sha256(files[n]).hexdigest() + '  ' + n + '\n' for n in sorted(files)).encode()
with dest.open('wb') as out:
    write_tar(out, files, 'trinity-wasm-source/')
print(hashlib.sha256(dest.read_bytes()).hexdigest(), dest.name, sep='  ')
