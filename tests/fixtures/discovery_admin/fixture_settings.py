"""Local integration probe with a synthetic owner and a test-only OAuth service."""
import json, os, secrets, threading
from http.server import BaseHTTPRequestHandler, HTTPServer
import django, httpx
from django.core.management import call_command

class OAuth(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def do_GET(self):
        assert self.path=='/oauth2/auth'
        self.send_response(202)
        self.send_header('X-Auth-Request-User','editor')
        self.send_header('X-Auth-Request-Email','editor@example.test')
        self.end_headers()

oauth=HTTPServer(('127.0.0.1',0),OAuth)
threading.Thread(target=oauth.serve_forever,daemon=True).start()
origin=os.environ.get('FIXTURE_ORIGIN','http://n7.example.test')
cfg=dict(origin=origin,oauth_url='http://127.0.0.1:%s'%oauth.server_port,
         nodes={'n3':dict(upstream='http://n3:3053',studio='https://n3.example.test/studio'),
                'n0':dict(upstream='http://n0:3060',studio='https://n0.example.test/discovery-hub')},
         owners={'editor':dict(email='editor@example.test',principal='editor@example.test',nodes=['n0','n3'])})
os.environ.update(ADMIN_CONFIG_JSON=json.dumps(cfg),ADMIN_SECRET_KEY=secrets.token_urlsafe(48))
django.setup()
call_command('migrate',interactive=False,verbosity=0)
