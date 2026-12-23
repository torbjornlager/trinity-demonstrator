:- module(babel_together, [serve/0]).
:- use_module(actors).
:- use_module(library(http/thread_httpd)).
:- use_module(library(http/http_dispatch)).
:- use_module(library(http/websocket)).
:- use_module(library(lists)).
:- include(elevator).
:- include(dog).
:- include(registry).
:- include(pc).

:- http_handler(root('babel/api/together'), connect, [spawn([])]).

serve :-
    spawn(registry([]),Registry),
    register(babel_registry,Registry),
    monitor(Registry,Ref),
    http_server(http_dispatch, [port(8080),workers(4)]),
    receive({
        stop -> Registry ! stop
    ;   down(Registry,Ref,Reason) -> throw(error(registry_stopped(Reason),serve/0))
    }).

connect(Request) :-
    memberchk(origin('https://n4.elfenbenstornet.se'),Request),
    http_upgrade_to_websocket(session, [timeout(15),max_message_size(1536)], Request).

start_group :-
    start_elevator(Lift),
    start_dog(Dog),
    group([],Lift,Dog,[],[],dry).

group(Players,Lift,Dog,Follow,Audio,Wet) :-
    receive({
        pose(Seat,State,Command,Mode,Reply,Radius) ->
            (selectchk(visitor(Seat,Old,_),Players,Others) -> true ; Old=[], Others=Players),
            Current = [visitor(Seat,State,Reply)|Others],
            findall([I|S],member(visitor(I,S,_),Others),Snapshot),
            dog_update(Dog,Follow,Seat,State,Command,Current,Radius),
            cabin_update(Lift,Seat,Old,State,Command,Reply,scene(Snapshot,Follow,Wet)),
            exclude(channel(Seat),Audio,Remaining),
            (Mode=0 -> Channels=Remaining ; Channels=[voice(Seat,Mode,Reply)|Remaining]),
            group(Current,Lift,Dog,Follow,Channels,Wet)
    ;   companion(New) ->
            floor_effect(Follow,New,Wet,Floor),
            group(Players,Lift,Dog,New,Audio,Floor)
    ;   speech(Seat,Bytes) ->
            relay(Players,Audio,Seat,Bytes),
            group(Players,Lift,Dog,Follow,Audio,Wet)
    ;   leave(Seat) ->
            (selectchk(visitor(Seat,_,_),Players,Rest) -> true ; Rest=Players),
            exclude(channel(Seat),Audio,Remaining),
            Lift ! leave(Seat), Dog ! leave(Seat),
            group(Rest,Lift,Dog,Follow,Remaining,Wet)
    ;   down(Dog,_,_) ->
            start_dog(NewDog),
            group(Players,Lift,NewDog,[],Audio,Wet)
    ;   down(Lift,_,_) ->
            start_elevator(NewLift),
            forall((member(visitor(I,S,_),Players),inside(S,R)),NewLift ! board(I,R)),
            group(Players,NewLift,Dog,Follow,Audio,Wet)
    ;   stop -> true
    }).

% Keep the wet spot independent of the dog, including when its leader leaves.
% The stream starts on tick six. Record it once, even if a tick was skipped.
floor_effect(Old,New,Previous,Next) :-
    ( New = [_,Room,X,_,Z,_,_,_,mark,U,V,Tick], Tick >= 6, Tick =< 15,
      \+ (Old = [_,_,_,_,_,_,_,_,mark,_,_,Last], Last >= 6) ->
        A is X+0.58*U, C is Z+0.58*V,
        get_time(Now), Until is Now+15-(Tick-6)*0.2,
        Next = wet(Room,A,C,Until)
    ; Next = Previous ).

% Send time remaining so visitors need no clock synchronisation.
floor_snapshot(Wet,Base,Reply) :-
    ( Wet = wet(Room,X,Z,Until), get_time(Now), Now < Until ->
        Left is round((Until-Now)*1000),
        put_dict(puddle,Base,[Room,X,Z,Left],Reply)
    ; Reply = Base ).

