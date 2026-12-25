%% prove(+Goal) is semidet.
%
% Run prove(good_pet(tweety)). Answer yes. at each of the three
% prompts, including the full stop.
%
% @param  Goal - the goal to establish, by rules or by asking.
% @author Torbjörn Lager

:- dynamic tweets/1, has_feathers/1,
           cuddly/1, small/1, yellow/1.

prove(true) :- !.
prove((B, Bs)) :- !,
    prove(B),
    prove(Bs).
prove(H) :-
    clause(H, B),
    prove(B).
prove(A) :-
    askable(A, Q),
    writeln(Q),
    read(Answer),
    Answer == yes.

good_pet(X) :- bird(X), small(X).
good_pet(X) :- cuddly(X), yellow(X).

bird(X) :- has_feathers(X), tweets(X).

askable(tweets(_), 'Does it tweet?').
askable(small(_), 'Is it small?').
askable(cuddly(_), 'Is it cuddly?').
askable(has_feathers(_), 'Does it have feathers?').
askable(yellow(_), 'Is it yellow?').


/** <examples>

% Answer each question in the Terminal with yes. or no.
?- prove(good_pet(tweety)).

*/
