#!/usr/bin/env python3
"""Build an isolated native/OAuth-stub/gateway fixture. No live services or OAuth secrets."""
import json,secrets,socket,subprocess,sys,time,os,atexit
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];work=ROOT/'.trinity/admin-access-tests';work.mkdir(mode=0o700,parents=True,exist_ok=True)
def run(*args,**kw):return subprocess.check_output(args,cwd=ROOT,stderr=subprocess.PIPE,**kw)
with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
origin='http://127.0.0.1:'+str(port)
config={'origin':origin,'oauth_url':'http://admin-access-oauth:4180','nodes':{'n3':{'upstream':'http://admin-access-native:3053','studio':'http://n3.test.invalid/studio'},'n4':{'upstream':'http://admin-access-native:3053','studio':'http://n4.test.invalid/studio'},'noowner':{'upstream':'http://admin-access-noowner:3053','studio':'http://noowner.test.invalid/studio'}},'owners':{'owner':{'email':'owner@example.test','principal':'owner@example.test','nodes':['n3','noowner','wrong']}}}
config['nodes']['wrong']={'upstream':'http://admin-access-native:3053','studio':'http://wrong.test.invalid/studio'}
(work/'config.json').write_text(json.dumps(config));(work/'secret').write_text(secrets.token_urlsafe(48));(work/'secret').chmod(0o600)
(work/'Dockerfile').write_text('FROM trinity-local:admin-gateway\nCOPY --chown=10001:10001 .trinity/admin-access-tests/config.json .trinity/admin-access-tests/secret /config/\nCOPY tests/test_admin_gateway.py /app/test_admin_gateway.py\n')
# .trinity is excluded from normal build contexts: assemble the small fixture context.
import shutil
shutil.copy(ROOT/'tests/test_admin_gateway.py',work/'test_admin_gateway.py')
(work/'Dockerfile').write_text('FROM trinity-local:admin-gateway\nCOPY --chown=10001:10001 config.json secret /config/\nCOPY test_admin_gateway.py /app/test_admin_gateway.py\n')
# Only replace fixtures owned by this harness; never stop a namesake service.
for name in ['admin-access-gateway','admin-access-oauth','admin-access-native','admin-access-noowner']:
 try:owner=run('docker','inspect','--format','{{index .Config.Labels "org.trinity.fixture"}}',name,text=True).strip()
 except subprocess.CalledProcessError:continue
 if owner!='admin-access':raise SystemExit('Fixture name collision: '+name)
 run('docker','stop',name);run('docker','rm',name)
try:run('docker','network','create','--label','org.trinity.fixture=admin-access','trinity-admin-access-tests')
except subprocess.CalledProcessError:pass
run('docker','build','-f','Deployment/admin_gateway/Dockerfile','-t','trinity-local:admin-gateway','.')
run('docker','build','-t','trinity-local:admin-access-fixture',str(work))
# Native fixture exercises the real startup-owner option.
(work/'Dockerfile.native').write_text('FROM trinity-local:admin-principals-release-35b2a4a\nCOPY Deployment/start_node.pl Deployment/admin_owners.pl Deployment/browser_activity.pl /app/Deployment/\nCOPY web/ /app/web/\n')
if not os.environ.get('ADMIN_NATIVE_ROOT'):run('docker','build','-f',str(work/'Dockerfile.native'),'-t','trinity-local:admin-access-native','.')
host_native=os.environ.get('ADMIN_NATIVE_ROOT')
if host_native:
 state=Path(os.environ.get('WP_NATIVE_STATE',str(ROOT/'.trinity/native-swi.json')))
 if Path(json.loads(state.read_text())['native_root']).resolve()!=Path(host_native).resolve():raise SystemExit('Pinned native state does not match ADMIN_NATIVE_ROOT')
 for name,owner in [('admin-access-native','owner@example.test'),('admin-access-noowner','')]:
  with socket.socket() as sock:sock.bind(('0.0.0.0',0));native_port=sock.getsockname()[1]
  env={**os.environ,'WP_NODE_ROOT':str(Path(host_native).resolve()),'WP_AUTH':'open','WP_ACK_PUBLIC':'yes','WP_PROFILE':'actor','WP_PORT':str(native_port),'WP_ADMIN_OWNERS':owner,'WP_PUBLIC_URL':'http://'+('n3' if name=='admin-access-native' else 'noowner')+'.test.invalid','WP_ASSET_ROOT':str(ROOT)}
  log=(work/(name+'.log')).open('wb')
  child=subprocess.Popen([os.environ.get('SWIPL','swipl'),'-q','-f','none','Deployment/start_node.pl'],cwd=ROOT,env=env,stdout=log,stderr=log)
  atexit.register(child.terminate)
  for n in config['nodes'].values():
   if n['upstream']=='http://'+name+':3053':n['upstream']='http://host.docker.internal:'+str(native_port)
 (work/'config.json').write_text(json.dumps(config))
 run('docker','build','-t','trinity-local:admin-access-fixture',str(work))
