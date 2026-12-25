%% Getting answers through backtracking.
%
% Request the next solution by message. The actor resumes its
% search on demand.
%
% @author Adapted from an example in the Web Prolog book.

human(socrates).
human(plato).
human(aristotle).


/** <examples>

% Spawn the enumerator. It sends socrates straightaway, then
% blocks.

?- self(Self),
   spawn(( human(Who),
           Self ! Who,
           receive({
               next -> fail ;
               stop -> true
           })
         ), Pid, [
       src_predicates([human/1])
   ]).

?- flush.

% Each `next` drives one step of backtracking: the receive fails,
% human/1 backtracks to its next solution, and that solution is
% sent on.

?- $Pid ! next.

?- flush.

?- $Pid ! next.

?- flush.

% `stop` lets the goal succeed and the actor terminate normally.

?- $Pid ! stop.

*/
