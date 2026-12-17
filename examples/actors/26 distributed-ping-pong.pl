%% Distributed ping-pong between N3 and N4
%
% On N3 or N4, open Network → Actors and choose distributed_ping_pong.
% from the Terminal’s ?- menu. The toplevel starts the two players,
% introduces them with play(Pong), then watches them finish.
%
% Follow ping(1), pong(1) through ping(5), pong(5) between the players.
% Switch nodes to give the other player the first serve.

distributed_ping_pong :-
    self(Me),
    (   Me = _@Home, peer_node(Home, Peer)
    ->  play_match(Peer, 5)
    ;   writeln('Select N3 or N4 in Studio and try again.'),
        fail
    ).

peer_node('https://n3.elfenbenstornet.se', 'https://n4.elfenbenstornet.se').
peer_node('https://n4.elfenbenstornet.se', 'https://n3.elfenbenstornet.se').

play_match(Peer, Rounds) :-
    spawn(ping_player(Rounds), Ping,
          [src_predicates([ping_player/1]), monitor(true)]),
    spawn_pong(Peer, Ping, Rounds, Pong),
    Ping ! play(Pong),
    receive({down(Ping, _, true) -> true}),
    receive({down(Pong, _, true) -> true}),
    format('Match complete after ~d rounds.~n', [Rounds]).

% Studio checks the remote destination when it loads the program.
spawn_pong('https://n4.elfenbenstornet.se', Ping, Rounds, Pong) :-
    spawn(pong_player(Ping, Rounds), Pong,
          [node('https://n4.elfenbenstornet.se'),
           src_predicates([pong_player/2]), monitor(true)]).
spawn_pong('https://n3.elfenbenstornet.se', Ping, Rounds, Pong) :-
    spawn(pong_player(Ping, Rounds), Pong,
          [node('https://n3.elfenbenstornet.se'),
           src_predicates([pong_player/2]), monitor(true)]).

ping_player(Rounds) :-
    receive({play(Pong) -> true}),
    forall(between(1, Rounds, N),
           ( Pong ! ping(N),
             receive({pong(N) -> true})
           )).

pong_player(Ping, Rounds) :-
    forall(between(1, Rounds, N),
           receive({ping(N) -> Ping ! pong(N)})).

/** <examples>

% Watch two actors play five rounds across N3 and N4.
?- distributed_ping_pong.

*/
