# Diagnostic only. Swap the deferred store in a disposable server.
import pathlib,sys
p=pathlib.Path(sys.argv[1])/'actors.pl'
s=p.read_text()
s=s.replace('clause(deferred(Msg), true, Ref)','stored(Msg, Ref)').replace('assertz(deferred(Msg), Ref)','save_msg(Msg, Ref)')
s+="""
store_id(Id) :- thread_self(Me),thread_property(Me,id(Id)).
save_msg(Msg,Ref) :- store_id(Id),recordz(Id,deferred(Msg),Ref).
stored(Msg,Ref) :- store_id(Id),recorded(Id,deferred(Msg),Ref).
"""
p.write_text(s)
