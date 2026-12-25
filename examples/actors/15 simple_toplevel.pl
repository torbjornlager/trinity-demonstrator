%% mytoplevel(-Pid)
%
% Start a toplevel actor. Send it a goal, then ask for more
% answers or stop the search.
%
% @param	Pid - the pid of the spawned toplevel actor.
% @author A hand-built toplevel sketch, in Web Prolog.


mytoplevel(Pid) :-
    mytoplevel(Pid, []).

mytoplevel(Pid, Options) :-
    self(Self),
    spawn(session(Pid, Self), Pid, Options).

session(Pid, Parent) :-
    receive({
        '$call'(Template, Goal) ->
            (   call_cleanup(Goal, Det=true),
                (   var(Det)
                ->  Parent ! success(Pid, Template, true),
                    receive({
                        '$next' -> fail ;
                        '$stop' -> true
                    }),
                    !
                ;   Parent ! success(Pid, Template, false)
                )
            ;   Parent ! failure(Pid)
            )
    }),
    session(Pid, Parent).


mytoplevel_call(Pid, Template, Goal) :-
    Pid ! '$call'(Template, Goal).

mytoplevel_next(Pid) :-
    Pid ! '$next'.

mytoplevel_stop(Pid) :-
    Pid ! '$stop'.


/** <examples>

% Spawn the toplevel actor. Only session/2 runs inside it.

?- mytoplevel(Pid, [
       src_predicates([session/2])
   ]).

% Start a goal and collect the first solution (X = a). The
% success message also says whether more solutions remain.

?- mytoplevel_call($Pid, X, member(X, [a,b,c])),
   receive({Msg -> true}).

% Ask for the next solution (X = b); each '$next' drives one step
% of backtracking inside the actor. Repeat to reach X = c.

?- mytoplevel_next($Pid),
   receive({Msg -> true}).

% Abandon the search. The actor loops back to idle, ready for
% another '$call'.

?- mytoplevel_stop($Pid).

*/