else:
 for name,owner in [('admin-access-native','owner@example.test'),('admin-access-noowner','')]:
  run('docker','run','-d','--label','org.trinity.fixture=admin-access','--name',name,'--network','trinity-admin-access-tests','-e','WP_AUTH=open','-e','WP_ACK_PUBLIC=yes','-e','WP_PROFILE=actor','-e','WP_PORT=3053','-e','WP_ADMIN_OWNERS='+owner,'-e','WP_PUBLIC_URL=http://'+('n3' if name=='admin-access-native' else 'noowner')+'.test.invalid','-e','WP_ASSET_ROOT=/app','--entrypoint','swipl','trinity-local:admin-access-native','-q','-f','none','/app/Deployment/start_node.pl')
fake="""from http.server import BaseHTTPRequestHandler,HTTPServer
class H(BaseHTTPRequestHandler):
 def log_message(self,*a):pass
 def do_GET(self):
  if self.path.startswith('/oauth2/sign_out'):
   self.send_response(302);self.send_header('Location','/signed-out');self.end_headers();return
  cookie=self.headers.get('Cookie','')
  if 'test_owner=unavailable' in cookie:self.send_response(503);self.end_headers();return
  if 'test_owner=forbidden' in cookie:self.send_response(403);self.end_headers();return
  if 'test_owner=wrong-email' in cookie:
   self.send_response(202);self.send_header('X-Auth-Request-User','owner');self.send_header('X-Auth-Request-Email','other@example.test');self.end_headers();return
  mode='allowed' if 'test_owner=allowed' in cookie else 'other' if 'test_owner=other' in cookie else ''
  self.send_response(202 if mode else 401)
  if mode:self.send_header('X-Auth-Request-User','owner' if mode=='allowed' else 'someone-else');self.send_header('X-Auth-Request-Email','owner@example.test')
  self.end_headers()
HTTPServer(('0.0.0.0',4180),H).serve_forever()
"""
run('docker','run','-d','--label','org.trinity.fixture=admin-access','--name','admin-access-oauth','--network','trinity-admin-access-tests','--entrypoint','python','trinity-local:admin-gateway','-c',fake)
run('docker','run','-d','--label','org.trinity.fixture=admin-access','--name','admin-access-gateway','--add-host','host.docker.internal:host-gateway','--network','trinity-admin-access-tests','-p','127.0.0.1:'+str(port)+':8080','-e','ADMIN_CONFIG_FILE=/config/config.json','-e','ADMIN_SECRET_KEY_FILE=/config/secret','-e','ADMIN_GATEWAY_TESTING=1','-e','TEST_ADMIN_ORIGIN='+origin,'trinity-local:admin-access-fixture')
for _ in range(60):
 try:
  import urllib.request
  with urllib.request.urlopen(origin+'/healthz',timeout=2) as r:assert r.status==200
  break
 except Exception:time.sleep(.5)
else:raise RuntimeError('Gateway fixture did not become ready')
# Native startup and owner policy must be ready before executing assertions.
for node,expected in [('n3',200),('noowner',403)]:
 for _ in range(60):
  code="import httpx,os;c=httpx.Client(headers={'Host':os.environ['TEST_ADMIN_ORIGIN'].split('://')[1]},cookies={'test_owner':'allowed'});print(c.get('http://127.0.0.1:8080/nodes/%s/admin/config').status_code)"%node
  if run('docker','exec','admin-access-gateway','python','-c',code,text=True).strip()==str(expected):break
  time.sleep(.25)
 else:raise RuntimeError('Native fixture did not become ready: '+node+' (expected '+str(expected)+', observed '+run('docker','exec','admin-access-gateway','python','-c',code,text=True).strip()+'). Host-native mode needs a non-loopback Docker-to-host peer; use the Docker-native fixture on Docker Desktop.')
result=subprocess.run(['docker','exec','admin-access-gateway','python','test_admin_gateway.py'],cwd=ROOT)
(work/'origin').write_text(origin)
print('Isolated gateway fixture:',origin)
print('OAuth is a local stub; real GitHub qualification is still required.')
if result.returncode==0 and os.environ.get('ADMIN_RUN_BROWSER')=='1':
 result=subprocess.run(['node','tests/wasm/admin_access.cjs'],cwd=ROOT,env={**os.environ,'ADMIN_GATEWAY_ORIGIN':origin})
 if result.returncode==0:
  result=subprocess.run(['node','tests/wasm/admin_overview.cjs'],cwd=ROOT,env={**os.environ,'ADMIN_GATEWAY_ORIGIN':origin})
 if result.returncode==0:
  result=subprocess.run(['node','tests/wasm/admin_doctor.cjs'],cwd=ROOT,env={**os.environ,'ADMIN_GATEWAY_ORIGIN':origin})
 if result.returncode==0:
  result=subprocess.run(['node','tests/wasm/admin_finishing.cjs'],cwd=ROOT,env={**os.environ,'ADMIN_GATEWAY_ORIGIN':origin})
sys.exit(result.returncode)
