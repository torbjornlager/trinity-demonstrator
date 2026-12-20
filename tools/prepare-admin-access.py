#!/usr/bin/env python3
"""Render private, explicit Admin access configuration. Does not deploy or edit DNS."""
import argparse,base64,json,re,secrets,subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
p=argparse.ArgumentParser(description=__doc__);p.add_argument('--credentials',type=Path,required=True);p.add_argument('--output',type=Path,required=True);p.add_argument('--nodes',default='n3');p.add_argument('--init',action='store_true');a=p.parse_args()
a.output.mkdir(parents=True,mode=0o700,exist_ok=True);a.output.chmod(0o700)
if a.init:
 if a.credentials.exists():raise SystemExit('Credential file already exists; left unchanged')
 a.credentials.write_text(json.dumps({'owner_login':'','owner_email':'','client_id':'','client_secret':''},indent=2)+'\n');a.credentials.chmod(0o600)
 print('Created private credential template. Callback: https://admin.elfenbenstornet.se/oauth2/callback');raise SystemExit(0)
credentials=json.loads(a.credentials.read_text())
if any(not credentials.get(key) for key in ['owner_login','owner_email','client_id','client_secret']):raise SystemExit('Fill owner identity and dedicated GitHub app credentials in the private template first')
nodes=a.nodes.split(',')
if not nodes or set(nodes)-{'n1','n2','n3','n4'}:raise SystemExit('Only approved N1–N4 nodes may be selected')
registry={n:{'upstream':'http://wp_'+n+':'+str({'n1':3051,'n2':3052,'n3':3053,'n4':3055}[n]),'studio':'https://'+n+'.elfenbenstornet.se/studio'} for n in nodes}
login=credentials['owner_login'].lower();email=credentials['owner_email']
config={'origin':'https://admin.elfenbenstornet.se','oauth_url':'http://admin_oauth:4180','nodes':registry,'owners':{login:{'email':email,'principal':email,'nodes':nodes}}}
keys=a.output/'service-secrets.private.json'
if keys.exists():secret=json.loads(keys.read_text())
else:
 secret={'ADMIN_SECRET_KEY':secrets.token_urlsafe(48),'COOKIE_SECRET':base64.urlsafe_b64encode(secrets.token_bytes(32)).decode(),'REDIS_PASSWORD':secrets.token_urlsafe(32)}
 keys.write_text(json.dumps(secret));keys.chmod(0o600)
values={**secret,'OWNER_LOGIN':login,'CLIENT_ID':credentials['client_id'],'CLIENT_SECRET':credentials['client_secret'],'ADMIN_CONFIG_JSON':json.dumps(config,separators=(',',':')),'REVISION':subprocess.check_output(['git','rev-parse','--short','HEAD'],cwd=ROOT,text=True).strip()}
def substitute(value):
 if isinstance(value,dict):return {k:substitute(v) for k,v in value.items()}
 if isinstance(value,list):return [substitute(v) for v in value]
 if isinstance(value,str):return re.sub(r'(?<!\$)\$\{([A-Z_]+)\}',lambda m:values[m[1]],value)
 return value
model=substitute(json.loads((ROOT/'Deployment/compose.admin-access.json').read_text()))
path=a.output/'compose.private.json';path.write_text(json.dumps(model,indent=2)+'\n');path.chmod(0o600)
subprocess.run(['docker','compose','-f',str(path),'config','--quiet'],check=True)
(a.output/'owner-startup.private.json').write_text(json.dumps({node:{'WP_ADMIN_OWNERS':email} for node in nodes},indent=2)+'\n');(a.output/'owner-startup.private.json').chmod(0o600)
# Capture and validate a reviewable gateway extension; never reload it here.
before=subprocess.check_output(['docker','exec','deployment-caddy-1','cat','/etc/caddy/Caddyfile'],text=True)
(a.output/'caddy-before.private').write_text(before);(a.output/'caddy-before.private').chmod(0o600)
if 'admin.elfenbenstornet.se {' in before:raise SystemExit('Admin host already exists; review the live configuration manually')
candidate=before.replace('fields {','fields {\n                request>uri query {\n                    delete code\n                    delete state\n                }\n                request>headers>Cookie delete\n                request>headers>Authorization delete\n                resp_headers>Set-Cookie delete',1)
candidate+='\n'+(ROOT/'Deployment/Caddyfile.admin-access').read_text()
cp=a.output/'caddy-candidate.private';cp.write_text(candidate);cp.chmod(0o600)
subprocess.run(['docker','cp',str(cp),'deployment-caddy-1:/tmp/trinity-admin-access-candidate'],check=True,stdout=subprocess.DEVNULL)
subprocess.run(['docker','exec','deployment-caddy-1','caddy','validate','--config','/tmp/trinity-admin-access-candidate','--adapter','caddyfile'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
print('Private Compose model and captured Caddy candidate validated.')
print('Native owners must be added explicitly while preserving current policies.')
print('No service, gateway, DNS or native policy changed.')
print('Canary nodes:',','.join(nodes))
