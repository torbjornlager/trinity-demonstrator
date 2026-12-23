:- use_module('/party/actors.pl').

main :-
    current_prolog_flag(last_call_optimisation,LCO),
    writeln(lco=LCO),
    forall(member(Mode,[plain,single,timed,compound,timed_compound,helper,timed_helper,deferred]),
           (self(P),P ! step,loop(Mode,0),receive({step -> true}))).

loop(Mode,N) :-
    (N mod 5000 =:= 0 -> garbage_collect, statistics(localused,L), statistics(globalused,G),
        format('~w ~d local ~d global ~d~n',[Mode,N,L,G]) ; true),
    ( N=10000 -> true
    ; Mode=plain -> M is N+1,loop(Mode,M)
    ; Mode=single -> receive({step -> again(Mode,N)})
    ; Mode=timed -> receive({step -> again(Mode,N)},[timeout(2)])
    ; Mode=compound -> receive({step -> self(P),P ! step,M is N+1,loop(Mode,M)})
    ; Mode=timed_compound -> receive({step -> self(P),P ! step,M is N+1,loop(Mode,M)},[timeout(2)])
    ; Mode=helper -> receive({step -> true}),again(Mode,N)
    ; Mode=timed_helper -> receive({step -> true},[timeout(2)]),again(Mode,N)
    ; Mode=deferred -> receive({skip -> fail},[timeout(0)]),receive({step -> again(Mode,N)})
    ).
again(Mode,N) :- self(P),P ! step,M is N+1,loop(Mode,M).
