%% count_server(+Count)
%
% Spawn the counter. Send requests in order and watch the count
% change.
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

% Request the next count. If the actor has stopped, use Abort and
% spawn again.
?- self(Me), $Pid ! count(Me),
   receive({count(N) -> true}).

% End the counter. Spawn a new one before the next request.
?- $Pid ! stop.

*/
