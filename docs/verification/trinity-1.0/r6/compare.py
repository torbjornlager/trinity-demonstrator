"""Combine observed results with a separate, non-executing predicate inventory."""
import csv, json, re, sys
from pathlib import Path
from collections import defaultdict, Counter

native, browser = map(Path, sys.argv[1:3])
inventory_only = sys.argv[3:] == ['--inventory-only']
def load(f):
    return json.loads(Path(f).read_text())

def lines(f):
    return [json.loads(s) for s in Path(f).read_text().splitlines()]

def save(name, cols, rows):
    with open(name+'.csv','w',newline='') as f:
        writer=csv.writer(f,lineterminator='\n')
        writer.writerow(cols)
        writer.writerows(rows)

def outcome(r):
    if r['type']!='error':
        return r['type']
    return re.match(r'error\((\w+)',r['details'])[1]

def keyed(rows):
    d={r['id']:r for r in rows}
    assert len(d)==len(rows)
    return d

results=[]
for library in ([] if inventory_only else [False,True]):
    if library:
        cases=load(browser/'tests/fixtures/standard-library.json')['cases']
        sw=keyed(lines('plain.library'))
        ws=keyed(lines('session.jsonl'))
        chrome=load('library.json')['results']
        assert len(chrome)==226 and all(x['status']=='pass' for x in chrome)
        modes=[keyed([r for r in chrome if r['candidate']=='swi-wasm-'+m]) for m in ['worker','main']]
    else:
        cases=load('pack.json')['cases']
        sw=keyed(lines('plain.probes'))
        ws=keyed(lines('session.probes'))
        modes=[keyed([r for r in lines('browser.probes') if r['mode']==m]) for m in ['worker','main']]
    chars=keyed(lines('chars.library' if library else 'chars.probes'))
    for c in cases:
        k=c['id']
        status=[sw[k]['result'],outcome(ws[k]['result'])]
        status.extend(outcome(m[k]['observation'] if library else m[k]) for m in modes)
        results.append([k,c['goal'],*status,chars[k]['result'],c['title'] if library else ''])
    subset=results[-len(cases):]
    print('library' if library else 'features',len(subset),'distinct results',sum(len(set(r[2:6]))>1 for r in subset))
    print('native vs worker',[r[0] for r in subset if r[3]!=r[4]])
    print('worker vs main',[r[0] for r in subset if r[4]!=r[5]])
    print('chars vs native',[r[0] for r in subset if r[6]!=r[3]])
    print('SWI vs native',sum(r[2]!=r[3] for r in subset))
if not inventory_only:
    save('observations',['Case','Goal','SWI','Native WS','Worker','Main','SWI chars','Library assertion'],results)
catalog=defaultdict(lambda:defaultdict(set))
for r in lines('inventory.jsonl'):
    catalog[str(r['name']).lower() if isinstance(r['name'],bool) else r['name'],r['arity']][r['kind']].add(r['value'])
raw=load('raw.json')
for n,a in raw['Pairs']:
    catalog[n,a]['browser'].add('system')
for n,a in raw['Maths']:
    catalog[n,a]['maths'].add('expression')
matrix=(native/'docs/WEB_PROLOG_BUILTINS_ACCEPTANCE_MATRIX.md').read_text()
for line in matrix.split('## Source-Only')[0].splitlines():
    if not line.startswith('| `'):continue
    group,*routes=line[2:].split(' | ')
    for token in re.findall(r'`([^`]+)`',group):
        name,arity=token.rsplit('/',1)
        if name.startswith('('): name=name[1:-1]
        name=name.strip("'")
        span=list(map(int,arity.split('-')))
        for a in range(span[0],span[-1]+1):
            for key,route in zip(['call','session','ws'],routes):
                catalog[name,a][key].add(route)
src=(native/'prolog/web_prolog/isolation.pl').read_text()
for n,a in re.findall(r'(\w+)/(\d+)',src.split('PIs = [read/1')[1].split('],')[0]+',read/1'):
    catalog[n,int(a)]['wrapper'].add('actor_io_template')
catalog['succ',2]['wrapper'].add('integer_relations')
if (native/'prolog/web_prolog/portable_reader.pl').exists():
    for arity in [2,3]:
        catalog['term_string',arity]['wrapper'].add('portable_reader')
cols=['native','browser','arithmetic','maths','family','profile','pattern','wrapper','call','session','ws']
rows=[]
for (n,a),r in sorted(catalog.items()):
    rows.append([n+'/'+str(a)]+[', '.join(sorted(r[k])) for k in cols])
save('predicates',['Indicator','SWI system or index','WASM system or index','SWI arithmetic','WASM arithmetic','Family','Minimum profile','Policy pattern','Wrapper','Documented call','Documented toplevel','Documented WS'],rows)
print('catalog',len(rows),{k:sum(bool(r[k]) for r in catalog.values()) for k in cols})
print('system',sum(bool(r['native']&{'iso','system'}) for r in catalog.values()),len(raw['Pairs']))
