"""Assemble the two reviewed Trinity 1.0 archives and their checksum file."""
import hashlib
import json
from pathlib import Path
import shutil
import sys
import tempfile

tools = Path(__file__).resolve().parent
records = tools.parents[1] / 'docs/verification/trinity-1.0'
app = 'trinity-1.0.tar.gz'
source = 'trinity-wasm-11.0.4-source.tar.gz'


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def assemble(first, repeat, companion, destination):
    if destination.exists():
        raise SystemExit('Choose a new delivery directory')
    if digest(first / app) != digest(repeat / app):
        raise SystemExit('Application builds differ')
    expected = (records / 'f5/companion' / (source + '.sha256')).read_text().split()[0]
    if digest(companion) != expected:
        raise SystemExit('Source companion mismatch')
    record = json.loads((records / 'final/verified-release.json').read_text())
    with tempfile.TemporaryDirectory(dir=destination.parent) as tmp:
        folder = Path(tmp) / 'delivery'
        folder.mkdir()
        shutil.copyfile(first / app, folder / app)
        shutil.copyfile(companion, folder / source)
        lines = ''.join(f'{digest(folder / name)}  {name}\n' for name in (app, source))
        (folder / 'SHA256SUMS').write_text(lines)
        for name, metadata in [(app, record['artifacts'][app]), (source, record['companion']),
                               ('SHA256SUMS', record['checksums'])]:
            if digest(folder / name) != metadata['sha256']:
                raise SystemExit('Unexpected release asset: ' + name)
        folder.rename(destination)


if __name__ == '__main__':
    if len(sys.argv) != 5:
        raise SystemExit('Usage: assemble.py BUILD REPEAT SOURCE_ARCHIVE DELIVERY')
    assemble(*map(Path, sys.argv[1:]))
