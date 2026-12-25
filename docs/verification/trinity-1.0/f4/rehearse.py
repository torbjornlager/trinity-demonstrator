"""Local F4 rehearsal. Use a fresh scratch directory with the tagged checkout in src/."""
import hashlib, json, os, shutil, subprocess as sp, tarfile, time, urllib.request, uuid
from pathlib import Path
from datetime import datetime, timezone

def cmd(*args):
    try: return sp.check_output(args, stderr=sp.STDOUT, text=True,timeout=60).strip()
    except sp.CalledProcessError as e:
        print(e.output[-1300:])
        raise

def docker(*args):
    return cmd('docker', *args)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def digest(path):
    return sha(path.read_bytes())

def now():
    return datetime.now(timezone.utc).isoformat()

def elapsed(t):
    return round(time.monotonic()-t,3)

old = Path('src/trinity-demonstrator').resolve()
archive = Path(os.environ['ARCHIVE']).resolve()
smoke = Path(__file__).resolve().parents[1]/'r5/smoke.cjs'
previous = '836e25e47022c10e431ffb85901d07f660f1c3a6'
images = {'old':'sha256:0924ae698016e78da684f91f5846081aaa13ed0238deb11f8e8aa49c2576f00e',
          'rc':'sha256:034d9c7590f048b5d819424e417f3a65d93d0b8ff7458cb493f5bf411fb6d98c'}
assert cmd('git','-C',old,'rev-parse','HEAD') == previous
assert not cmd('git','-C',old,'status','--porcelain')
assert digest(archive)=='94ccbd42c1e120ca4849e4b78f8055c23cc9ab77438b6fc9d377dff66be4d20e'
for image in images.values():
    assert docker('image','inspect','--format','{{.Id}}',image)==image
url='http://localhost:36501'
work=Path('trial-'+uuid.uuid4().hex[:8])
work.mkdir()
print(work,flush=True)
saved=work/'snapshot'
saved.mkdir()
active=work/'active'
active.mkdir()
oldtar=saved/'previous.tar.gz'
state=json.loads((old/'.trinity/native-swi.json').read_text())
assert state['revision']=='f3360d830e67fe1ef4f35ed12c6c38a764148674'
old_smoke=work/'previous.cjs'
old_smoke.write_text(smoke.read_text().replace("git:'unknown'", "git:'"+state['revision']+"'"))
state.update(native_root='/opt/swi-prolog-node',asset_root='/tmp/trinity')
for key in ('browser_package','wasm_root'):
    state[key]=state[key].replace(str(old),'/tmp/trinity')
relocated=work/'native-swi.json'
relocated.write_text(json.dumps(state))
with tarfile.open(oldtar,'w:gz',compresslevel=1) as tar:
    for name in ['dependencies','Deployment','examples','web','tools','prolog','img','demonstrator_startup.pl','.trinity/browser-runtime',Path(state['wasm_root']).relative_to('/tmp/trinity')]:
        tar.add(old/name,'trinity/'+str(name))
    tar.add(relocated,'trinity/.trinity/native-swi.json')
assets=['web/vendor/studio/js/components/diagram.js','web/vendor/swi-wasm-node.js']
expected={'old':{f:digest(old/f) for f in assets}}
with tarfile.open(archive) as tar:
    manifest=json.load(tar.extractfile('trinity/manifest.json'))
    expected['rc']={f:manifest['files'][f] for f in assets}
assert all(expected['old'][f]!=expected['rc'][f] for f in assets)
config=active/'web-prolog.conf'
db=active/'records.pl'
def configure(limit):
    config.write_text(f"""port = 36501.
profile = actor.
auth = private.
public_url = '{url}'.
max_inflight = {limit}.
""")
configure(3)
db.write_text('inventory(books, 42).\ninventory(maps, 12).\n')
for f in (config,db):
    shutil.copyfile(f,saved/f.name)
probe=work/'probe.pl'
probe.write_text(""":- multifile user:node_started_hook/1.
user:node_started_hook(Port) :-
    node:with_node_port_context(Port,
        (node:call_current_shared_db(inventory(books,42)),
         node:call_current_shared_db(inventory(maps,12)))),
    writeln('F4 loaded inventory 42 and 12'),flush_output.
""")
report=dict(start=now(),tag=previous,images=images,inputs=manifest['inputs'],
            previous_native=state['revision'],previous_browser=json.loads((old/'dependencies/swi-wasm-node.json').read_text())['revision'],
            previous_archive=digest(oldtar),candidate_archive=digest(archive),assets=expected,stages=[])
