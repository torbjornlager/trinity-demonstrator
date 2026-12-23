:- thread_local hits/1.
probe(Kind) :-
    (retract(hits(N)) -> true ; N=0), M is N+1,asserta(hits(M)),
    (memberchk(N,[1,50,100,200,400,800,1600,3200]) ->
        garbage_collect, statistics(localused,L),statistics(globalused,G),
        format(user_error,'~w ~d local ~d global ~d~n',[Kind,N,L,G]),
        (N=50 -> prolog_current_frame(F),parents(F,10),nl(user_error);true)
    ;true).
parents(_,0):- !.
parents(F,N):-
    (prolog_frame_attribute(F,parent,P) ->
        prolog_frame_attribute(P,predicate_indicator,PI),
        format(user_error,' ~w',[PI]),M is N-1,parents(P,M)
    ; true).
