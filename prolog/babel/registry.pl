% Included by together.pl. Only this actor owns the invitation list.
% Each entry is party(Key,Group,GroupRef,[member(Seat,PC,Ref),...]).
registry(Parties) :-
    receive({
        join(Key,PC) ->
            ( admit(Key,PC,Parties,Next,Group,Seat) ->
                deliver(PC,joined(Group,Seat)),
                registry(Next)
            ; deliver(PC,full),
              registry(Parties)
            )
    ;   down(Pid,Ref,_) ->
            departed(Pid,Ref,Parties,Next),
            registry(Next)
    ;   stop -> true
    }).

admit(Key,PC,Parties,[party(Key,Group,GRef,Members)|Rest],Group,Seat) :-
    ( selectchk(party(Key,Group,GRef,Used),Parties,Rest) -> true
    ; length(Parties,N), N < 24,
      spawn(start_group,Group),
      monitor(Group,GRef),
      Used = [], Rest = Parties
    ),
    once((between(0,3,Seat), \+ memberchk(member(Seat,_,_),Used))),
    monitor(PC,Ref),
    Members = [member(Seat,PC,Ref)|Used].

% Match both PID and monitor reference. A late notification for a retired
% group must never evict a new occupant of the same invitation or seat.
departed(Pid,Ref,Parties,Next) :-
    ( select(party(Key,Group,GRef,Members),Parties,Rest),
      selectchk(member(Seat,Pid,Ref),Members,Remaining) ->
        ( Remaining == [] ->
            deliver(Group,stop),
            Next = Rest
        ; deliver(Group,leave(Seat)),
          Next = [party(Key,Group,GRef,Remaining)|Rest]
        )
    ; selectchk(party(_,Pid,Ref,Orphans),Parties,Next) ->
        forall(member(member(_,PC,_),Orphans),deliver(PC,stop))
    ; Next = Parties
    ).
