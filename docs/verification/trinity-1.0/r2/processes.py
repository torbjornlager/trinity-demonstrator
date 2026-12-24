from pathlib import Path
import subprocess as sp, socket, select, time, os
if not __debug__: raise RuntimeError("Run with Python assertions enabled")
here=Path(__file__).resolve().parent
children=[]
env={k:v for k,v in os.environ.items() if not k.startswith(('WP_','TRINITY_','SWI_WASM_'))}
def start(fixture, goal):
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        port=sock.getsockname()[1]
    command=f"node:node({port},[profile(actor),auth(open)]),use_module('{here/fixture}',[]),{goal}"
    p=sp.Popen(['swipl','-f','none','-q','-s','load.pl','-g',command,'-t','halt'],env=env,stdin=sp.PIPE,stdout=sp.PIPE,text=True)
    children.append(p)
    return p,port
def read(p):
    if not select.select([p.stdout],[],[],12)[0]:raise TimeoutError(p.pid)
    line=p.stdout.readline().strip()
    if not line:raise RuntimeError(('process exited',p.wait(timeout=2)))
    return line
def write(p,s):
    p.stdin.write(s+'\n')
    p.stdin.flush()
def counts():
    write(server,'count')
    return tuple(map(int,read(server).split()))
try:
    server,b=start('server.pl','r2_receiver:serve')
    assert read(server)=='ready'
    initial=counts()
    assert initial[0]==0
    client,a=start('client.pl',f"r2_sender:exercise('http://localhost:{b}')")
    print('Separate SWI processes',server.pid,client.pid,'initial ws/pid/owner counts',initial)
    for mode in ['guard','timeout']:
        assert read(client)=='live '+mode
        live=counts()
        print(mode,'live',live,flush=True)
        assert live[0]==1 and live[1]>initial[1]
        write(client,'go')
        assert read(client)=='retired '+mode
        deadline=time.monotonic()+5
        while (end:=counts())!=initial and time.monotonic()<deadline: time.sleep(.025)
        print(mode,'reply, down/3, sender monitor and route cleanup OK, receiver counts',end,flush=True)
        assert end==initial
        write(client,'ok')
    assert client.wait(timeout=5)==0
    write(server,'done')
    assert server.wait(timeout=5)==0
finally:
    for p in children:
        if p.poll() is None:p.terminate()
        p.wait(timeout=5)
