:- use_module('/opt/swi-prolog-node/prolog/web_prolog/node.pl').
:- use_module('/opt/swi-prolog-node/prolog/web_prolog/actor_api.pl').
:- use_module(library(prolog_wrap)).
:- use_module(library(http/json)).
:- use_module(library(mallocinfo)).
:- dynamic cohort/3.
inc(K) :- flag(K,N,N+1).
lost(stale(early)) :- !,inc(early_drop).
lost(stale(late)) :- !,inc(late_drop).
lost(ping(_,_)) :- !,inc(ping_drop).
lost(pong(_,_)) :- !,inc(pong_drop).
lost(_) :- inc(other_drop).
seen(P,stale(K)) :- !,inc(K),
    (actors:resolve_actor_thread(P,_) -> inc(reassigned);true),
    pid_utils:pid_local(P,Id),
    (current_predicate(actors:retired_id/2),actors:retired_id(Id,_) ->
       (K==early -> inc(early_held);inc(late_held));true).
seen(_, _).
 :- dynamic role/2.
note(Role) :-
    (nb_current(worker_role,_) -> true
    ;thread_self(T),thread_property(T,id(Id)),assertz(role(Id,Role)),nb_setval(worker_role,Role)).
boundary :-
    inc(waits), statistics(local,Cap), statistics(localused,Used),
    flag(max_cap,Old,max(Cap,Old)), flag(max_use,U,max(Used,U)),
    (do_trim, Cap>1572864, node_worker_stacks:oversized ->
        trim_stacks,inc(trims)
    ; true).
observe_reader_trim :-
    ( nb_current(worker_role,reader) -> inc(reader_trims) ; true ).
install :-
    wrap_predicate(worker_stack_policy:oversized,track_reader,Check,(Check,user:observe_reader_trim)),
    wrap_predicate(distribution:remote_ws_reader(_,_,_),reader,R,(user:note(reader),R)),
    wrap_predicate(node_ws:ws_relay_loop(_,_,_,_),relay,L,(user:note(relay),L)),
    wrap_predicate(node_ws:ws_build_bare_options(_,_,_,_),inbound,F,(user:note(inbound),F)),
    wrap_predicate(node_worker_stacks:relay_get_message(_,_),sample,Wrap,(user:boundary,Wrap)),
    wrap_predicate(node_ws:ws_build_bare_options(_,_,_,_),bare,U,(U,user:inc(bare))),
    wrap_predicate(actors:make_ref(_),explicit,Z,(Z,user:inc(explicit))),
    wrap_predicate(actors:undelivered_event(_P,M),lost,W,(user:lost(M),W)),
    wrap_predicate(node_ws:ws_send_message(P,X),seen,V,(user:seen(P,X),V)).
metric(Lines,K,V):-once((member(L,Lines),split_string(L," \t"," \t",[K,X,"kB"]))),number_string(V,X).
stats(P,N,B) :- (predicate_property(actors:P,number_of_clauses(N)) -> predicate_property(actors:P,size(B));N=0,B=0).
 :- dynamic do_trim/0.
snapshot(Info) :-
    thread_property(T,status(running)),
    catch((thread_statistics(T,global,GCap), thread_statistics(T,local,LCap), thread_statistics(T,trail,TCap), Size is GCap+LCap+TCap,thread_statistics(T,stacks,[G,L]),
           thread_statistics(T,trailused,Tr),thread_property(T,id(Id)),
           U is G+L+Tr,(role(Id,Role)->true;Role=other),Info=_{role:Role,id:Id,capacity:Size,global:GCap,local:LCap,trail:TCap,used:U}),_,fail).
