%% root/0, child/0, grandchild/0
%
% Stop the parent to see how links affect its descendants.
% Compare with link(false).
%
% @author Adapted from an example in the Web Prolog book.

root :-
    spawn(child, _, [
        src_predicates([child/0, grandchild/0])
    ]),
    receive({}).

child :-
    spawn(grandchild, _, [
        src_predicates([grandchild/0])
    ]),
    receive({}).

grandchild :-
    receive({}).


/** <examples>

% Spawn three generations. Use actors/1 to list them.

?- spawn(root, Pid, [
       src_predicates([root/0, child/0, grandchild/0])
   ]).

?- actors(Alive).

% Stop the root. Both descendants stop with it.

?- exit($Pid, die).

?- actors(Alive).


% The child exits immediately. Its parent survives.

?- spawn((spawn(exit(die)), receive({})), Pid2).

?- actors(Alive).


% With link(false), the child survives its parent.

?- spawn(spawn(receive({}), _, [link(false)]), Pid3).

?- actors(Alive).

*/
