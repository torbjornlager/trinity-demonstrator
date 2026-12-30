import json,mimetypes,re,secrets,logging,base64
from html import escape
from pathlib import Path
from urllib.parse import urlsplit
import httpx
from django.conf import settings
from django.http import JsonResponse,HttpResponse,FileResponse,HttpResponseRedirect
from django.middleware.csrf import get_token
from .middleware import error
AUDIT=logging.getLogger('admin.audit')
HUB_ENDPOINTS={'register':{'GET','POST'},'sites':{'GET','POST'}}
ENDPOINTS={'config':{'GET','POST'},'principals':{'GET','POST'},'runtime':{'GET'},'activity':{'GET'},'metrics':{'GET'},'doctor':{'GET'},'posture':{'GET'},'maintenance':{'GET','POST'},'reclaim':{'POST'},'tokens':{'GET','POST','DELETE'}}

def csrf_failure(request,reason=''):return error('csrf_rejected_reload_required',403)
def health(request):return JsonResponse({'status':'ready'})
def signed_out(request):
    node=request.GET.get('node','')
    destination='/nodes/'+node+'/admin' if node in settings.CONFIG['nodes'] else '/'
    message='Sign out could not be confirmed. Restore connectivity and retry sign out from Admin.' if request.GET.get('reason')=='logout-unconfirmed' else 'Sign in again or restore your node permissions, then reopen Admin.'
    nonce=secrets.token_urlsafe(24)
    styles='\n'.join((settings.UI_ROOT/'vendor/studio/css'/name).read_text() for name in ('studio-fonts.css','studio-theme.css','admin-shell.css','admin-access-ended.css'))
    preferences=(settings.UI_ROOT/'vendor/wp-client/preferences.js').read_text()
    appearance="""var controls=document.getElementById('adminTheme');
function apply(){WPClient.preferences.apply(document,adminPreferences.resolvedTheme(),adminPreferences.ui());controls.querySelectorAll('[data-theme]').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.theme===adminPreferences.theme()));});}
controls.addEventListener('click',function(e){var b=e.target.closest('[data-theme]');if(b){adminPreferences.setTheme(b.dataset.theme);apply();}});
adminPreferences.onSystemChange(apply);window.addEventListener('storage',apply);apply();"""
    studio=settings.CONFIG['nodes'][node]['studio'] if node in settings.CONFIG['nodes'] else 'https://trinity.elfenbenstornet.se/'
    logo=base64.b64encode((settings.UI_ROOT.parent/'img/spider-agent.png').read_bytes()).decode('ascii')
    values={'NONCE':nonce,'STYLES':styles,'PREFERENCES':preferences,'APPEARANCE':appearance,'LOGO':logo,'MESSAGE':escape(message),'DESTINATION':escape(destination,quote=True),'STUDIO':escape(studio,quote=True),'STUDIO_LABEL':('Open Discovery Hub' if node=='n0' else 'Open Studio') if node in settings.CONFIG['nodes'] else 'Trinity home'}
    template=(settings.UI_ROOT/'admin-access-ended.html').read_text()
    # One substitution pass keeps reflected text from becoming a template marker.
    html=re.sub(r'__(NONCE|STYLES|PREFERENCES|APPEARANCE|LOGO|MESSAGE|DESTINATION|STUDIO|STUDIO_LABEL)__',lambda match:values[match[1]],template)
    response=HttpResponse(html)
    response['Content-Security-Policy']="default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'; img-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
    return response

def owner_node(request,node):
    if node not in settings.CONFIG['nodes'] or node not in request.admin_owner['nodes']:return None
    return settings.CONFIG['nodes'][node]

def node_identity(response,registry):
    try:
        advertised=urlsplit(response.json()['self_url']);expected=urlsplit(registry['studio'])
        def origin(url):return (url.scheme.lower(),url.hostname.lower(),url.port or (443 if url.scheme=='https' else 80))
        return origin(advertised)==origin(expected)
    except (ValueError,TypeError,KeyError,AttributeError):return False

def upstream(request,node,path):
    registry=owner_node(request,node)
    if registry is None:return error('node_access_denied',403)
    # Construct every header ourselves. No caller auth, cookie, capability,
    # forwarding or internal-proxy header ever reaches the native node.
    headers={'Host':urlsplit(registry['studio']).netloc,'X-Web-Prolog-User':request.admin_owner['principal'],'Accept':'application/json'}
    if request.method!='GET':headers['Content-Type']='application/json'
    try:
        with httpx.Client(timeout=15,follow_redirects=False,trust_env=False) as client:
            base=registry['upstream'].rstrip('/')
            qualification=client.get(base+'/admin/config',headers=headers) if path!='/admin/config' or request.method!='GET' else None
            if qualification is not None:
                if qualification.status_code in (401,403):return error('native_access_denied',403)
                if qualification.status_code!=200:return error('node_unavailable',503)
                if not node_identity(qualification,registry):return error('node_identity_mismatch',502)
            response=client.request(request.method,base+path,headers=headers,content=request.body if request.method!='GET' else None,params=request.GET if request.GET else None)
    except httpx.HTTPError:return error('node_unavailable',503)
    if response.status_code>=400:
        return error('native_access_denied' if response.status_code in (401,403) else 'native_request_failed',response.status_code if response.status_code in (400,401,403,404,409,413,429) else 502)
    if response.status_code!=200:return error('unexpected_native_response',502)
    if path=='/admin/config' and not node_identity(response,registry):return error('node_identity_mismatch',502)
    # Metrics is the one text protocol; never relay native cookies or HTML.
    if path=='/admin/metrics':
        if not response.headers.get('content-type','').startswith('text/plain'):return error('unreadable_native_response',502)
        return HttpResponse(response.content,content_type='text/plain; charset=utf-8')
    # Other replies are JSON only; native errors are not reflected.
    try:payload=response.json()
    except ValueError:return error('unreadable_native_response',502)
    if request.method!='GET':
        token_id=payload.get('id','') if path=='/admin/tokens' and isinstance(payload,dict) else ''
        if not isinstance(token_id,str) or not re.fullmatch(r'[A-Za-z0-9_-]{1,128}',token_id):token_id='-'
        AUDIT.info('admin_action account=%s node=%s method=%s route=%s token_id=%s status=success',request.admin_login,node,request.method,path,token_id)
    return JsonResponse(payload,safe=isinstance(payload,dict))

