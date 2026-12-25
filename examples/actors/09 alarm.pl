%% alarm/0
%
% Schedule a ring with send/3. Use its ID to cancel it before it
% fires.
%
% @author Adapted from an example in the Web Prolog book.

alarm :-
    receive({
        ring ->
            writeln('Alarm ringing!'),
            alarm ;
        stop ->
            true
    }).


/** <examples>

% Spawn the alarm, then schedule a ring 5 seconds from now,
% tagged alarm1:

?- spawn(alarm, Pid, [
       src_predicates([alarm/0])
   ]),
   send(Pid, ring, [
       delay(5),
       id(alarm1)
   ]).

% Change our mind within those 5 seconds and withdraw the ring --
% the alarm never sounds:

?- cancel(alarm1).

% Schedule another ring, this time letting it elapse: after 2
% seconds 'Alarm ringing!' is printed by the alarm actor.

?- send($Pid, ring, [
       delay(2)
   ]).

?- $Pid ! stop.

*/
