%% ping_pong is det.
%
% Choose ping_pong. from the Terminal’s ?- menu.
% Look for three rounds of “Pong received ping.” and
% “Ping received pong.” followed by two finishing messages.
%
% true. means both actors were spawned. Their output may continue
% after the answer. Each spawn copies the predicates named in
% src_predicates into the new actor.
%
% @author https://www.erlang.org/doc/system/conc_prog.html

ping(0, Pong_Pid) :-
    Pong_Pid ! finished,
    format('Ping finished.~n').
ping(N, Pong_Pid) :-
    self(Self),
    Pong_Pid ! ping(Self),
    receive({
        pong ->
            format('Ping received pong.~n')
    }),
    N1 is N - 1,
    ping(N1, Pong_Pid).

pong :-
    receive({
        finished ->
            format('Pong finished.~n') ;
        ping(Ping_Pid) ->
            format('Pong received ping.~n'),
            Ping_Pid ! pong,
            pong
    }).

ping_pong :-
    spawn(pong, Pong_Pid, [
        src_predicates([pong/0])
    ]),
    spawn(ping(3, Pong_Pid), _, [
        src_predicates([ping/2])
    ]).


/** <examples>

% Spawn both actors and watch three exchanges.
?- ping_pong.

*/
