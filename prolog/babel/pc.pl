% Included by together.pl. The socket supplies frames, never a destination PID
% or executable Prolog. One actor owns the character until that socket closes.
player(Key,Client) :-
    self(Me),
    babel_registry ! join(Key,Me),
    receive({
        joined(Group,Seat) -> play(Group,Seat,Client)
    ;   full -> Client ! full
    ;   stop -> true
    }, [timeout(3)]).

play(Group,Seat,Client) :-
    self(Me),
    term_string(Me,Identity),
    Client ! welcome(Seat,Identity),
    Initial = pc{radius:4,room:0,pose:[0,0,0,0,0],wave:0,car:0,door:0,voice:0},
    pc(Group,Seat,Client,Initial,0,none).

% Pending counts audio packets sent to the socket but not yet consumed.
pc(Group,Seat,Client,State,Pending,Reaction) :-
    receive({
        update(Frame) ->
            ( character_update(Frame,State,Next,Command) ->
              publish(Group,Seat,Next,Command),
              pc(Group,Seat,Client,Next,Pending,Reaction)
            ; Client ! invalid
            )
    ;   snapshot(Peers,Trip) ->
            dog_reply(State,Reaction,Event),
            Client ! reply(Peers,Trip,Event),
            pc(Group,Seat,Client,State,Pending,none)
    ;   delight(Time,Room,Side,X,Z,Clip) ->
            ( Clip == 0, Reaction = happy(Then,Room,_,_,_,Previous), Time-Then < 0.75 ->
                Sound = Previous
            ; Sound = Clip ),
            pc(Group,Seat,Client,State,Pending,happy(Time,Room,Side,X,Z,Sound))
    ;   speak(Bytes) ->
            ( State.voice =:= 2 -> Group ! speech(Seat,Bytes) ; true ),
            pc(Group,Seat,Client,State,Pending,Reaction)
    ;   hears(Time,Packet) ->
            ( State.voice > 0, Pending < 18 ->
                Client ! audio(Time,Packet),
                Count is Pending+1
            ; Count = Pending
            ),
            pc(Group,Seat,Client,State,Count,Reaction)
    ;   audio_consumed ->
            Count is max(0,Pending-1),
            pc(Group,Seat,Client,State,Count,Reaction)
    ;   stop -> true
    }, [timeout(20)]).

% Coalesce strokes for a slow client and never replay an old sound.
dog_reply(State,happy(Time,Room,Side,X,Z,Clip),[Side,X,Z,Clip]) :-
    State.room =:= Room, State.car < 2,
    get_time(Now), Now-Time < 0.75, !.
dog_reply(_,_,[]).

publish(Group,Seat,State,Command) :-
    self(Me),
    State.pose = [X,Y,Z,Yaw,Pitch],
    Public = [State.room,X,Y,Z,Yaw,Pitch,State.wave,State.car,State.door],
    Group ! pose(Seat,Public,Command,State.voice,Me,State.radius).

% A command lasts one tick. Only character attributes persist across frames.
character_update(Frame,Previous,Next,Command) :-
    ( is_dict(Frame) ->
        get_dict(update,Frame,Changes), get_dict(command,Frame,Command),
        is_dict(Changes), dict_pairs(Changes,_,Fields),
        forall(member(K-_,Fields),get_dict(K,Previous,_)),
        put_dict(Changes,Previous,Next)
    ;   % Support clients still sending the original full-state arrays.
        Frame = [Room,X,Y,Z,Yaw,Pitch,Wave|Extra],
        ( Extra=[] -> Car=0, Door=0, Command=[], Mode=0
        ; Extra=[Car,Door,Command|Tail], (Tail=[] -> Mode=0 ; Tail=[Mode]) ),
        Next = pc{radius:4,room:Room,pose:[X,Y,Z,Yaw,Pitch],wave:Wave,car:Car,door:Door,voice:Mode}
    ),
    memberchk(Next.radius,[3.55,4,4.7,5.5]),
    Next.pose = [_,_,_,_,_], maplist(bounded,Next.pose),
    valid_int(999999999,Next.room), valid_int(999999999,Next.door),
    valid_int(1,Next.wave), valid_int(3,Next.car), valid_int(2,Next.voice),
    command(Command).

valid_int(Max,N) :- integer(N), between(0,Max,N).
bounded(N) :- number(N), abs(N) =< 50.
