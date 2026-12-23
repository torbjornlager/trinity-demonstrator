:- module(stack_sampler,[start/0]).

start :- thread_create(sample,_,[detached(true)]).
sample :-
    sleep(10),
    thread_self(Self),
    findall(row(L,G,T,U,V,W,C),
            (thread_property(Id,status(running)), Id \== Self,
             catch((thread_statistics(Id,local,L),thread_statistics(Id,global,G),
                    thread_statistics(Id,trail,T),thread_statistics(Id,localused,U),
                    thread_statistics(Id,globalused,V),thread_statistics(Id,trailused,W),
                    thread_statistics(Id,garbage_collection,[C|_])),_,fail)), Rows),
    length(Rows,N), get_time(Time), statistics(clauses,Clauses),
    findall(Total,(between(1,7,I),findall(Value,(member(R,Rows),arg(I,R,Value)),Values),
                   sum_list(Values,Total)),Totals),
    format('STACK ~3f ~d ~d ~w~n',[Time,N,Clauses,Totals]),flush_output,
    sample.
