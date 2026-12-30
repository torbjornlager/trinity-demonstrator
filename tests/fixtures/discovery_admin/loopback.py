"""Loopback only, for a disposable fixture with synthetic data."""
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import sys,subprocess,threading,base64,json,pathlib,mimetypes
from urllib.parse import urlsplit

# Serve the Studio assets from this checkout so a real browser node can
# report its load to the isolated N3. Never mount a workspace into Docker.
web=pathlib.Path('web')
assets={'/studio':web/'studio.html','/img/spider-agent.png':pathlib.Path('img/spider-agent.png')}
for file in (web/'vendor').rglob('*'):
    if file.is_file():
        assets['/'+str(file.relative_to(web))]=file
wasm=pathlib.Path('.trinity/browser-runtime/current/web/wasm')
for file in wasm.glob('*.pl'):
    assets['/wasm/'+file.name]=file
for filename in ['swipl-bundle.js','swi_wasm_actor_worker.js']:
    assets['/'+filename]=web/filename

d=pathlib.Path(sys.argv[1])
port=int(sys.argv[2])
host=f'127.0.0.1:{port}'
child=subprocess.Popen(['docker','exec','-i',(d/'gateway').read_text().strip(),'python','-u','-c','''
import json,sys,http.client,base64
for line in sys.stdin:
    try:
        method,path,headers,body=json.loads(line)
        c=http.client.HTTPConnection('127.0.0.1',8080,timeout=18)
        c.request(method,path,base64.b64decode(body),headers)
        r=c.getresponse()
        print(json.dumps([r.status,r.getheaders(),base64.b64encode(r.read()).decode()]))
        c.close()
    except Exception as e:
        print(json.dumps([502,[],str("")]))
'''],stdin=subprocess.PIPE,stdout=subprocess.PIPE)
lock=threading.Lock()
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*a):pass
    def do_GET(self):
        if self.headers.get('Host')!=host or not self.path.startswith('/'):return self.send_error(403)
        if self.command=='POST' and self.headers.get('Origin')!='http://'+host:return self.send_error(403)
        route=urlsplit(self.path).path
        if self.command=='GET' and (route in assets or route=='/examples_index'):
            if route in assets:
                body=assets[route].read_bytes()
                content_type=mimetypes.guess_type(str(assets[route]))[0] or 'application/octet-stream'
            else:
                body=b'{"programs":[],"statecharts":[]}'
                content_type='application/json'
            self.send_response(200)
            self.send_header('Content-Type',content_type)
            self.send_header('Content-Length',str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        n=int(self.headers.get('Content-Length',0))
        if not 0<=n<=16384:return self.send_error(413)
        cmd=[self.command,self.path,dict(self.headers),base64.b64encode(self.rfile.read(n)).decode()]
        with lock:
            child.stdin.write(json.dumps(cmd).encode()+b'\n')
            child.stdin.flush()
            status,headers,data=json.loads(child.stdout.readline())
        self.send_response(status)
        for k,v in headers:
            if k.lower() not in ('server','date','connection','content-length'):self.send_header(k,v)
        body=base64.b64decode(data)
        self.send_header('Content-Length',str(len(body)))
        self.end_headers()
        self.wfile.write(body)
    do_POST=do_GET
server=ThreadingHTTPServer(('127.0.0.1',port),Handler)
server.timeout=1
while d.exists() and not (d/'stop').exists() and child.poll() is None:server.handle_request()
child.terminate()
