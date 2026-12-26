"""Run after tools/setup_swi.py. Each snapshot uses a fresh loopback node."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

ENTRY = Path(__file__).resolve().parents[1] / 'Deployment/start_node.pl'
SWIPL = os.environ.get('STARTUP_TEST_SWIPL') or shutil.which('swipl')

# Launcher key, native Admin field, original managed default, override.
SETTINGS = [
    ('timeout', 'timeout', 10, 4.5),
    ('time_limit', 'time_limit', 300, 75.5),
    ('idle_limit', 'idle_limit', 300, 90),
    ('cache_size', 'cache_size', 100, 25),
    ('cache_ttl', 'cache_ttl', 300, 120.5),
    ('max_inflight', 'max_inflight_calls', 3, 5),
    ('max_sessions_per_principal', 'max_sessions_per_principal', 8, 6),
    ('max_ws_actors_per_principal', 'max_ws_actors_per_principal', 16, 12),
    ('rate_window_seconds', 'rate_window_seconds', 60, 45),
    ('max_calls_per_window', 'max_call_requests_per_window', 120, 80),
    ('max_spawns_per_window', 'max_session_spawns_per_window', 120, 85),
    ('max_ws_commands_per_window', 'max_ws_commands_per_window', 1000, 750),
    ('max_term_bytes', 'max_term_text_bytes', 32768, 16384),
    ('max_load_text_bytes', 'max_load_text_bytes', 131072, 98304),
    ('max_ws_frame_bytes', 'max_ws_frame_bytes', 262144, 196608),
    ('max_admin_json_bytes', 'max_admin_json_bytes', 65536, 49152),
]
# Use the launcher's resolver and the same Admin projection as /admin/config.
# Supply only a loopback socket. No service or credentials survive the process.
SNAPSHOT = """
    use_module(library(socket)), use_module(library(http/json)),
    load_web_prolog, load_config_file, resolve_config([_,_,options-Opts]),
    tcp_socket(S), tcp_bind(S,ip(127,0,0,1):Port), tcp_listen(S,5),
    node:node(Port,[tcp_socket(S)|Opts]),
    node_runtime_state:with_node_port_context(Port,node_admin:current_admin_config(C)),
    json_write_dict(current_output,C), halt
"""


class ResourceStartup(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.config = self.root / 'web-prolog.conf'

    def launch(self, check=False, **settings):
        env = dict(PATH=os.environ['PATH'], HOME=str(self.root))
        if 'WP_NATIVE_STATE' in os.environ:
            env['WP_NATIVE_STATE'] = os.environ['WP_NATIVE_STATE']
        env.update({'WP_' + k.upper(): str(v) for k, v in settings.items()})
        cmd = [SWIPL, '-q', '-f', 'none']
        if check:
            env['WP_CHECK'] = '1'
            cmd += ['-s', str(ENTRY)]
        else:
            cmd += ['-l', str(ENTRY), '-g', SNAPSHOT, '-t', 'halt(1)']
        return subprocess.run(cmd, env=env, cwd=self.root, text=True,
                              capture_output=True, timeout=15)

    def snapshot(self, **settings):
        result = self.launch(**settings)
        self.assertEqual(result.returncode, 0, result.stderr)
        return json.loads(result.stdout)

    def test_defaults_and_restart(self):
        for profile in ('actor', 'isobase', 'isotope'):
            data = self.snapshot(profile=profile)
            for _, field, default, _ in SETTINGS:
                self.assertEqual(data[field], default, field)
        self.config.write_text(''.join(f'{k} = {v}.\n' for k, _, _, v in SETTINGS))
        for _ in range(2):
            data = self.snapshot()
            for _, field, _, value in SETTINGS:
                self.assertEqual(data[field], value, field)
        data = self.snapshot(**{k: d for k, _, d, _ in SETTINGS})
        for _, field, default, _ in SETTINGS:
            self.assertEqual(data[field], default, field)

    def test_alias_and_session_timers(self):
        self.config.write_text('rate_window = 28.\n')
        self.assertEqual(self.snapshot()['rate_window_seconds'], 28)
        self.config.write_text('rate_window_seconds = 42.\n')
        data = self.snapshot(rate_window=31, time_limit='infinite', idle_limit='infinite')
        self.assertEqual(data['rate_window_seconds'], 31)
        self.assertEqual(data['time_limit'], 'infinite')
        self.assertEqual(data['idle_limit'], 'infinite')
        data = self.snapshot(rate_window=31, rate_window_seconds=32)
        self.assertEqual(data['rate_window_seconds'], 32)

    def test_config_check(self):
        result = self.launch(check=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        for _, field, default, _ in SETTINGS:
            self.assertIn(f'{field}: [{default}]', result.stdout)
        for key, value in [('cache_ttl', 'infinite'), ('time_limit', 0),
                           ('idle_limit', -1), ('max_ws_frame_bytes', 1.5),
                           ('max_sessions_per_principal', 0)]:
            with self.subTest(key=key):
                result = self.launch(check=True, **{key: value})
                self.assertNotEqual(result.returncode, 0)
                self.assertIn('WP_' + key.upper(), result.stderr)


if __name__ == '__main__':
    unittest.main()
