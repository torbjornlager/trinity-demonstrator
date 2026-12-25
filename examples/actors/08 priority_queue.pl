%% important(-Messages)
%
% Read messages with priority above 10 first. Lower priorities
% stay in the mailbox.
%
% @param  Messages - the collected messages, high-priority ones
% first.
% @author Adapted from an example in an Erlang textbook by Fred
% Hebert.

important(Messages) :-
    receive({
        Priority-Message if Priority > 10 ->
            Messages = [Message|MoreMessages],
            important(MoreMessages)
    },[
        timeout(0),
        on_timeout(normal(Messages))
    ]).

normal(Messages) :-
    receive({
        _-Message ->
            Messages = [Message|MoreMessages],
            normal(MoreMessages)
    },[
        timeout(0),
        on_timeout(Messages = [])
    ]).


/** <examples>

% Send four messages to our own mailbox, interleaving priorities.

?- self(S), S ! 15-high, S ! 7-low, S ! 1-low, S ! 17-high.

% Drain them: the two high-priority messages come out first (in
% arrival order), then the low-priority ones -- Messages = [high,
% high, low, low].

?- important(Messages).

*/
