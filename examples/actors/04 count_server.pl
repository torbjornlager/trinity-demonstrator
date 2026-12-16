%% count_server(+Count)
%
% Use the three queries in the Terminal’s ?- menu in order.
% 1. Spawn a counter at zero. Pid identifies the new actor.
% 2. Run the count request twice. Expect N = 1, then N = 2.
% 3. Send stop to end the actor. Spawn again before counting.
%
% $Pid still names the stopped counter. If a request is already
% waiting for a reply, click Abort, then spawn a fresh counter.
%
% @param	Count - the current value of the counter.
% @author A count server, in Web Prolog.

count_server(Count0) :-
    receive({
        count(From) ->
            Count is Count0 + 1,
            From ! count(Count),
            count_server(Count) ;
        stop ->
            true
    }).


/** <examples>

% Start a fresh counter at zero.
?- spawn(count_server(0), Pid, [
       src_predicates([count_server/1])
   ]).

% Request the next count. If the actor has stopped, use Abort and spawn again.
?- self(Me), $Pid ! count(Me),
   receive({count(N) -> true}).

% End the counter. Spawn a new one before the next request.
?- $Pid ! stop.

*/
