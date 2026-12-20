from pathlib import Path
import sys,unittest,os,subprocess,shutil
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
from admin_access_edge import prepare_edge
class EdgeReplacement(unittest.TestCase):
    def setUp(self):
        self.before='log { format filter { fields {} } }\nimport /etc/caddy/n7.Caddyfile\nimport /etc/caddy/n7-ingress.Caddyfile\n'
        self.imports={n:'respond "N7 runtime has been retired" 503' for n in ('n7.Caddyfile','n7-ingress.Caddyfile')}
    def test_retired_ingress_replaced_and_callback_logs_redacted(self):
        result=prepare_edge(self.before,self.imports,'ADMIN SITE')
        self.assertNotIn('import /etc/caddy/n7',result)
        self.assertIn('delete code',result);self.assertIn('request>headers>Cookie delete',result)
        self.assertTrue(result.endswith('ADMIN SITE'))
    def test_active_runtime_refused(self):
        for name in self.imports:
            imports=dict(self.imports);imports[name]='reverse_proxy wp_n7:18087'
            with self.assertRaises(ValueError):prepare_edge(self.before,imports,'ADMIN SITE')
    def test_missing_or_duplicate_import_refused(self):
        for before in (self.before.replace('import /etc/caddy/n7.Caddyfile',''),self.before+'import /etc/caddy/n7.Caddyfile\n'):
            with self.assertRaises(ValueError):prepare_edge(before,self.imports,'ADMIN SITE')
class StartupOwners(unittest.TestCase):
    def test_owner_options_require_explicit_setting(self):
        exe=os.environ.get('SWIPL') or shutil.which('swipl')
        if not exe:self.skipTest('SWI-Prolog unavailable')
        module=Path(__file__).resolve().parents[1]/'Deployment/admin_owners.pl'
        command=[exe,'-q','-f','none','-s',str(module),'-g','admin_owner_options(O),writeq(O),halt']
        for value,expected in [('', '[]'),('owner@example.test','[owner(\'owner@example.test\')]'),(' one,two ,','[owner(one),owner(two)]')]:
            env={**os.environ,'WP_ADMIN_OWNERS':value}
            r=subprocess.run(command,env=env,capture_output=True,text=True)
            self.assertEqual(r.returncode,0,r.stderr);self.assertEqual(r.stdout,expected)
if __name__=='__main__':unittest.main()
