import os
import fixture_settings
import httpx
from django.core.wsgi import get_wsgi_application
from wsgiref.simple_server import make_server
from pathlib import Path

gateway=get_wsgi_application()
def app(env,start):
    path=env['PATH_INFO']
    if path=='/discovery-hub':
        data=Path('/app/web/discovery-hub.html').read_bytes()
        data=data.replace(b'https://n7.elfenbenstornet.se/nodes/n0/admin',b'/nodes/n0/admin')
        # Both the standalone globe and Studio's iframe must use the fixture.
        data=data.replace(b'https://n0.elfenbenstornet.se',os.environ['FIXTURE_ORIGIN'].encode())
        start('200 OK',[('Content-Type','text/html; charset=utf-8')])
        return [data]
    if path in ['/call','/discovery/sites','/browser-node-ready']:
        if path=='/browser-node-ready':
            r=httpx.post('http://n3:3053'+path,headers={'X-Trinity-Browser':env.get('HTTP_X_TRINITY_BROWSER','')})
        else:
            r=httpx.get('http://n0:3060'+path+'?'+env['QUERY_STRING'],headers={'If-None-Match':env.get('HTTP_IF_NONE_MATCH','')})
        headers=[('Content-Type','application/json')]
        if 'etag' in r.headers:
            headers.extend([('ETag',r.headers['etag']),('Cache-Control','no-cache')])
        start(str(r.status_code)+' '+r.reason_phrase,headers)
        return [r.content]
    if path in ['/nodes/n0/admin','/nodes/n3/admin']:
        def send(status, headers, *args):
            return start(status,[(k,v) for k,v in headers if k.lower()!='content-length'],*args)
        data=b''.join(gateway(env,send))
        data=data.replace(b'https://n0.example.test/discovery-hub',b'/discovery-hub')
        return [data.replace(b'https://n3.example.test/studio',b'/studio?node=swi-wasm')]
    return gateway(env,start)
make_server('0.0.0.0',8080,app).serve_forever()
