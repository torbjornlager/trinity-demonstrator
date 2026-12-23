% One BDI agent per invitation. Beliefs and the committed intention are
% private to the actor. Only the resulting pose is cached by the group.
start_dog(Dog) :-
    self(Group),
    home_beliefs(1,B),
    spawn(dog(Group,B,home),Dog),
    monitor(Dog,_).

home_beliefs(Clip,dog{location:[],trail:[],remaining:8,order:home,
                      radius:4,anchor:none,since:0,stroke:0,sound:0,clip:Clip}).

dog_update(Dog,Follow,Seat,State,Command,Players,Radius) :-
    ( Follow = [Seat|_] -> Dog ! step(Seat,State,Radius) ; true ),
    ( Command = ["pet",Side] -> Dog ! pet(Seat,Side,State,Players,Radius) ; true ).

dog(Group,B,Intention) :-
    dog_wait(B,Intention,Wait),
    receive({
        step(Seat,State,Radius) -> Event = step(Seat,State,Radius)
    ;   pet(Seat,Side,State,Players,Radius) -> Event = pet(Seat,Side,State,Players,Radius)
    ;   leave(Seat) -> Event = leave(Seat)
    }, [timeout(Wait),on_timeout(Event = clock)]),
    get_time(Now),
    perceive(Event,Now,B,Observed),
    deliberate(Observed,Intention,Now,Next),
    once(enact(Next,Observed,After)),
    ( B.location == After.location -> true ; Group ! companion(After.location) ),
    ( Next = run(_,U,V) -> Committed = ahead(U,V) ; Committed = Next ),
    dog(Group,After,Committed).

% Absolute deadlines still fire under constant pose updates. If the leader
% sends nothing, receive/2 wakes the agent without a browser timer.
idle_stage(follow,4).
idle_stage(sniff(_,_,_,Tick),Seconds) :- Seconds is 4+(Tick+1)*0.2.

dog_wait(B,I,Wait) :-
    ( idle_stage(I,Seconds), quiet_floor(B) ->
        get_time(Now), Wait is max(0.01,B.since+Seconds-Now)
    ; Wait = 60 ).

quiet_floor(B) :-
    B.order == accompany,
    B.location = [_,_,X,Y,Z,0,_,_|_],
    abs(Y)<0.05, max(abs(X),abs(Z))<B.radius-0.45,
    B.anchor = point(_,H,_), abs(H)<0.05.

% Perception. Ignore head jitter when deciding whether the leader has stopped.
perceive(leave(Seat),_,B,Next) :-
    ( B.location = [Seat|_] -> home_beliefs(B.clip,Next) ; Next = B ).
perceive(clock,_,B,B).
perceive(step(Seat,State,Radius),Now,B,Next) :-
    ( B.location = [Seat,OldRoom,_,_,_,OldCar,_,_|_],
      State = [Room,X,Y,Z,_,_,_,Car,_] ->
        Here = point(X,Y,Z),
        ( Room =:= OldRoom, Car =:= OldCar, separation(Here,B.anchor,D), D < 0.18 ->
            Seen = B
        ; Seen = B.put(_{anchor:Here,since:Now}) ),
        Next = Seen.put(_{observation:State,radius:Radius})
    ; Next = B ).
perceive(pet(Seat,Side,State,Players,Radius),Now,B,Next) :-
    State = [Room,X,Y,Z,_,_,_,Car,_],
    ( Car < 2, Now >= B.stroke,
      dog_position(B.location,Room,DX,DY,DZ),
      (X-DX)^2 + (Z-DZ)^2 =< 2.4^2 ->
        Again is Now+0.18,
        ( Now >= B.sound ->
            Clip = B.clip, SoundAt is Now+2.3, Following is 3-Clip
        ; Clip = 0, SoundAt = B.sound, Following = B.clip ),
        forall((member(visitor(_,[Room,_,_,_,_,_,_,C,_],PC),Players),C<2),
               deliver(PC,delight(Now,Room,Side,X,Z,Clip))),
        ( B.location = [Seat|_] ->
            Order = stay, Leader = -1, LX = DX, LZ = DZ
        ; Order = accompany, Leader = Seat,
          ( B.location == [] -> LX is DX+1.12, LZ is DZ-0.44
          ; LX = DX, LZ = DZ ) ),
        Next = B.put(_{order:Order,radius:Radius,location:[Leader,Room,LX,DY,LZ,Car,X,Z],
                       trail:[point(LX,DY,LZ)],remaining:8,observation:State,
                       anchor:point(X,Y,Z),since:Now,stroke:Again,sound:SoundAt,clip:Following})
    ; Next = B ).

