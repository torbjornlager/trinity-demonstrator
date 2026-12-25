import json,sys
from pathlib import Path
src=Path(__file__).with_name("source.pl").read_text()
cases=[dict(id=k+'-'+str(i),title=g,goal=g) for k,v in json.loads(Path('features.json').read_text()).items() for i,g in enumerate(v,1)]
Path('fixture.pl').write_text(src)
Path('pack.json').write_text(json.dumps(dict(source=src,cases=cases)))
