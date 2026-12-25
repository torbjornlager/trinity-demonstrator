"""Reproduce the F5 globe.gl source matches and check the ELK distribution."""
import base64
import hashlib
import io
import json
from pathlib import Path
import subprocess
import sys
import tarfile

here = Path(__file__).resolve().parent
vendor = Path(sys.argv[1]) / 'web/vendor'
pins = json.loads((here / 'source-matches.json').read_text())


def require(test, name):
    if not test:
        raise ValueError(name)


def package(name, version, integrity=None):
    filename = name.split('/')[-1] + '-' + version + '.tgz'
    url = f'https://registry.npmjs.org/{name}/-/{filename}'
    data = subprocess.check_output(['curl', '-fsSL', '--max-time', '60', url])
    if integrity:
        algorithm, value = integrity.split('-', 1)
        require(hashlib.new(algorithm, data).digest() == base64.b64decode(value), name)
    return tarfile.open(fileobj=io.BytesIO(data), mode='r:gz')


def read(archive, filename):
    return archive.extractfile('package/' + filename).read()


with package('globe.gl', '2.46.2', 'sha512-oh5fx/sTVtFa06OrLXxgfZ5TV1xhDzLKw0muc0fxJfpHrvfDNRspGqrgURpEBBYWS7REzQA78vodUrjbpfYoqA==') as globe:
    require(read(globe, 'dist/globe.gl.min.js') ==
            (vendor / 'globe.gl.min.js').read_bytes(), 'globe.gl')
    mapping = json.loads(read(globe, 'dist/globe.gl.js.map'))

sources = {}
require(len(mapping['sources']) == len(mapping['sourcesContent']) == 225, 'map')
for path, text in zip(mapping['sources'], mapping['sourcesContent']):
    if path in ('../src/globe.js', '../src/kapsule-link.js'):
        continue
    require(path.startswith('../node_modules/'), path)
    parts = path.split('node_modules/')[-1].split('/')
    n = 2 if parts[0].startswith('@') else 1
    sources.setdefault('/'.join(parts[:n]), {})['/'.join(parts[n:])] = text
require(set(sources) == set(pins) - {'elkjs'}, 'packages')
notices = []
for name, (version, count, integrity) in pins.items():
    with package(name, version, integrity) as archive:
        if name == 'elkjs':
            for src, dst in [('lib/elk.bundled.js', 'elk.bundled.js'),
                             ('LICENSE.md', 'ELK-LICENSE.md')]:
                require(read(archive, src) == (vendor / 'studio/js' / dst).read_bytes(), dst)
            continue
        require(len(sources[name]) == count, name)
        for path, text in sources[name].items():
            require(read(archive, path).decode() == text, (name, path))
        for filename in ['LICENSE' if 'package/LICENSE' in archive.getnames()
                         else 'LICENSE.md'] + (['NOTICE'] if name == 'h3-js' else []):
            body = read(archive, filename).decode()
            notices.append(f'=== {name} {version} / {filename} ===\n\n' +
                           '\n'.join(line.rstrip() for line in body.splitlines()).strip())
result = '\n\n'.join(notices) + '\n'
target = here / 'notices/globe-dependencies.txt'
if sys.argv[2:] == ['--write']:
    target.write_text(result)
require(target.read_text() == result, target)
print('Verified globe.gl, 37 source packages, combined notices and ELK.')
