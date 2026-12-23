"""Generate Prototype C from the Princeton WordNet 3.0 Prolog files."""
import collections
import functools
import json
import math
from pathlib import Path
import re
import sys

source = Path(sys.argv[1])
dest = Path(__file__).resolve().parents[1] / 'web/babel/atlas/data'
dest.mkdir(exist_ok=True)
words = collections.defaultdict(list)
parents = collections.defaultdict(set)
gloss = {}

def rows(name, pattern):
    with (source / ('wn_' + name + '.pl')).open(encoding='latin1') as f:
        for line in f:
            if not line.startswith(name+'(1'):
                continue
            key, value = re.fullmatch(pattern, line.strip()).groups()
            yield int(key), value.replace("''", "'").replace('\\\\','\\')

for k,w in rows('s',r"s\((1\d+),\d+,'(.*)',n,\d+,\d+\)\."):
    words[k].append(w)
for k,g in rows('g',r"g\((1\d+),'(.*)'\)\."):
    gloss[k] = g
for relation in ('hyp','ins'):
    for k,p in rows(relation,relation+r"\((1\d+),(1\d+)\)\."):
        parents[k].add(int(p))

@functools.lru_cache(None)
def path(k):
    if k==100001740:
        return (k,)
    # Shortest path, then stable ID order to break ties.
    return min((path(p) for p in parents[k]),key=lambda t:(len(t),t[-1]))+(k,)

def save(file, value):
    (dest/file).write_text(json.dumps(value,ensure_ascii=False,separators=(',',':'))+'\n')

assert len(words)==82115 and set(words)==set(gloss)
levels = collections.defaultdict(list)
for k in words:
    levels[len(path(k))-1].append(k)
assert len(levels)==19
atlas = []
for d in range(len(levels)):
    ids = sorted(levels[d], key=lambda k:path(k)[:-1]+(words[k][0].lower(),k))
    # Cut the longer axis in proportion to the number of descendant rooms.
    # A cut near the middle at a branch boundary keeps districts together.
    n=len(ids)
    width=round(math.sqrt(n*1.48)*100)
    height=round(n*10000/width)
    boxes=[]
    def divide(lo,hi,x,y,w,h):
        count=hi-lo
        if count==1:
            assert min(w,h)>24
            boxes.append([x,y,w,h])
            return
        mid=(lo+hi)//2
        def score(i):
            a,b=path(ids[i-1]),path(ids[i])
            common=next(j for j in range(len(a)) if a[j]!=b[j])
            return common,abs(i-mid)
        span=count//6
        m=min(range(mid-span,mid+span+1),key=score)
        if w>h:
            cut=round(w*(m-lo)/count)
            divide(lo,m,x,y,cut,h)
            divide(m,hi,x+cut,y,w-cut,h)
        else:
            cut=round(h*(m-lo)/count)
            divide(lo,m,x,y,w,cut)
            divide(m,hi,x,y+cut,w,h-cut)
    divide(0,n,0,0,width,height)
    assert sum(w*h for x,y,w,h in boxes)==width*height
    rooms=[]
    for k,box in zip(ids,boxes):
        ps=sorted(parents[k],key=lambda p:(len(path(p)),p))
        assert not ps or ps[0]==path(k)[-2]
        rooms.append([k,words[k],ps,*box])
    atlas.append([width,height,rooms])
    save(str(d)+'.json',[gloss[k] for k in ids])
save('tower.json',atlas)
print('Multiple parents',sum(len(p)>1 for p in parents.values()))
print('Puppy',[(k,words[k][0]) for k in path(101322604)])
print('Largest floor',max(map(len,levels.values())))