sample(Start,I,Phase) :-
    findall(Item,snapshot(Item),Stacks),
    statistics(modules,Mods),statistics(functors,Funs),statistics(codes,Codes),
    get_time(T),DT is T-Start,
    read_file_to_string('/proc/self/status',Text,[]),split_string(Text,"\n","",Lines),
    metric(Lines,"VmRSS:",RSS),metric(Lines,"RssAnon:",Anon),metric(Lines,"VmHWM:",Peak),
    with_mutex('$make_id',(stats(retired_id(_,_),Q,B),stats(active_number(_,_),L,C),
      distribution:issued_id_trie(Ids),trie_property(Ids,value_count(N)),trie_property(Ids,size(H)))),
    Size is B+C,statistics(process_cputime,CPU),statistics(atoms,Atoms),statistics(atom_space,AS),
    statistics(threads,Threads),statistics(clauses,Clauses),mallinfo(Heap),
    aggregate_all(count,actors:monitor(_,_,_),Mon),aggregate_all(count,actors:pid_thread(_,_),Live),
    aggregate_all(count,node_lifetime:cpu_account(_,_,_,_),Accounts),
    findall(K-V,(member(K,[reader_trims,waits,trims,max_cap,max_use,bare,explicit,ping_drop,pong_drop,other_drop,early,late,early_drop,late_drop,reassigned,early_held,late_held,early_sent,late_sent,errors,done]),flag(K,V,V)),Pairs),
    dict_create(F,_,Pairs),
    '$local_atoms'(highest,High),D=F.put(_{stacks:Stacks,modules:Mods,functors:Funs,codes:Codes,highest:High,phase:Phase,seconds:DT,batches:I,rss:RSS,anon:Anon,peak:Peak,held:Q,reserved:L,pid_bytes:Size,trie_count:N,trie_bytes:H,cpu:CPU,atoms:Atoms,atom_bytes:AS,threads:Threads,clauses:Clauses,heap:Heap,monitors:Mon,live:Live,accounts:Accounts}),
    with_output_to(string(JSON),json_write_dict(current_output,D,[width(0)])),
    format('OBS ~s~n',[JSON]),flush_output.
launch(Peer,Self,Tag,P,Ref) :-
    ((mixed_mode -> 0 is Tag mod 2 ; true) -> Opt=true ; Opt=Ref),
    spawn(echo(Self,Tag),P,[node(Peer),monitor(Opt),link(false),
      src_text("echo(Parent,Tag) :- forall(between(1,5,I),receive({ping(Tag,I) -> send(Parent,pong(Tag,I))})).")]),
    (Opt==true -> Ref=P ; integer(Ref),between(1000000000,9999999999,Ref)).
finish(P,Tag,Ref) :-
    forall(between(1,5,I),receive({pong(Tag,I) -> true},[timeout(4),on_timeout(throw(missing(Tag,I)))])),
    receive({down(P,Ref,Reason) -> true},[timeout(4),on_timeout(throw(no_down(Tag)))]),
    (integer(Ref) -> actors:retired_id(Ref,_) ; Ref==P),
    (Reason==true -> inc(done);throw(exit(Tag,Reason))).
batch(Peer,Me,I,P) :-
    A is 2*I-1,B is A+1,
    launch(Peer,Me,A,P,First),launch(Peer,Me,B,R,Second),
    forall(between(1,5,J),(send(P,ping(A,J)),send(R,ping(B,J)))),
    finish(P,A,First),finish(R,B,Second).
probes(S,P,Delay) :-
    get_time(T),assertz(cohort(S,P,T)),send(P,stale(early)),inc(early_sent),
    Past is S-Delay,
    (cohort(Past,Old,At),T-At>=min(600,Delay-0.3) -> retract(cohort(Past,Old,At)),send(Old,stale(late)),inc(late_sent);true).
pace(Target) :- get_time(T),Wait is Target-T,(Wait>0 -> sleep(Wait);true).
loop(Start,Secs,Rate,Delay,Peer) :-
    self(Me),pace(Start),sample(Start,0,start),Total is Secs*Rate,
    forall(between(1,Total,I),(
      get_time(T0), (catch(batch(Peer,Me,I,P),E,(format(user_error,'batch ~d: ~q~n',[I,E]),fail)) -> true;inc(errors)),
      get_time(T1),Micros is round(1000000*(T1-T0)),format('LAT ~d~n',[Micros]),
      pace(Start+I/Rate),
      (0 is I mod Rate -> S is I div Rate,
         (nonvar(P) -> probes(S,P,Delay);true),
         (0 is S mod 15 -> sample(Start,I,load);true);true))),
    writeln(work_done),flush_output,read(drain),
    sleep(2),sample(Start,Total,drained),
    retractall(cohort(_,_,_)),garbage_collect,garbage_collect_clauses,garbage_collect_atoms,sleep(1),sample(Start,Total,gc),
    sleep(5),sample(Start,Total,final),

    sleep(4),sample(Start,Total,after).
:- dynamic mixed_mode/0.
main :-
    read(config(Port,Peer,In,Out)),
    node(Port,[profile(actor),max_ws_commands_per_window(100000),max_session_spawns_per_window(100000),sandbox(blacklist),auth(open),actor_trace_peer(Peer),
       bearer_token(Peer,In,[execute,internal_transport]),peer_transport_tokens([Peer-Out])]),
    install,writeln(ready),flush_output,
    read(run(Start,Secs,Rate,Delay)),loop(Start,Secs,Rate,Delay,Peer).
