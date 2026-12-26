"""Verify the three Trinity downloads against the independent release record."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

here = Path(__file__).resolve().parent
record = json.loads((here / 'verified-release.json').read_text())
folder = Path(sys.argv[1]).resolve()
files = set(record['artifacts']) | {record['companion']['name'], 'SHA256SUMS'}
if {p.name for p in folder.iterdir()} != files:
    raise SystemExit('Expected only the Trinity application, source companion and SHA256SUMS')
for name in files:
    if (folder / name).is_symlink() or not (folder / name).is_file():
        raise SystemExit('Expected regular file: ' + name)
if hashlib.sha256((folder / 'SHA256SUMS').read_bytes()).hexdigest() != record['checksums']['sha256']:
    raise SystemExit('Checksum file mismatch')
with tempfile.TemporaryDirectory() as work:
    shutil.copyfile(here / 'verified-release.json', Path(work) / 'verified-release.json')
    script = shutil.copy(here.parent / 'f5/verify.py', work)
    subprocess.run([sys.executable, script, str(folder)], check=True)
print('Verified all three release assets')
