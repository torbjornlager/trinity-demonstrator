:- module(r2_sender, [exercise/1]).
:- use_module(library(web_prolog/actors)).
exercise(URL) :-
    self(Me),
    forall(member(Mode,[guard,timeout]), once(probe(Mode,Me,URL))).

probe(Mode, Me, URL) :-
    (Mode == guard -> Limit=5 ; Limit=0.15),
    spawn(receive({start(Caller) ->
        receive({probe(N) if N>0 -> send(Caller,result(N))},
                [timeout(Limit), on_timeout(send(Caller,expired))])}),
        Pid,[node(URL),monitor(true)]),
    node_controller:current_remote_target(Pid,_),
    node_controller:remote_monitor_(Me,Pid,_),
    format('live ~w~n',[Mode]), flush_output,
    read_line_to_string(user_input, "go"),
    send(Pid,start(Me)),
    ( Mode == guard ->
        send(Pid,probe(0)), send(Pid,probe(42)),
        receive({result(X) -> X == 42}, [timeout(6),on_timeout(fail)])
    ; receive({expired -> true},[timeout(6),on_timeout(fail)])
    ),
    receive({down(Pid,_,Reason) -> Reason == true},[timeout(5),on_timeout(fail)]),
    \+ node_controller:current_remote_target(Pid,_),
    \+ node_controller:remote_monitor_(Me,Pid,_),
    format('retired ~w~n',[Mode]),flush_output,
    read_line_to_string(user_input, "ok").
