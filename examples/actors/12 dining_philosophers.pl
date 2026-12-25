%% dining is det.
%
% Five philosophers share five forks. A waiter admits up to two
% diners when both forks are free.
%
% @author Rosetta Code, Dining philosophers (Erlang)


sleep :-
    random_between(0, 100, Milliseconds),
    Seconds is Milliseconds / 1000,
    sleep(Seconds).

doForks(ForkList) :-
    receive({
        {grabforks, {Left, Right}} ->
            subtract(ForkList, [Left,Right], ForkList1),
            doForks(ForkList1);
        {releaseforks, {Left, Right}} ->
            doForks([Left, Right| ForkList]);
        {available, {Left, Right}, Sender} ->
            (   member(Left, ForkList),
                member(Right, ForkList)
            ->  Bool = true
            ;   Bool = false
            ),
            Sender ! {areAvailable, Bool},
            doForks(ForkList);
        {die} ->
            format("Forks put away.~n")
    }).

areAvailable(Forks, Have) :-
    self(Self),
    forks ! {available, Forks, Self},
    receive({
        {areAvailable, false} ->
            Have = false;
        {areAvailable, true} ->
            Have = true
    }).

processWaitList([], false).
processWaitList([H|T], Result) :-
    {Client, Forks} = H,
    areAvailable(Forks, Have),
    (   Have == true
    ->  Client ! {served},
        Result = true
    ;   Have == false
    ->  processWaitList(T, Result)
    ).

doWaiter([], 0, 0, false) :-
    forks ! {die},
    format("Waiter is leaving.~n"),
    diningRoom ! {allgone}.
doWaiter(WaitList, ClientCount, EatingCount, Busy) :-
    receive({
        {waiting, Client} ->
            WaitList1 = [Client|WaitList],
            (   Busy == false,
                EatingCount < 2
            ->  processWaitList(WaitList1, Busy1)
            ;   Busy1 = Busy
            ),
            doWaiter(WaitList1, ClientCount, EatingCount, Busy1);
        {eating, Client} ->
            subtract(WaitList, [Client], WaitList1),
            EatingCount1 is EatingCount+1,
            doWaiter(WaitList1, ClientCount, EatingCount1, false);
        {finished} ->
            processWaitList(WaitList, R1),
            EatingCount1 is EatingCount-1,
            doWaiter(WaitList, ClientCount, EatingCount1, R1) ;
        {leaving} ->
            ClientCount1 is ClientCount - 1,
            doWaiter(WaitList, ClientCount1, EatingCount, Busy)
    }).

philosopher(Name, _Forks, 0) :-
    format("~s is leaving.~n", [Name]),
    waiter ! {leaving}.
philosopher(Name, Forks, Cycle) :-
    self(Self),
    format("~s is thinking (cycle ~w).~n", [Name, Cycle]),
    sleep,
    format("~s is hungry (cycle ~w).~n", [Name, Cycle]),
    waiter ! {waiting, {Self, Forks}},
    receive({
        {served} ->
            forks ! {grabforks, Forks},
            waiter ! {eating, {Self, Forks}},
            format("~s is eating (cycle ~w).~n", [Name, Cycle])
    }),
    sleep,
    forks ! {releaseforks, Forks},
    waiter ! {finished},
    Cycle1 is Cycle - 1,
    philosopher(Name, Forks, Cycle1).

dining :-
    AllForks = [1, 2, 3, 4, 5],
    Clients = 5,
    self(Self),
    register(diningRoom, Self),
    spawn(doForks(AllForks), ForksPid, [
        src_predicates([doForks/1])
    ]),
    register(forks, ForksPid),
    spawn(doWaiter([], Clients, 0, false), WaiterPid, [
        src_predicates([doWaiter/4, processWaitList/2, areAvailable/2])
    ]),
    register(waiter, WaiterPid),
    Life_span = 20,
    PhilosopherOptions = [
        src_predicates([philosopher/3, sleep/0])
    ],
    spawn(philosopher('Aristotle', {5, 1}, Life_span), _, PhilosopherOptions),
    spawn(philosopher('Kant', {1, 2}, Life_span), _, PhilosopherOptions),
    spawn(philosopher('Spinoza', {2, 3}, Life_span), _, PhilosopherOptions),
    spawn(philosopher('Marx', {3, 4}, Life_span), _, PhilosopherOptions),
    spawn(philosopher('Russel', {4, 5}, Life_span), _, PhilosopherOptions),
    receive({
        {allgone} ->
            format("Dining room closed.~n")
    }),
    unregister(diningRoom).


/** <examples>

% Follow each philosopher until “Dining room closed.”

?- dining.

*/
