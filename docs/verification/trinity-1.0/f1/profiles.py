"""Run inside the isolated qualification container, from the extracted Trinity directory."""
import json, os, subprocess, time, urllib.request
for profile in ('isobase','isotope','actor'):
    base = 'http://localhost:36501'
    env = dict(os.environ, WP_PORT='36501', WP_PROFILE=profile, WP_AUTH='private',
               WP_PUBLIC_URL=base, WP_DRAIN_GRACE_SECONDS='1')
    cmd = ['swipl','-q','-f','none','-s','Deployment/start_node.pl']
    subprocess.run(cmd,env=dict(env,WP_CHECK='1'),check=True,stdout=subprocess.DEVNULL)
    with subprocess.Popen(cmd,env=env,stdout=subprocess.DEVNULL) as node:
        try:
            for _ in range(60):
                if node.poll() is not None:
                    raise RuntimeError('Node stopped during startup')
                try:
                    with urllib.request.urlopen(base+'/version',timeout=3) as r:
                        assert json.load(r)['swipl']=='11.0.4'
                    break
                except OSError:
                    time.sleep(.25)
            else:
                raise TimeoutError(profile)
            with urllib.request.urlopen(base+'/node_info',timeout=5) as r:
                info=json.load(r)
            assert info['profile']==profile and info['auth']=='private'
            assert info['principal_execution'] is False
            print(profile,info['auth'],'anonymous execution denied',flush=True)
        finally:
            node.terminate()
            assert node.wait(timeout=15)==0
