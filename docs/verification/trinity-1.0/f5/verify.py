"""Verify a directory of downloaded archives against the reviewed RC record."""
import hashlib
import json
from pathlib import Path
import sys
import tarfile

record = json.loads(Path(__file__).with_name('verified-release.json').read_text())
companion = record['companion']
if len(sys.argv) == 2:
    source = Path(sys.argv[1]) / companion['name']
    if (source.stat().st_size != companion['bytes'] or
            hashlib.sha256(source.read_bytes()).hexdigest() != companion['sha256']):
        sys.exit('Source companion mismatch')
    print(source.name, 'verified')
for name in sys.argv[2:] or ['trinity-1.0.tar.gz']:
    expected = record['artifacts'][name]
    path = Path(sys.argv[1]) / name
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    if digest != expected['sha256'] or path.stat().st_size != expected['bytes']:
        sys.exit(f'Archive mismatch: {name}')
    root = name.split('-')[0] + '/'
    with tarfile.open(path) as archive:
        manifest = json.load(archive.extractfile(root + 'manifest.json'))
        if manifest['engine'] != '11.0.4' or manifest['inputs'] != record['inputs']:
            sys.exit(f'Unexpected version or revisions: {name}')
        files = manifest['files']
        members = archive.getmembers()
        if sorted(m.name for m in members) != sorted(
                [root + 'manifest.json'] + [root + f for f in files]):
            sys.exit(f'Unexpected file list: {name}')
        for m in members:
            if not m.isfile():
                sys.exit(f'Unexpected member: {m.name}')
            if m.name != root + 'manifest.json':
                actual = hashlib.sha256(archive.extractfile(m).read()).hexdigest()
                if actual != files[m.name[len(root):]]:
                    sys.exit(f'File mismatch: {m.name}')
        print(f'{name}  {digest}  {len(files)} files passed')
