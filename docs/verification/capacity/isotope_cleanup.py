"""Run with the unpacked Trinity directory as the sole argument."""
import hashlib
import json
import os
from pathlib import Path
import secrets
import signal
import subprocess
import sys
import tempfile
import time
from urllib.parse import urlencode
from urllib.request import build_opener, ProxyHandler, Request

GOAL = """
load_web_prolog, use_module(library(socket)), use_module(library(http/json)),
resolve_config([_,_,options-Opts]), tcp_socket(S),
tcp_bind(S,ip(127,0,0,1):Port), tcp_listen(S,128), read(key(K)),
node:node(Port,[tcp_socket(S),bearer_token(sample,K,[execute])|Opts]),
writeln(Port), flush_output, repeat, read(sample),
actors:actor_admission_counts(L,R),
aggregate_all(count,node_limits:principal_limit_resource(_,isotope_session,_,_),C),
aggregate_all(count,node_session:isotope_session_owner(_,_),O),
aggregate_all(count,node_session:isotope_loaded_text(_,_),T),
aggregate_all(count,(node_session:isotope_session(_,Q),message_queue_property(Q,size(_))),N),
aggregate_all(count,(node_session:isotope_session(_,Q),thread_peek_message(Q,down(_,_,_))),D),
node_runtime_state:with_node_port_context(Port,node_admin:current_admin_runtime(A)),
get_dict(sessions,A,Rows),length(Rows,M),
json_write_dict(current_output,_{live:L,reserved:R,charged:C,owners:O,
    source_records:T,queues:N,down:D,admin_rows:M},[width(0)]),
nl, flush_output, fail
"""


def run(child):
    def read(term):
        child.stdin.write(term + '.\n')
        child.stdin.flush()
        return json.loads(child.stdout.readline())

    key = secrets.token_hex(32)
    port = read(f"key('{key}')")
    http = build_opener(ProxyHandler({}))

    def request(action, **args):
        url = f'http://127.0.0.1:{port}/toplevel_{action}'
        data = json.dumps(args).encode()
        headers = {'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'}
        if action == 'poll':
            data = urlencode(dict(args, timeout=1)).encode()
            headers['Content-Type'] = 'application/x-www-form-urlencoded'
        with http.open(Request(url, data, headers), timeout=5) as response:
            return json.load(response)

    samples = {}
    start = time.monotonic()

    def sample(label):
        row = read('sample')
        samples[label] = dict(row, seconds=round(time.monotonic() - start, 3))
        return row

    base = sample('fresh')
    pids = []
    for wave in range(1, 4):
        pids.extend(request('spawn', options='[]')['pid'] for _ in range(2))
        sample(f'active_{wave}')
        time.sleep(3)
        row = sample(f'idle_{wave}')
        assert row == base, row
    time.sleep(5)
    assert sample('before_poll') == base
    for index, pid in enumerate(pids):
        reply = request('poll', pid=pid)
        assert reply['type'] == 'down' and reply['pid'] == pid, reply
        if index == 0:
            assert sample('one_polled') == base
    assert sample('all_polled') == base
    return samples


if __name__ == '__main__':
    root = Path(sys.argv[1]).resolve()
    digest = hashlib.sha256((root / 'manifest.json').read_bytes()).hexdigest()
    with tempfile.TemporaryDirectory() as tmp:
        env = dict(PATH=os.environ['PATH'], HOME=tmp, WP_AUTH='private',
                   WP_LANGUAGES='portable', WP_PROFILE='isotope', WP_IDLE_LIMIT='2')
        command = ['swipl', '-q', '-f', 'none', '-l', str(root / 'Deployment/start_node.pl'),
                   '-g', GOAL, '-t', 'halt(1)']
        with subprocess.Popen(command, cwd=tmp, env=env, text=True,
                              stdin=subprocess.PIPE, stdout=subprocess.PIPE) as node:
            try:
                signal.signal(signal.SIGALRM, lambda *_: sys.exit('Timed out'))
                signal.alarm(45)
                print(json.dumps(dict(manifest=digest, samples=run(node)), indent=2))
            finally:
                signal.alarm(0)
                node.kill()
