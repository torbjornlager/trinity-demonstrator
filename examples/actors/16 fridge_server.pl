%% fridge_server.pl
%
% Start a supervised fridge. Compare the replies and state
% changes of fridge/4 and fridge2/4.

%%  fridge(+Request, +OldState, -Response, -NewState)
%
% A list stores the food. An unknown request crashes the server.

fridge(store(Food), List, ok, [Food|List]).
fridge(take(Food),  List, ok(Food), Rest) :-
    select(Food, List, Rest), !.
fridge(take(_Food), List, not_found, List).


%%  fridge2(+Request, +OldState, -Response, -NewState)
%
% Reply error(unknown_request) to an invalid request.

fridge2(store(Food), List, ok, [Food|List]).
fridge2(take(Food),  List, ok(Food), Rest) :-
    select(Food, List, Rest), !.
fridge2(take(_Food), List, not_found, List).
fridge2(_Other,      List, error(unknown_request), List).

% Wait for a new registered PID before sending another request.
wait_for_fridge_restart(_, 0) :- !,
    throw(server_restart_timeout(fridge)).
wait_for_fridge_restart(Previous, Attempts) :-
    whereis(fridge, Current),
    (   Current \== undefined, Current \== Previous
    ->  true
    ;   sleep(0.01),
        Remaining is Attempts - 1,
        wait_for_fridge_restart(Previous, Remaining)
    ).


/** <examples>

% Scene 1: bring up a supervised fridge server.
%
% The supervisor registers the server as fridge and restarts it
% empty after a crash.

?- supervisor_spawn([
       child(fridge, [
           start(server(fridge, [initial_state([])])),
           restart(permanent)
       ])
   ], Sup, [
       src_predicates([fridge/4])
   ]).


% Scene 2: synchronous client calls.

?- server_request(fridge, store(milk), Response).

?- server_request(fridge, take(milk), Response).


% Scene 3: asynchronous promise / yield.
%
% Do other work before collecting the reply with Ref.

?- server_promise(fridge, store(meat), Ref).

?- server_yield($Ref, Response).


% Scene 4: fail-fast + supervisor recovery.
%
% The typo sore/1 crashes the server. Expect this message.
%
% Unknown message: server_down(false)
%
% Wait for the replacement fridge before reporting the error. The
% name stays the same but the fridge is empty.

?- whereis(fridge, Previous),
   catch(server_request(fridge, sore(milk), Response), server_down(Reason),
         (wait_for_fridge_restart(Previous, 500), throw(server_down(Reason)))).

?- server_request(fridge, store(eggs), Response).


% Scene 5: hot code swap to a defensive callback.
%
% Switch to fridge2/4 without losing the PID or contents. Repeat
% the bad request to see the error reply.

?- server_upgrade(fridge, fridge2, [
       src_predicates([fridge2/4])
   ]).

?- server_request(fridge, sore(milk), Response).

?- server_request(fridge, store(butter), Response).


% Scene 6: tear everything down.

?- supervisor_halt($Sup).

*/
