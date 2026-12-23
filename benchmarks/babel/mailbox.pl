:- use_module('/party/actors.pl').

% Compare transient traffic and retained memory with an empty deferred FIFO.
main :-
    self(P),
    cycle(1000,P),
    snapshot(0),
    forall(between(1,5,I), (cycle(20000,P),N is I*20000,snapshot(N))).

cycle(0,_) :- !.
cycle(N,P) :-
    P ! pose(1,[101322604,0.2,0,1.3,1,0,0,0,0],[],0,P),
    receive({pose(1,_,[],0,P) -> true},[timeout(0),on_timeout(fail)]),
    M is N-1,
    cycle(M,P).

snapshot(N) :-
    garbage_collect,
    statistics(clauses,C), statistics(localused,L), statistics(globalused,G),
    statistics(cputime,T),
    format('~d messages   clauses ~d   local ~d   global ~d   cpu ~3f~n',[N,C,L,G,T]).