def save():
    (work/'results.json').write_text(json.dumps(report,indent=2)+'\n')
save()
service='trinity-f4-'+work.name
container=None
def logs():
    return docker('logs',container)

def stop():
    global container
    docker('stop','-t','20',container)
    assert docker('inspect','-f','{{.State.ExitCode}}',container)=='0'
    assert 'Drained; stopping.' in logs()
    docker('rm',container)
    container=None

def start(which):
    global container
    package=oldtar if which=='old' else archive
    assert digest(package)==report['previous_archive' if which=='old' else 'candidate_archive']
    launch='set -eu; cd /tmp; sha256sum package.tar.gz; if [ ! -d trinity ]; then tar xzf package.tar.gz; fi; cd trinity; exec swipl -q -f /tmp/probe.pl -s Deployment/start_node.pl'
    container=docker('create','--name',service,'-p','127.0.0.1:36501:36501',
        '-e','WP_CONFIG=/tmp/web-prolog.conf','-e','WP_SHARED_DB_FILE=/tmp/records.pl',
        '-e','WP_LOCAL_WEB_HUB='+url,'-e','WP_DRAIN_GRACE_SECONDS=1',
        '--entrypoint','sh',images[which],'-c',launch)
    for f,name in [(package,'package.tar.gz'),(config,config.name),(db,db.name),(probe,probe.name)]:
        docker('cp',f,container+':/tmp/'+name)
    docker('start',container)

def get(path):
    with urllib.request.urlopen(url+path,timeout=4) as r:
        return r.read()

def check(which,phase,n):
    t=time.monotonic()
    stage=dict(phase=phase,started=now())
    while elapsed(t)<30:
        if docker('inspect','-f','{{.State.Running}}',container)!='true':
            raise RuntimeError(logs()[-1200:])
        try:
            if logs().count('F4 loaded inventory 42 and 12')>=n:
                get('/readyz')
                break
        except OSError:
            pass
        time.sleep(.2)
    else:
        raise RuntimeError(logs()[-1300:])
    stage['version']=json.loads(get('/version'))
    info=json.loads(get('/node_info'))
    assert info['auth']=='private' and info['profile']=='actor'
    assert docker('inspect','-f','{{.Image}}',container)==images[which]
    assert f"max_inflight_calls: [{3 if which=='old' else 4}]" in logs()
    stage['max_inflight']=3 if which=='old' else 4
    for f in (db,config):
        inside=docker('exec',container,'sha256sum','/tmp/'+f.name).split()[0]
        assert inside==digest(f)
        stage[f.name]=inside
    assert digest(db)==digest(saved/db.name)
    for name,value in expected[which].items():
        assert sha(get('/'+name[4:]))==value,name
    stage['identity_and_data_verified']=True
    stage['smoke']=json.loads(cmd('node',old_smoke if which=='old' else smoke,'7' if n==1 else '9'))
    stage['seconds']=elapsed(t)
    report['stages'].append(stage)
    save()
    print(phase,'passed',stage['seconds'],flush=True)
def restart(which,phase):
    docker('restart','-t','20',container)
    check(which,phase,2)
    assert 'Drained; stopping.' in logs()
try:
    start('old')
    check('old','baseline',1)
    t=time.monotonic()
    stop()
    configure(4)
    start('rc')
    check('rc','upgrade',1)
    report['upgrade_seconds']=elapsed(t)
    restart('rc','candidate restart')
    t=time.monotonic()
    stop()
    config.write_text('profile = invalid_f4_profile.\n')
    start('rc')
    code=docker('wait',container)
    fault=logs()
    assert code!='0' and 'invalid_f4_profile' in fault,fault[-600:]
    report['fault_exit']=code
    report['fault_log']=[l for l in fault.splitlines() if 'invalid_f4_profile' in l]
    report['fault_detected_seconds']=elapsed(t)
    docker('rm',container)
    container=None
    restore=time.monotonic()
    for f in (config,db):
        shutil.copyfile(saved/f.name,f)
    start('old')
    check('old','rollback',1)
    report['restore_seconds']=elapsed(restore)
    report['outage_to_verified_query_seconds']=elapsed(t)
    restart('old','rollback restart')
    assert report['stages'][0]['web-prolog.conf']==report['stages'][-1]['web-prolog.conf']
    report['through_restart_seconds']=elapsed(t)
    stop()
    report['finished']=now()
    save()
finally:
    if container:
        (work/'diagnostic.log').write_text(logs())
        docker('rm','-f',container)
