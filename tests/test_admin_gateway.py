"""Integration checks against a running gateway, OAuth fixture and real native nodes."""
import os,unittest
try:import httpx
except ImportError:httpx=None
ORIGIN=os.environ.get('TEST_ADMIN_ORIGIN','http://fixture.invalid')
@unittest.skipUnless(httpx and os.environ.get('TEST_ADMIN_ORIGIN'),'Run through tools/test-admin-access.py')
class GatewayTests(unittest.TestCase):
 def client(self,owner='allowed'):
  return httpx.Client(base_url='http://127.0.0.1:8080',headers={'Host':ORIGIN.split('://')[1]},cookies={'test_owner':owner},follow_redirects=False)
 def session(self,c):
  r=c.get('/session');self.assertEqual(r.status_code,200);return r.json()['csrf']
 def test_anonymous_and_header_claims_denied(self):
  with self.client('') as c:
   self.assertEqual(c.get('/nodes/n3/admin').status_code,302)
   r=c.get('/nodes/n3/admin/config',headers={'X-Auth-Request-User':'owner','X-Auth-Request-Email':'owner@example.test','X-Web-Prolog-Capabilities':'admin'})
   self.assertEqual(r.status_code,401);self.assertEqual(r.headers['cache-control'],'no-store')
 def test_provider_failure_never_reaches_native(self):
  with self.client() as c:
   csrf=self.session(c);before=c.get('/nodes/n3/admin/config').json()['timeout']
   c.cookies.set('test_owner','unavailable')
   self.assertEqual(c.post('/nodes/n3/admin/config',json={'timeout':19},headers={'Origin':ORIGIN,'X-CSRFToken':csrf}).status_code,503)
   c.cookies.set('test_owner','allowed')
   self.assertEqual(c.get('/nodes/n3/admin/config').json()['timeout'],before)
  with self.client('forbidden') as c:
   r=c.get('/nodes/n3/admin');self.assertEqual(r.status_code,403);self.assertNotIn('location',r.headers)
 def test_activity_sources(self):
  with self.client() as c:
   self.session(c)
   for suffix in ('','?source=history'):
    response=c.get('/nodes/n3/admin/activity'+suffix)
    self.assertEqual(response.status_code,200)
    self.assertIsInstance(response.json()['events'],list)
 def test_wrong_owner_and_node_denied(self):
  with self.client('other') as c:self.assertEqual(c.get('/session').status_code,403)
  with self.client('wrong-email') as c:self.assertEqual(c.get('/session').status_code,403)
  with self.client() as c:
   self.session(c)
   self.assertEqual(c.get('/nodes/n4/admin/config').status_code,403)
   self.assertEqual(c.get('/nodes/not-in-registry/admin/config').status_code,403)
 def test_native_authorization_not_loopback_fallback(self):
  with self.client() as c:
   self.session(c)
   self.assertEqual(c.get('/nodes/n3/admin/config').status_code,200)
   self.assertEqual(c.get('/nodes/noowner/admin/config',headers={'X-Web-Prolog-Capabilities':'admin','X-Web-Prolog-Internal-Proxy':'true','X-Web-Prolog-User':'owner@example.test'}).status_code,403)
 def test_misrouted_node_denied_before_mutation(self):
  with self.client() as c:
   token=self.session(c);before=c.get('/nodes/n3/admin/config').json()['timeout']
   self.assertEqual(c.get('/nodes/wrong/admin').status_code,502)
   self.assertEqual(c.post('/nodes/wrong/admin/config',json={'timeout':19},headers={'Origin':ORIGIN,'X-CSRFToken':token}).status_code,502)
   self.assertEqual(c.get('/nodes/n3/admin/config').json()['timeout'],before)
 def test_csrf_origin_and_allowed_write(self):
  with self.client() as c:
   token=self.session(c);url='/nodes/n3/admin/config';before=c.get(url).json()
   payload={'timeout':1.875}
   for headers in ({'Origin':ORIGIN},{'Origin':'https://n3.elfenbenstornet.se','X-CSRFToken':token},{'X-CSRFToken':token}):
    self.assertEqual(c.post(url,json=payload,headers=headers).status_code,403)
   self.assertEqual(c.get(url).json()['timeout'],before['timeout'])
   r=c.post(url,json=payload,headers={'Origin':ORIGIN,'X-CSRFToken':token});self.assertEqual(r.status_code,200)
   self.assertEqual(r.json()['timeout'],1.875)
   self.assertEqual(c.post(url,json={'timeout':before['timeout']},headers={'Origin':ORIGIN,'X-CSRFToken':token}).status_code,200)
 def test_session_loss_and_no_stale_permission(self):
  with self.client() as c:
   csrf=self.session(c);c.cookies.set('test_owner','')
   self.assertEqual(c.post('/nodes/n3/admin/config',json={'timeout':9},headers={'Origin':ORIGIN,'X-CSRFToken':csrf}).status_code,401)
 def test_methods_queries_assets_and_shell(self):
  with self.client() as c:
   self.session(c)
   self.assertEqual(c.get('/nodes/n3/admin/config?url=http://noowner:3053').status_code,400)
   self.assertEqual(c.put('/nodes/n3/admin/config').status_code,403) # no CSRF
   r=c.get('/nodes/n3/admin');self.assertEqual(r.status_code,200)
   self.assertIn('TRINITY_ADMIN_ACCESS',r.text);self.assertIn('/assets/admin/vendor/',r.text)
   self.assertIn("frame-ancestors 'none'",r.headers['content-security-policy'])
   self.assertEqual(c.get('/assets/admin/vendor/studio/js/admin-access.js').status_code,200)
   self.assertEqual(c.get('/assets/admin/admin.html').status_code,404)
   self.assertNotIn('access-control-allow-origin',c.get('/session').headers)
 def test_public_recovery_keeps_assets_and_apis_protected(self):
  with self.client('') as c:
   for reason in ('','&reason=logout-unconfirmed'):
    r=c.get('/signed-out?node=n3'+reason);self.assertEqual(r.status_code,200)
    self.assertIn('width=device-width',r.text);self.assertIn('Trinity',r.text)
    self.assertIn('href="/nodes/n3/admin"',r.text);self.assertIn('No operation was retried.',r.text)
    self.assertIn("script-src 'nonce-",r.headers['content-security-policy'])
    self.assertNotIn("'unsafe-inline'",r.headers['content-security-policy'])
    self.assertEqual(r.headers['cache-control'],'no-store')
   r=c.get('/signed-out?node=%3Cscript%3E');self.assertIn('href="/">Open Admin',r.text)
   self.assertNotIn('<script>',r.text);self.assertIn('>Trinity home</a>',r.text)
   self.assertEqual(c.get('/assets/admin/vendor/studio/css/admin-shell.css').status_code,401)
   self.assertEqual(c.get('/nodes/n3/admin/config').status_code,401)
 def test_logout_requires_csrf_and_flushes_session(self):
  with self.client() as c:
   token=self.session(c)
   self.assertEqual(c.get('/logout').status_code,405)
   self.assertEqual(c.post('/logout',json={},headers={'Origin':ORIGIN}).status_code,403)
   r=c.post('/logout',json={},headers={'Origin':ORIGIN,'X-CSRFToken':token});self.assertEqual(r.status_code,200)
   self.assertTrue(r.json()['logout'].startswith('/signed-out'))
if __name__=='__main__':unittest.main()
