import httpx
import logging
from django.conf import settings
from django.http import JsonResponse, HttpResponseRedirect
from django.middleware.csrf import rotate_token

def error(code,status): return JsonResponse({'error':code},status=status)

class OwnerMiddleware:
    def __init__(self,get_response):self.get_response=get_response
    def __call__(self,request):
        # Never trust proxy/identity headers from the caller. Probe the fixed
        # OAuth service directly; it verifies its own server-side session.
        if request.get_host()!=settings.CONFIG['origin'].split('://',1)[1].rstrip('/'):
            return error('invalid_host',400)
        from urllib.parse import urlsplit
        request.META['wsgi.url_scheme']=urlsplit(settings.ORIGIN).scheme
        public=request.path in ('/healthz','/signed-out')
        if not public:
            try:
                with httpx.Client(timeout=5,follow_redirects=False,trust_env=False) as client:
                    response=client.get(settings.CONFIG['oauth_url'].rstrip('/')+'/oauth2/auth',headers={'Cookie':request.headers.get('Cookie','')})
            except httpx.HTTPError:return error('authentication_unavailable',503)
            if response.status_code not in (200,202):
                request.session.flush()
                if response.status_code==403:return error('owner_access_denied',403)
                if response.status_code==401:
                    if request.method=='GET' and request.path.startswith('/nodes/') and request.path.endswith('/admin'):
                        from urllib.parse import quote
                        return HttpResponseRedirect('/oauth2/start?rd='+quote(settings.ORIGIN+request.path,safe=''))
                    return error('authentication_required',401)
                return error('authentication_unavailable',503)
            login=response.headers.get('X-Auth-Request-User','').lower()
            email=response.headers.get('X-Auth-Request-Email','')
            owner=settings.CONFIG['owners'].get(login)
            if not owner or email.lower()!=owner['email'].lower():
                logging.getLogger('admin.audit').warning('admin_auth_denied login_allowed=%s email_present=%s email_matches=%s', bool(owner), bool(email), bool(owner and email.lower()==owner['email'].lower()))
                request.session.flush();return error('owner_access_denied',403)
            identity=login+'\n'+email.lower()
            if request.session.get('owner')!=identity:
                previous=request.session.get('owner')
                request.session.flush();rotate_token(request)
                shell=request.method=='GET' and request.path.startswith('/nodes/') and request.path.endswith('/admin')
                if request.method not in ('GET','HEAD') or (previous and not shell):
                    return error('session_changed_reload_required',403)
                request.session['owner']=identity
            request.admin_owner=owner;request.admin_login=login
            if request.method not in ('GET','HEAD') and request.headers.get('Origin')!=settings.ORIGIN:
                return error('origin_rejected',403)
        return self.get_response(request)

class ResponseMiddleware:
    def __init__(self,get_response):self.get_response=get_response
    def __call__(self,request):
        response=self.get_response(request)
        response['Cache-Control']='no-store'
        response['X-Frame-Options']='DENY'
        response['Referrer-Policy']='no-referrer'
        response['X-Content-Type-Options']='nosniff'
        if 'Content-Security-Policy' not in response:
            response['Content-Security-Policy']="default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
        return response
