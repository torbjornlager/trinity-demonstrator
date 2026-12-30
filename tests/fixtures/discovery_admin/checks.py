import sys
import httpx
import fixture_settings
from django.test import Client
origin=fixture_settings.origin
c=Client(enforce_csrf_checks=True,HTTP_HOST='n7.example.test')
base='/nodes/n0/admin'
def expect(r,status=200):
    assert r.status_code==status,(r.status_code,r.content[:180])
    return r
token=expect(c.get('/session')).json()['csrf']
assert expect(c.get('/session')).json()['nodes'][0]['href']==base
assert b'TRINITY_ADMIN_ACCESS' in expect(c.get(base)).content
expect(c.get(base+'/tokens'),405)
expect(c.get('/nodes/n3/admin/sites'),405)
print('N0 shell and native configuration identity check passed')
def get(route):return expect(c.get(base+'/'+route)).json()
def post(route,data,status=200):
    r=c.post(base+'/'+route,data,content_type='application/json',HTTP_ORIGIN=origin,HTTP_X_CSRFTOKEN=token)
    return expect(r,status).json()
def query(goal):
    r=httpx.get('http://n0:3060/call',params=dict(goal='('+goal+')',template='('+goal+')',format='json',offset=0,limit=2000))
    assert r.status_code==200,(r.status_code,r.text[:200])
    return r.json()['data']
def public_sites():
    return httpx.get('http://n0:3060/discovery/sites').json()
def register():return {r['id']:r for r in get('register')['rows']}
def public_register():return query('node_tier(Id,Tier)')

doc=get('sites')
cached=httpx.get('http://n0:3060/discovery/sites')
assert httpx.get('http://n0:3060/discovery/sites',headers={'If-None-Match':cached.headers['etag']}).status_code==304
assert doc==public_sites() and len(doc['sites'])==25
print('25 sites, revision',doc['revision'])
nodes=register()
print('Register:',list(nodes))
def command(key,action):
    return dict(id=key,registration=nodes[key]['registration'],action=action)
if sys.argv[1]=='initial':
    assert post('register',command('n0','probe'))=={'result':'queued'}
    post('register',command('n0','deregister'),409)
    post('register',dict(command('localhost:3981','deregister'),registration='previous-registration'),409)
    assert 'localhost:3981' in register()
    assert post('register',command('localhost:3981','deregister'))=={'result':'removed'}
    assert len(public_register())==1
    site=dict(doc['sites'][0])
    site.pop('id')
    post('sites',dict(revision=1,action='add',site=dict(site,lat=92)),400)
    post('sites',dict(revision=1,action='add',site=dict(site,url='invalid')),400)
    new=post('sites',dict(revision=1,action='add',site=dict(site,name='Added')))
    assert new==public_sites() and len(new['sites'])==26
    key=new['sites'][-1]['id']
    post('sites',dict(revision=1,action='delete',id=key),409)
    new=post('sites',dict(revision=2,action='delete',id=key))
    assert new==public_sites() and len(new['sites'])==25
    new=post('sites',dict(revision=3,action='edit',id='s0',site=dict(site,note="Tjörn – edited")))
    assert new==public_sites()
    print('Register controls, add, conflict, delete and edit passed')
assert public_sites()['sites'][0]['note']=='Tjörn – edited'
print('Saved changes present')
