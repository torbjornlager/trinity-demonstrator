"""Replace only the explicitly retired N7 ingress routes."""
def prepare_edge(before, imports, site):
    if 'n7.elfenbenstornet.se {' in before or 'n7.elfenbenstornet.se:18444 {' in before:
        raise ValueError('N7 already has inline routes; review live configuration')
    for name in ('n7.Caddyfile', 'n7-ingress.Caddyfile'):
        directive='import /etc/caddy/'+name
        if before.splitlines().count(directive)!=1:
            raise ValueError('Expected exactly one N7 import: '+name)
        content=imports[name]
        if 'runtime has been retired' not in content or 'reverse_proxy' in content or 'forward_auth' in content:
            raise ValueError('N7 ingress must be retired before Admin activation')
        before=before.replace(directive, '')
    if 'fields {' not in before:
        raise ValueError('Expected global access-log filter')
    before=before.replace('fields {', 'fields {\n                request>uri query {\n                    delete code\n                    delete state\n                }\n                request>headers>Cookie delete\n                request>headers>Authorization delete\n                resp_headers>Set-Cookie delete', 1)
    return before+'\n'+site
