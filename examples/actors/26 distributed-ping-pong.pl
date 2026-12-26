%% Distributed ping-pong between N3 and N4
%
% Run distributed_ping_pong on SWI-WASM, n3 or n4. Follow the
% messages in Network → Actors. Each player reports what it
% receives in the Terminal.

distributed_ping_pong :-
    self(Me),
    Rounds = 5,
    (   Me = _@localhost
    ->  spawn(ping_player(Rounds), Ping,
              [node('https://n4.elfenbenstornet.se'),
               src_predicates([ping_player/1]), monitor(true)]),
        spawn_pong('https://n3.elfenbenstornet.se', Ping, Rounds, Pong)
    ;   Me = _@Home, peer_node(Home, Peer)
    ->  spawn(ping_player(Rounds), Ping,
              [src_predicates([ping_player/1]), monitor(true)]),
        spawn_pong(Peer, Ping, Rounds, Pong)
    ;   writeln('Select SWI-WASM, N3 or N4 in Studio and try again.'),
        fail
    ),
    Ping ! play(Pong),
    receive({down(Ping, _, true) -> true}),
    receive({down(Pong, _, true) -> true}),
    format('Match complete after ~d rounds.~n', [Rounds]).

peer_node('https://n3.elfenbenstornet.se', 'https://n4.elfenbenstornet.se').
peer_node('https://n4.elfenbenstornet.se', 'https://n3.elfenbenstornet.se').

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
             receive({pong(N) ->
                 format('Ping received pong ~d.~n', [N])
             })
           )).

pong_player(Ping, Rounds) :-
    forall(between(1, Rounds, N),
           receive({ping(N) ->
               format('Pong received ping ~d.~n', [N]),
               Ping ! pong(N)
           })).

/** <examples>

% Watch two actors play five rounds across N3 and N4.
?- distributed_ping_pong.

*/
