%% myparallel(+Goals)
%
% Run goals concurrently with myparallel/1. Compare waiting for
% all answers with taking the first solution.
%
% @param	Goals - the goals to run concurrently.
% @author Torbjörn Lager

myparallel(Goals) :-
    maplist(par_solve, Goals, Pids),
    maplist(par_yield(Pids), Pids, Goals).

par_solve(Goal, Pid) :-
    self(Self),
    spawn((call(Goal), Self ! Pid-Goal), Pid, [
        monitor(true)
    ]).

par_yield(Pids, Pid, Goal) :-
    receive({
        Pid-Goal ->
            receive({
                down(Pid, _, true) ->
                    true
            }) ;
        down(_, _, false) ->
            tidy_up_all(Pids),
            fail ;
        down(_, _, exception(E)) ->
            tidy_up_all(Pids),
            throw(E)
    }).
    
    
%%  myfirst_solution(-Solution, +Goals)
%
% Keep the first solution and stop the other actors.
%
% Ignore failed goals and propagate exceptions. Drain pending
% messages after stopping the other actors.
%
% @param  Solution - unified with the first successful result.
%	@param	Goals    - the goals to race against each other.
%	@author Torbjörn Lager

myfirst_solution(Solution, Goals) :-
    maplist(first_solve(Solution), Goals, Pids),
    wait_first(Pids, Solution).

first_solve(Solution, Goal, Pid) :-
    self(Self),
    spawn((call(Goal), Self ! Pid-Solution), Pid, [
        monitor(true)
    ]).

wait_first([], _) :- !, fail.
wait_first(Pids, Solution) :-
    receive({
        _ - Solution ->
            tidy_up_all(Pids) ;
        down(Pid, _, false) ->
            select(Pid, Pids, Rest),
            wait_first(Rest, Solution) ;
        down(_, _, exception(Error)) ->
            tidy_up_all(Pids),
            throw(Error)
    }).


%%  Utility predicate
%

tidy_up_all(Pids) :-
    maplist(tidy_up, Pids).

tidy_up(Pid) :-
    demonitor(Pid),
    exit(Pid, kill),
    drain_mailbox(Pid).

drain_mailbox(Pid) :-
    receive({
        Msg if arg(1, Msg, Pid) ->
            drain_mailbox(Pid)
    }, [
        timeout(0)
    ]).


/** <examples>

% All three goals succeed. time/1 shows the whole thing takes
% about as long as the SLOWEST goal, not their sum -- they really
% did run at once.

?- time(myparallel([(X=a,sleep(1)),(Y=b,sleep(3)),(Z=c,sleep(2))])).

% One goal fails: myparallel/1 fails fast, killing the others
% rather than waiting for them.

?- time(myparallel([(X=a,sleep(1)),(Y=b,fail),(Z=c,sleep(2))])).

% One goal throws (sleep(a) is a type error): the exception
% propagates out, again after tearing the siblings down.

?- time(myparallel([(X=a,sleep(1)),(Y=b,sleep(a)),(Z=c,sleep(2))])).

% Race two goals; the faster one (1s) wins and binds X=b, the
% slower is cancelled.

?- time(myfirst_solution(X, [(sleep(2),X=a),(sleep(1),X=b)])).

*/
