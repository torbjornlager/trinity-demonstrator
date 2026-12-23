from pathlib import Path
import sys,re
d=Path(sys.argv[1])
for file,anchor in [('pc','pc(Group,Seat,Client,State,Pending) :-'),('together','group(Players,Trip,Audio) :-'),('registry','registry(Parties) :-')]:
 s=(d/(file+'.pl')).read_text()
 start=s.index('    receive({',s.index(anchor))
 end=s.index('\n\n',start)
 arms=s[start:end].split('receive({\n')[1].split('\n    }')[0].split('\n    ;   ')
 heads=[]; handlers=[]
 for arm in arms:
  head,body=arm.strip().split(' ->',1)
  tag=head.split('(')[0]
  heads.append(head+' -> Tag='+tag)
  handlers.append('Tag == '+tag+' ->'+body)
 timeout=', [timeout(20),on_timeout(Tag=stop)]' if file=='pc' else ''
 replacement='    receive({\n        '+'\n    ;   '.join(heads)+'\n    }'+timeout+'),\n    (   '+'\n    ;   '.join(handlers)+'\n    ).'
 (d/(file+'.pl')).write_text(s[:start]+replacement+s[end:])