def api(request,node,endpoint):
    if node=='n0':
        methods=HUB_ENDPOINTS.get(endpoint,set())
        path='/admin/'+endpoint
    elif endpoint=='version':methods={'GET'};path='/version'
    else:methods=ENDPOINTS.get(endpoint,set());path='/admin/'+endpoint
    if request.method not in methods:return error('method_not_allowed',405)
    if request.method in ('POST','DELETE') and request.content_type!='application/json' and request.method=='POST':return error('json_required',415)
    if request.method=='DELETE':
        if set(request.GET)!={'id'} or len(request.GET.getlist('id'))!=1 or not re.fullmatch(r'[A-Za-z0-9_-]{1,128}',request.GET['id']):return error('invalid_token_id',400)
    elif endpoint=='activity' and request.GET:
        if list(request.GET)!=['source'] or request.GET.getlist('source')!=['history']:
            return error('query_not_allowed',400)
    elif request.GET:return error('query_not_allowed',400)
    if request.method=='POST' and len(request.body)>(16384 if node=='n0' else 1048576):return error('body_too_large',413)
    return upstream(request,node,path)

def session(request):
    if request.method!='GET':return error('method_not_allowed',405)
    return JsonResponse({'account':request.admin_login,'nodes':[{'id':node,'label':node.upper(),'href':'/nodes/'+node+'/admin'} for node in request.admin_owner['nodes']], 'csrf':get_token(request)})

def logout(request):
    if request.method!='POST':return error('method_not_allowed',405)
    try:
        body=json.loads(request.body or b'{}')
        if not isinstance(body,dict):return error('invalid_logout_request',400)
        node=body.get('node',request.admin_owner['nodes'][0])
        if node not in request.admin_owner['nodes']:return error('node_access_denied',403)
        with httpx.Client(timeout=5,follow_redirects=False,trust_env=False) as client:
            ended=client.get(settings.CONFIG['oauth_url'].rstrip('/')+'/oauth2/sign_out',headers={'Cookie':request.headers.get('Cookie','')},params={'rd':settings.ORIGIN+'/signed-out'})
    except (httpx.HTTPError,ValueError,TypeError):return error('logout_unconfirmed',503)
    if ended.status_code not in (302,303):return error('logout_unconfirmed',503)
    request.session.flush()
    response=JsonResponse({'logout':'/signed-out?node='+node})
    cookie='test_owner' if settings.TESTING else '__Host-trinity_admin_oauth'
    response.delete_cookie(cookie,path='/',samesite='Lax')
    return response

def home(request):
    if request.method!='GET':return error('method_not_allowed',405)
    return HttpResponseRedirect('/nodes/'+request.admin_owner['nodes'][0]+'/admin')

def shell(request,node):
    if request.method!='GET':return error('method_not_allowed',405)
    registry=owner_node(request,node)
    if registry is None:return error('node_access_denied',403)
    check=upstream(request,node,'/admin/config')
    if check.status_code!=200:return check
    nonce=secrets.token_urlsafe(24)
    config={'node':node,'apiBase':'/nodes/'+node,'session':'/session','logout':'/logout','signedOut':'/signed-out?node='+node,'studio':registry['studio']}
    bootstrap='<script nonce="'+nonce+'">window.TRINITY_ADMIN_ACCESS='+json.dumps(config,separators=(',',':')).replace('<','\\u003c')+';</script>'
    html=(settings.UI_ROOT/('admin-discovery.html' if node=='n0' else 'admin.html')).read_text()
    html=html.replace('href="/admin/tabler.min.css"','href="/assets/admin/tabler.min.css"')
    for prefix in ('src="/vendor/','href="/vendor/','src="/img/','href="/img/'):
        html=html.replace(prefix,prefix.split('="')[0]+'="/assets/admin/'+prefix.split('="/')[1])
    html=re.sub(r'<(script|style)(?=[\s>])',lambda m:m.group(0)+' nonce="'+nonce+'"',html)
    html=html.replace('<head>','<head>'+bootstrap,1)
    response=HttpResponse(html)
    response['Content-Security-Policy']="default-src 'self'; script-src 'self' 'nonce-"+nonce+"'; style-src 'self' 'nonce-"+nonce+"'; style-src-attr 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
    return response

def asset(request,path):
    if request.method!='GET':return error('method_not_allowed',405)
    allowed=path=='tabler.min.css' or path=='img/spider-agent.png' or path=='vendor/wp-client/preferences.js' or path.startswith(('vendor/studio/css/','vendor/studio/js/admin-','vendor/fonts/'))
    root=settings.UI_ROOT.parent/'img' if path.startswith('img/') else settings.UI_ROOT
    file=(root/(path[4:] if path.startswith('img/') else path)).resolve()
    if '..' in Path(path).parts or not allowed or not file.is_relative_to(root) or not file.is_file():return error('not_found',404)
    return FileResponse(file.open('rb'),content_type=mimetypes.guess_type(file.name)[0] or 'application/octet-stream')