% State 2 is inside a stationary cabin. The browser animates travel (3)
% after the elevator releases the riders. Ordinary room updates bypass it.
inside([Room,_,_,_,_,_,_,2,_],Room).

cabin_update(Lift,Seat,Old,State,Command,PC,Peers) :-
    ( inside(Old,From), \+ inside(State,From) -> Lift ! leave(Seat) ; true ),
    ( inside(State,Room) ->
        ( inside(Old,Room) -> true ; Lift ! board(Seat,Room) ),
        ( Command = [Floor,Target], integer(Floor) -> Lift ! press(Seat,Floor,Target)
        ; Command = [Id] -> Lift ! ready(Seat,Id)
        ; true
        ),
        Lift ! report(PC,Peers)
    ; deliver(PC,snapshot(Peers,[]))
    ).

% Audio is ephemeral. Each socket selectively receives audio from its mailbox.
% A moving cabin is isolated from players still at the departure landing.
channel(I,voice(I,_,_)).
space(Players,I,Room,Cabin) :-
    memberchk(visitor(I,[Room,_,_,_,_,_,_,Car,_],_),Players),
    (Car=3 -> Cabin=moving ; Cabin=stationary).

relay(Players,Audio,Seat,Bytes) :-
    ( memberchk(voice(Seat,2,_),Audio), space(Players,Seat,Room,Cabin) ->
      string_codes(Header,[Seat]), string_concat(Header,Bytes,Packet), get_time(Now),
      forall((member(voice(I,_,Listener),Audio),I \= Seat,space(Players,I,Room,Cabin)),
             deliver(Listener,hears(Now,Packet)))
    ; true ).

% A listener may disconnect between publishing its state and a reply.
deliver(Pid,Message) :-
    (catch(send(Pid,Message),_,fail) -> true ; true).

% Selective receive leaves audio in the mailbox while waiting for a snapshot.
drain(Socket,PC) :-
    receive({
        audio(Time,Packet) ->
            get_time(Now),
            (Now-Time < 0.32 -> ws_send(Socket,binary(Packet)) ; true),
            PC ! audio_consumed,
            drain(Socket,PC)
    }, [timeout(0)]).

command([]).
command(["pet",Side]) :- memberchk(Side,[-1,1]).
command([Id]) :- integer(Id), Id>=0.
command([Floor,Target]) :-
    integer(Floor), between(0,18,Floor), integer(Target), between(100000000,199999999,Target).

session(Socket) :-
    ws_receive(Socket,Hello),
    Hello.opcode == text, Key = Hello.data,
    string_length(Key,32), string_codes(Key,Codes),
    forall(member(C,Codes),code_type(C,xdigit(_))),
    self(Client),
    setup_call_cleanup(spawn(player(Key,Client),PC),
        serve_player(Socket,PC),
        deliver(PC,stop)).

serve_player(Socket,PC) :-
    receive({
        welcome(Seat,Identity) ->
            ws_send(Socket,json(_{seat:Seat,pc:Identity})),
            exchange(Socket,PC)
    ;   full -> ws_send(Socket,json(_{full:true}))
    }, [timeout(3),on_timeout(fail)]).

exchange(Socket,PC) :-
    ws_receive(Socket,Frame,[format(json)]),
    ( Frame.opcode == close -> true
    ; Frame.opcode == binary ->
      string_length(Frame.data,1280),
      PC ! speak(Frame.data),
      drain(Socket,PC), sleep(0.012),
      exchange(Socket,PC)
    ; PC ! update(Frame.data),
      receive({
          reply(scene(Snapshot,Follow,Wet),Info,Reaction) -> true
      ;   invalid -> fail
      }, [timeout(2),on_timeout(fail)]),
      ( is_list(Frame.data),length(Frame.data,7) -> Response=Snapshot
      ; floor_snapshot(Wet,_{peers:Snapshot,trip:Info,companion:Follow},Base),
        (Reaction == [] -> Response=Base ; put_dict(dog,Base,Reaction,Response)) ),
      ws_send(Socket,json(Response)),
      drain(Socket,PC), sleep(0.026),
      exchange(Socket,PC)
    ).
