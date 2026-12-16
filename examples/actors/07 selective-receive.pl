%% Selective receive, deferral, and guards.
%
% In ?-, spawn the greeter, send both greetings, then send stop.
% The guard husband(W, H) binds H to socrates for xantippa.
% For plato it fails, so the next clause gives a plain greeting.
%
% Try the last two queries independently. A receive takes the
% oldest matching message and leaves unmatched mail for later.
%
% @author Torbjörn Lager

%%  greeter/0

greeter :-
    receive({
        hello(W) if husband(W, H) ->
            format("Hello ~w, say hello to ~w!~n", [W, H]),
            greeter ;
        hello(W) ->
            format("Hello ~w!~n", [W]),
            greeter ;
        stop ->
            true
    }).

%%  husband(?Wife, ?Husband)
%
%   A tiny knowledge base, shipped into the greeter's private module via
%   src_predicates so the receive guard can consult it.

husband(xantippa, socrates).
husband(calpurnia, caesar).


/** <examples>

% Start the greeter.
?- spawn(greeter, Pid, [
       src_predicates([greeter/0, husband/2])
   ]).

% The guard finds socrates.
?- $Pid ! hello(xantippa).

% Fall through to the plain greeting.
?- $Pid ! hello(plato).

% Stop the greeter.
?- $Pid ! stop.

% Goodbye arrives first but waits for the second receive. Use separate variables so Alice does not bind the pattern for Bob.
?- self(S),
   S ! goodbye("Bob"),
   S ! hello("Alice"),
   receive({ hello(Name1)   -> format("Hello, ~s!~n", [Name1]) }),
   receive({ goodbye(Name2) -> format("Goodbye, ~s!~n", [Name2]) }).

% Compare the positive and non-positive guards.
?- self(S), S ! number(42), S ! number(-7),
   receive({ number(N1) if N1 > 0  -> format("Positive: ~w~n", [N1]) }),
   receive({ number(N2) if N2 =< 0 -> format("Non-positive: ~w~n", [N2]) }).

*/