dog_position([],102084071,-1.95,0,1.88).
dog_position([_,Room,X,Y,Z,Car,_,_|_],Room,X,Y,Z) :- Car < 2.

% Desires in priority order. Deliberation commits to the first applicable
% plan. A command overrides every spontaneous activity.
deliberate(B,Current,Now,Intention) :-
    once(desire(B,Current,Now,_,Intention)).

desire(B,_,_,obey,home) :- B.order == home.
desire(B,_,_,obey,stay) :- B.order == stay.
desire(B,_,_,companionship,ride) :- B.observation = [_,_,_,_,_,_,_,Car,_], Car >= 2.
desire(B,_,_,companionship,cross) :-
    B.location = [_,Old,_,_,_,Car,_,_|_], B.observation = [Room|_],
    ( Room =\= Old ; Car >= 2 ).
desire(B,ahead(U,V),_,companionship,ahead(U,V)) :-
    B.location = [_,_,PX,_,PZ,_,_,_,1,U,V],
    B.observation = [_,X,_,Z,_,_,_,0,_],
    (X-PX)*U+(Z-PZ)*V < 0.55, (X-PX)^2+(Z-PZ)^2 < 4.3^2.
desire(B,_,Now,rest,rest) :- quiet_floor(B), Now-B.since >= 24.
desire(B,Current,Now,curiosity,sniff(Leg,From,To,Tick)) :-
    quiet_floor(B), Now-B.since >= 4,
    Tick is floor((Now-B.since-4)*5), % Spend the fourth interval marking the corner found on the third.
    ( Tick >= 60, Tick < 80 -> Leg = 2 ; Leg is Tick div 20 ),
    ( Current = sniff(Leg,From,To,_) -> true
    ; B.location = [_,Room,X,_,Z|_], From = point(X,0,Z),
      ( Current = sniff(_,_,scent(_,_,_,History),_) -> Seen = History ; Seen = [] ),
      scent_goal(Leg,Room,B.radius,From,B.anchor,Seen,To) ).
desire(B,_,_,play,run(Goal,U,V)) :-
    B.remaining =< 0, B.observation = [Room,X,Y,Z,_,_,_,0,_],
    Room =\= 102084071, abs(Y)<0.05,
    B.trail = [Last|_], Here = point(X,Y,Z),
    separation(Last,Here,D), D >= 0.045, D < 0.7,
    open_approach(Here,Last,Goal,U,V).
desire(_,_,_,companionship,follow).

% Mirror hall.js wall sections in the eight-unit room. Keep nose clearance
% in metres, scaling only the architecture. Avoid the central door lanes.
wall_scent(R,point(X,0,Z),U,V) :-
    member(N-M,[1-0,0-1,(-1)-0,0-(-1)]), member(S,[-1,1]), K is R/4,
    ( Along is 1.33*K, Out is R-0.38*K-0.51, U=N, V=M
    ; Along is 2.45*K, Out is R-0.18*K-0.51, U=N, V=M
    ; Out is R-0.36*K-0.45, Along=Out,
      U is (N+S*M)/sqrt(2), V is (M-S*N)/sqrt(2) ),
    X is N*Out+S*M*Along, Z is M*Out-S*N*Along.

% Prefer a fresh scent nearby, retracing only if the way is blocked.
scent_goal(Leg,Room,R,From,Leader,Seen,To) :-
    findall(Score-scent(P,U,V,[P|Seen]),
            ( wall_scent(R,P,U,V),
              % Diagonal normals identify the paired columns in each corner.
              ( Leg =:= 2 -> U*V =\= 0 ; U*V =:= 0 ),
              separation(From,P,D), D > 0.8,
              clear_segment(From,P,Leader,1.15),
              ( Room =:= 102084071 -> clear_segment(From,P,point(-1.95,0,1.88),0.97)
              ; true ),
              ( memberchk(P,Seen) -> Penalty = 2 ; Penalty = 0 ),
              Score is D+Penalty+random_float*0.18 ),
            Options),
    ( keysort(Options,[_-To|_]) -> true ; To = scent(From,0,0,Seen) ).

