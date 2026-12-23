% One linked elevator per group. Only the group sends cabin events, so the
% mailbox orders boarding, competing button presses and seat reuse.
start_elevator(Lift) :-
    get_time(Now),
    FirstId is floor(Now*1000),
    spawn(elevator(FirstId,[],none),Lift),
    monitor(Lift,_).

% Passengers records who is inside at each landing. A trip freezes the seats
% at the caller's landing when the first floor button is pressed.
elevator(NextId,Passengers,Trip) :-
    wait_for_lift(Trip,Wait),
    receive({
        board(Seat,Room) ->
            elevator(NextId,[Seat-Room|Passengers],Trip)
    ;   leave(Seat) ->
            delete(Passengers,Seat-_,Left),
            drop_rider(Trip,Seat,After),
            elevator(NextId,Left,After)
    ;   press(Seat,Floor,Target) ->
            ( Trip == none, memberchk(Seat-Source,Passengers) ->
                findall(I,member(I-Source,Passengers),Riders),
                get_time(Now), Deadline is Now+14,
                New = trip(NextId,Source,Floor,Target,Riders,[],prepare,Deadline),
                Following is NextId+1,
                elevator(Following,Passengers,New)
            ; elevator(NextId,Passengers,Trip)
            )
    ;   ready(Seat,Id) ->
            acknowledge(Trip,Seat,Id,Updated),
            elevator(NextId,Passengers,Updated)
    ;   report(PC,Peers) ->
            trip_info(Trip,Info),
            deliver(PC,snapshot(Peers,Info)),
            elevator(NextId,Passengers,Trip)
    ;   stop -> true
    }, [timeout(Wait),on_timeout(elevator(NextId,Passengers,none))]).

% Recompute the remaining time on every event. A busy mailbox cannot extend
% the deadline. A negative wait expires immediately, unlike a zero-time poll.
wait_for_lift(none,60).
wait_for_lift(trip(_,_,_,_,_,_,_,End),Wait) :-
    get_time(Now),
    ( End > Now -> Wait is End-Now ; Wait = -1 ).

trip_info(none,[]).
trip_info(trip(Id,Room,F,T,Seats,_,Phase,_),[Id,Room,F,T,Seats,Phase]).

acknowledge(trip(Id,R,F,T,Seats,Ready,prepare,End),Seat,Id,Updated) :-
    memberchk(Seat,Seats), !,
    sort([Seat|Ready],Confirmed),
    release_if_ready(Id,R,F,T,Seats,Confirmed,End,Updated).
acknowledge(Trip,_,_,Trip).

drop_rider(none,_,none).
drop_rider(trip(Id,R,F,T,Seats,Ready,Phase,End),Seat,After) :-
    delete(Seats,Seat,Remaining),
    delete(Ready,Seat,Confirmed),
    ( Remaining == [] -> After = none
    ; Phase == go -> After = trip(Id,R,F,T,Remaining,Confirmed,go,End)
    ; release_if_ready(Id,R,F,T,Remaining,Confirmed,End,After)
    ).

release_if_ready(Id,R,F,T,Seats,Ready,Deadline,Trip) :-
    ( subset(Seats,Ready) ->
        get_time(Now), End is Now+25, Phase = go
    ; End = Deadline, Phase = prepare
    ),
    Trip = trip(Id,R,F,T,Seats,Ready,Phase,End).
