import json, os
from pathlib import Path
from urllib.parse import urlsplit
BASE=Path(__file__).resolve().parents[2]
CONFIG=json.loads(os.environ['ADMIN_CONFIG_JSON']) if 'ADMIN_CONFIG_JSON' in os.environ else json.loads(Path(os.environ['ADMIN_CONFIG_FILE']).read_text())
TESTING=os.environ.get('ADMIN_GATEWAY_TESTING')=='1'
u=urlsplit(CONFIG['origin'])
if u.scheme not in (['http','https'] if TESTING else ['https']) or not u.hostname or u.username or u.password or u.path not in ('','/') or u.query or u.fragment:
    raise ValueError('Admin origin must be an HTTPS origin')
oauth=urlsplit(CONFIG['oauth_url'])
if oauth.scheme not in ('http','https') or not oauth.hostname or oauth.username or oauth.password or oauth.path not in ('','/') or oauth.query or oauth.fragment:
    raise ValueError('OAuth service must be a fixed service origin')
ORIGIN=CONFIG['origin'].rstrip('/')
ALLOWED_HOSTS=[u.hostname]
SECRET_KEY=Path(os.environ['ADMIN_SECRET_KEY_FILE']).read_text().strip() if 'ADMIN_SECRET_KEY_FILE' in os.environ else os.environ['ADMIN_SECRET_KEY']
if len(SECRET_KEY)<40: raise ValueError('Set a dedicated Django secret')
DEBUG=False
ROOT_URLCONF='Deployment.admin_gateway.urls'
WSGI_APPLICATION='Deployment.admin_gateway.wsgi.application'
INSTALLED_APPS=['django.contrib.contenttypes','django.contrib.sessions']
MIDDLEWARE=['django.middleware.security.SecurityMiddleware','Deployment.admin_gateway.middleware.ResponseMiddleware','django.contrib.sessions.middleware.SessionMiddleware','Deployment.admin_gateway.middleware.OwnerMiddleware','django.middleware.csrf.CsrfViewMiddleware']
DATABASES={'default':{'ENGINE':'django.db.backends.sqlite3','NAME':os.environ.get('ADMIN_SESSION_DB','/state/sessions.sqlite3')}}
SESSION_ENGINE='django.contrib.sessions.backends.db'
SESSION_COOKIE_NAME='trinity_admin_session' if TESTING else '__Host-trinity_admin_session'
SESSION_COOKIE_SECURE=not TESTING
SESSION_COOKIE_HTTPONLY=True
SESSION_COOKIE_SAMESITE='Lax'
SESSION_COOKIE_AGE=3600
SESSION_COOKIE_DOMAIN=None
CSRF_USE_SESSIONS=True
CSRF_TRUSTED_ORIGINS=[]
CSRF_FAILURE_VIEW='Deployment.admin_gateway.views.csrf_failure'
SECURE_PROXY_SSL_HEADER=None
SECURE_CONTENT_TYPE_NOSNIFF=True
SECURE_REFERRER_POLICY='no-referrer'
X_FRAME_OPTIONS='DENY'
DATA_UPLOAD_MAX_MEMORY_SIZE=1048576
UI_ROOT=Path(os.environ.get('ADMIN_UI_ROOT',str(BASE/'web'))).resolve()
DEFAULT_AUTO_FIELD='django.db.models.AutoField'
LOGGING={'version':1,'disable_existing_loggers':False,'handlers':{'safe':{'class':'logging.StreamHandler'}},'loggers':{'django.request':{'handlers':['safe'],'level':'CRITICAL','propagate':False},'django.security':{'handlers':['safe'],'level':'CRITICAL','propagate':False},'admin.audit':{'handlers':['safe'],'level':'INFO','propagate':False}}}
for name,node in CONFIG['nodes'].items():
    import re
    if not re.fullmatch(r'[a-z][a-z0-9_-]{0,31}',name): raise ValueError('Invalid registry node ID')
    target=urlsplit(node['upstream']);studio=urlsplit(node['studio'])
    if target.scheme not in ('http','https') or not target.hostname or target.username or target.password or target.query or target.fragment or target.path not in ('','/'):
        raise ValueError('Upstream must be a fixed service origin')
    if studio.hostname in ('localhost','127.0.0.1','::1') or (studio.hostname or '').endswith('.localhost'):raise ValueError('Native Admin Host must not use a loopback exception')
    if studio.scheme not in (['http','https'] if TESTING else ['https']) or not studio.hostname or studio.username or studio.password or studio.query or studio.fragment:
        raise ValueError('Invalid Studio destination')
if not CONFIG['owners']: raise ValueError('An explicit owner allowlist is required')
for login,owner in CONFIG['owners'].items():
    if not login or not owner.get('email') or not owner.get('principal') or not owner.get('nodes') or set(owner['nodes'])-set(CONFIG['nodes']):
        raise ValueError('Incomplete owner mapping')
