%% fridge(+FoodList)
%
% Run the queries in ?- in order. Spawn an empty fridge, then
% store milk and meat. Each store returns ok. Taking milk returns
% ok(milk) and removes it. Try taking meat twice before sending
% terminate. The second attempt returns not_found.
%
% After terminate, spawn a new fridge. If a request is waiting
% for the old fridge, click Abort first.
%
% @param	FoodList - the items currently in the fridge.
% @author Adapted from an example in an Erlang textbook by Fred Hebert.

fridge(FoodList0) :-
    receive({
        store(From, Food) ->
            self(Self),
            From ! Self-ok,
            fridge([Food|FoodList0]);
        take(From, Food) ->
            self(Self),
            (   select(Food, FoodList0, FoodList)
            ->  From ! Self-ok(Food),
                fridge(FoodList)
            ;   From ! Self-not_found,
                fridge(FoodList0)
            );
        terminate ->
            true
    }).

store(Pid, Food, Response) :-
    self(Self),
    Pid ! store(Self, Food),
    receive({
        Pid-Response -> true
    }).

take(Pid, Food, Response) :-
    self(Self),
    Pid ! take(Self, Food),
    receive({
        Pid-Response -> true
    }).


/** <examples>

% Start an empty fridge.
?- spawn(fridge([]), Pid, [
       src_predicates([fridge/1])
   ]).

% Add milk.
?- store($Pid, milk, R1).

% Add meat.
?- store($Pid, meat, R1).

% Remove the milk.
?- take($Pid, milk, R2).

% Repeat to see not_found.
?- take($Pid, meat, R2).

% End this fridge.
?- $Pid ! terminate.

*/
