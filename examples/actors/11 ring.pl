%% ring(+N, +Laps)
%
% Time a message travelling around a ring of actors. Vary the
% number of actors and laps.
%
% @author The Erlang process-ring benchmark, in Web Prolog.

%%  worker(+Next)
%
% One node of the ring, forwarding to its successor Next.

worker(Next) :-
    receive({
        token ->
            Next ! token,
            worker(Next) ;
        stop ->
            Next ! stop
    }).

%%  build_ring(+N, +Last, -First)
%
% Link N workers to Last. Return the first worker’s PID. Each
% worker needs its own copy of the code.

build_ring(0, Last, Last) :- !.
build_ring(N, Last, First) :-
    N > 0,
    spawn(worker(Last), Pid, [
        src_predicates([worker/1])
    ]),
    N1 is N - 1,
    build_ring(N1, Pid, First).

%%  clear_actors is det.
%
% Terminate every actor visible from this session except the
% shell itself, so repeated runs start from a clean slate.

clear_actors :-
    self(Self),
    actors(All),
    forall( ( member(Pid, All), Pid \== Self ),
            exit(Pid, cleared) ).

%%  ring(+N, +Laps)
%
% Build the ring around this shell and drive Laps trips around
% it.

ring(N, Laps) :-
    clear_actors,
    self(Hub),
    build_ring(N, Hub, First),
    run_laps(First, 1, Laps).

run_laps(First, Lap, Laps) :-
    (   Lap =< Laps
    ->  First ! token,
        receive({ token -> true }),
        format("Lap ~w of ~w complete.~n", [Lap, Laps]),
        Lap1 is Lap + 1,
        run_laps(First, Lap1, Laps)
    ;   First ! stop,
        receive({ stop -> writeln('Ring shut down.') })
    ).


/** <examples>

?- time(ring(3, 5)).

?- time(ring(10, 2)).

*/
