"""Build two deterministic archives from the validated Trinity inputs."""
import gzip
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile

tools = Path(__file__).resolve().parent
studio, output = (Path(arg).resolve() for arg in sys.argv[1:])
native = studio.parent / 'swi-prolog-node'
browser = studio.parent / 'swi-wasm-node'
pins = {'trinity-demonstrator':'b158d1ccf75380a641dbefdf113042e495ed6dbd',
        'swi-prolog-node':'7d41c019f07157960b2ca51524639a6bd334954b',
        'swi-wasm-node':'bd0f584987e5052bb1bb0b504d3ab615926286bd'}


def run(root, *args):
    return subprocess.check_output(args, cwd=root, text=True).strip()


def copy(src, dest):
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, dest)


def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def files(root):
    return sorted(f for f in root.rglob('*') if f.is_file())


def archive(root):
    target = output / (root.name + '-1.0.tar.gz')
    with target.open('wb') as raw, gzip.GzipFile('', 'wb', fileobj=raw, mtime=0) as compressed:
        with tarfile.open(fileobj=compressed, mode='w|') as tar:
            for file in files(root):
                info = tarfile.TarInfo(str(file.relative_to(output)))
                info.size = file.stat().st_size
                with file.open('rb') as data:
                    tar.addfile(info, data)
    return target


for repo in (studio, native, browser):
    if (run(repo,'git','rev-parse','HEAD') != pins[repo.name] or
            run(repo,'git','status','--porcelain','--untracked-files=all')):
        sys.exit(f'Expected a clean pinned checkout at {repo}')
state = json.loads(run(studio,sys.executable,'tools/setup_swi.py','--validate'))
if Path(state['native_root']).resolve() != native:
    sys.exit('Set up the sibling native checkout first')
output.mkdir(parents=True)
core, babel = output/'trinity', output/'babel'
launchers = {'admin_owners.pl','start_node.pl','start_local_web.pl','local_web_traffic.pl',
             'local_web_studio.pl','discovery-seed.local.pl'}
for name in run(studio,'git','ls-files','-z').strip('\0').split('\0'):
    path = Path(name)
    if name == 'examples/services/linda_service_trealla.pl':
        continue
    if name.startswith(('web/babel/','prolog/babel/','tools/babel_')) or name == 'Deployment/babel.caddy':
        copy(studio/name,babel/name)
    elif (name in ('LICENSE','tools/pinned_swi_bootstrap.pl') or
          (path.parent == Path('Deployment') and path.name in launchers) or
          (name.startswith(('examples/','img/','web/')) and (path.suffix != '.md' or 'LICENSE' in path.name))):
        copy(studio/name,core/name)
for name in run(native,'git','ls-files','-z','prolog','LICENSE','pack.pl').strip('\0').split('\0'):
    if not name.endswith('.md'):
        copy(native/name,core/'native'/name)
for file in Path(state['wasm_root']).glob('*.pl'):
    copy(file,core/'wasm'/file.name)
for name in ['LICENSE','third_party/LICENSE.txt','third_party/zlib-LICENSE','third_party/PCRE2-LICENSE.md']:
    copy(browser/name,core/'licenses/swi-wasm-node'/name)
copy(tools/'demonstrator_startup.pl',core/'demonstrator_startup.pl')
copy(tools/'START.md',core/'START.md')
notices = tools.parents[1]/'docs/verification/trinity-1.0/f5/notices'
notice_hashes = json.loads((tools/'notices.json').read_text())
for name, expected in notice_hashes.items():
    source = notices/name
    if digest(source) != expected:
        sys.exit(f'Notice mismatch: {name}')
    copy(source,core/'licenses/notices'/name)
for root in (core,babel):
    copy(studio/'ATTRIBUTION.md',root/'ATTRIBUTION.md')
    copy(native/'ATTRIBUTION.md',root/'licenses/native/ATTRIBUTION.md')
copy(studio/'LICENSE',babel/'LICENSE')
copy(native/'LICENSE',babel/'native-LICENSE')
for name in ['actors.pl','text_config.pl']:
    copy(native/'prolog/web_prolog'/name,babel/'prolog/babel'/name)
# SWI can return zero even when a load directive reported an error.
run(babel,'swipl','-q','-f','none','-s','prolog/babel/together.pl',
    '-g','thread_self(T),thread_statistics(T,errors,0)','-t','halt')
checks = []
for root in (core,babel):
    before = archive(root).stat().st_size
    stats = json.loads(run(tools,'node','minify.cjs',str(root)))
    stats['archiveBefore'] = before
    stats['archiveAfter'] = archive(root).stat().st_size
    inventory = {str(f.relative_to(root)):digest(f) for f in files(root)}
    manifest = dict(inputs=pins,engine='11.0.4',files=inventory)
    (root/'manifest.json').write_text(json.dumps(manifest,indent=2,sort_keys=True)+'\n')
    artifact = archive(root)
    checks.append(digest(artifact)+'  '+artifact.name+'\n')
    print(root.name,stats,artifact.stat().st_size,flush=True)
(output/'SHA256SUMS').write_text(''.join(checks))
