%% Distributed ping-pong between N3 and N4
%
% 1. Select N3 or N4 in Studio and open Network → Actors.
% 2. Choose distributed_ping_pong. from the Terminal’s ?- menu.
% 3. Follow the spawn and ping arrows to the other node. The pong
%    arrow comes back, then down(true) confirms the actor finished.
%
% Switch nodes and run the same query to reverse the direction.

distributed_ping_pong :-
    self(Me),
    (   Me = _@'https://n3.elfenbenstornet.se'
    ->  spawn(receive({ping -> send(Me, pong)}), Child,
              [node('https://n4.elfenbenstornet.se'), monitor(true)])
    ;   Me = _@'https://n4.elfenbenstornet.se'
    ->  spawn(receive({ping -> send(Me, pong)}), Child,
              [node('https://n3.elfenbenstornet.se'), monitor(true)])
    ;   writeln('Select N3 or N4 in Studio and try again.'),
        fail
    ),
    send(Child, ping),
    receive({pong -> writeln(pong)}),
    receive({down(Child, _, true) -> true}).

/** <examples>

% Send a ping to the other node and wait for its reply and exit.
?- distributed_ping_pong.

*/