% When starting close to a person or pedestal, allow moving away.
clear_segment(point(X,_,Z),point(A,_,C),point(P,_,Q),Radius) :-
    U is A-X, V is C-Z,
    T is min(1,((P-X)*U+(Q-Z)*V)/(U*U+V*V)),
    ( T =< 0 -> true ; (X+T*U-P)^2+(Z+T*V-Q)^2 >= Radius^2 ).

% Plans. A rest preserves the leader, unlike the explicit stay command.
enact(home,B,B).
enact(stay,B,B).
enact(Plan,B,Next) :-
    B.order == accompany,
    B.location = [Seat,_,PX,PY,PZ,_,LeadX,LeadZ|_],
    B.observation = [Room,X,Y,Z,_,_,_,Car,_],
    Here = point(X,Y,Z), Previous = point(PX,PY,PZ),
    ( Plan = ride ->
        Side is X * 0.6, Back is Z-0.65,
        Goal = point(Side,Y,Back), Path = [Goal], Remaining = B.remaining, Flag = []
    ; Plan = cross ->
        BackX is X+(PX-LeadX), BackZ is Z+(PZ-LeadZ),
        Goal = point(BackX,Y,BackZ), Path = [Here,Goal], Remaining = B.remaining, Flag = []
    ; Plan = run(Goal,U,V) ->
        Path = [Goal], Remaining = 18, Flag = [1,U,V]
    ; Plan = ahead(U,V) ->
        Goal = Previous, Path = [Goal], Remaining = B.remaining, Flag = [1,U,V]
    ; Plan = sniff(Leg,point(A,_,C),scent(point(DX1,_,DZ1),FX,FZ,_),Tick) ->
        % Ease into the next scent, then linger for the last 1.4 seconds.
        T is min(1,(Tick-20*Leg)/13), K is T*T*(3-2*T),
        GX is A+(DX1-A)*K, GZ is C+(DZ1-C)*K,
        Goal = point(GX,0,GZ), Path = B.trail, Remaining = B.remaining,
        ( Leg =:= 2, Tick >= 60, FX*FZ =\= 0 ->
            Phase is Tick-60, Flag = [mark,FX,FZ,Phase]
        ; T >= 1 -> Flag = [sniff,FX,FZ]
        ; Flag = [sniff] )
    ; Plan = follow ->
        B.trail = [Last|_], separation(Last,Here,D),
        ( D < 0.045 -> Points = B.trail, Remaining = B.remaining
        ; Points = [Here|B.trail], Remaining is B.remaining-min(D,0.6) ),
        trailing(Points,1.8,Path,Goal), Flag = []
    ; Goal = Previous, Path = B.trail, Remaining = B.remaining, Flag = [Plan] ),
    Goal = point(DX,DY,DZ),
    Next = B.put(_{location:[Seat,Room,DX,DY,DZ,Car,X,Z|Flag],trail:Path,remaining:Remaining}).

% Within the smallest room's clear central floor, approach the centre
% and stop a little to the right of the expected line of travel.
open_approach(point(X,_,Z),point(A,_,B),point(GX,0,GZ),U,V) :-
    R is sqrt(X*X+Z*Z), R >= 2.3, R =< 3.2,
    D is sqrt((X-A)^2+(Z-B)^2), D > 0.04,
    U is (X-A)/D, V is (Z-B)/D, X*U+Z*V < -0.94*R,
    GX is X+3*U+1.25*V, GZ is Z+3*V-1.25*U,
    GX*GX+GZ*GZ < 2.3^2.

separation(point(X,Y,Z),point(A,B,C),D) :-
    D is sqrt((X-A)^2+(Y-B)^2+(Z-C)^2).

trailing([P],_,[P],P).
trailing([P,Q|Tail],Left,[P|Path],Goal) :-
    separation(P,Q,D),
    ( D >= Left ->
        P = point(X,Y,Z), Q = point(A,B,C), K is Left/D,
        U is X+(A-X)*K, V is Y+(B-Y)*K, W is Z+(C-Z)*K,
        Goal = point(U,V,W), Path = [Goal]
    ; Remaining is Left-D, trailing([Q|Tail],Remaining,Path,Goal) ).
