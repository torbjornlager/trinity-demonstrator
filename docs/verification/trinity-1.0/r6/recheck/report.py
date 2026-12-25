"""Cross-check every result by case ID, keeping reader modes distinct."""
import csv, json, re
from pathlib import Path

def read(path, mode=None):
    rows = [json.loads(s) for s in Path(path).read_text().splitlines()]
    rows = [r for r in rows if mode is None or r['mode']==mode]
    result = {}
    for row in rows:
        key = row['id']
        assert key not in result, key
        value = row.get('result',row)
        if isinstance(value,dict):
            status=value['type']
            if status=='error':
                status=re.match(r'error\((\w+)',value['details'])[1]
        else:
            status=value
        result[key]=status
    return result

rows=[]
for suite in ['pack','library']:
    cases=json.loads(Path(suite+'.json').read_text())['cases']
    ids={c['id'] for c in cases}
    columns=[read(suite+'.default'),read(suite+'.chars')]
    for lang in ['portable','swi']:
        stem=suite+'.'+lang
        columns += [read(stem+'.native'),read(stem+'.browser','worker'),read(stem+'.browser','main')]
    columns.append(read(suite+'.expanded'))
    assert all(set(c)==ids for c in columns)
    for c in cases:
        k=c['id']
        rows.append([k,c['goal'],*[col[k] for col in columns]])
with open('comparison.csv','w',newline='') as f:
    w=csv.writer(f,lineterminator='\n')
    w.writerow(['Case','Goal','SWI','SWI chars','Portable native','Portable worker','Portable main','SWI native','SWI worker','SWI main','SWI expanded'])
    w.writerows(rows)
for label,cols in [('portable',(4,5,6)),('swi',(7,8,9)),('expanded vs swi',(10,7)),('plain vs swi',(2,7)),('chars vs portable',(3,4))]:
    diffs=[row[0] for row in rows if len({row[i] for i in cols})>1]
    print(label,len(rows),len(diffs),diffs)

# Keep the fixture fixed. Agreement on an unexpected error is not a pass.
assert len(rows)==335 and len({r[0] for r in rows})==335
for row in rows:
    assert row[4]==row[5]==row[6] and row[7]==row[8]==row[9],row
    if row[0].startswith('STDLIB-'):
        assert row[4]==row[7]=='success',row
    if row[7]!=row[10]:
        assert row[10]=='existence_error' and row[7]=='success',row
        assert any(p in row[1] for p in ['maplist(', 'countall(', 'self(', 'make_ref(']),row
    if row[0] in ['terms-6','terms-7','extensions-9']:
        assert row[4]=='representation_error' and row[7]=='success',row
    if row[0]=='libraries-28':
        assert row[4]=='type_error' and row[7]=='failure',row
    if row[0] in ['text-26','text-27','text-43','source-8','source-9']:
        assert row[4]==row[3] and row[7]==row[2],row

boundary=[]
for lang in ['portable','swi']:
    for path in ['native','worker','main']:
        f='boundaries.'+lang+('.native' if path=='native' else '.browser')
        records=[json.loads(line) for line in Path(f).read_text().splitlines()]
        records=[r for r in records if r.get('mode','native')==path]
        assert [r['id'] for r in records]==[r['id'] for r in json.loads(Path('boundaries.json').read_text())['cases']]
        for record in records:
            name=record['id']
            result=record.get('result',record)
            expected={'zero-answer':'portable_term','cycle-answer':'cyclic_term'}.get(name)
            if expected:
                assert result['type']=='error' and 'representation_error('+expected+')' in result['details'],record
            else:
                assert result['type']=='success',record
            boundary.append([lang,path,name,expected or 'success'])
with open('boundaries.csv','w',newline='') as f:
    w=csv.writer(f,lineterminator='\n')
    w.writerow(['Language','Runtime','Check','Outcome'])
    w.writerows(boundary)
print('Boundary checks passed',len(boundary))
