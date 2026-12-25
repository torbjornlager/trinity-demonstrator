%% rpc(+Node, +Goal) is nondet.
%% rpc(+Node, +Goal, +Options) is nondet.
%
% Run a goal on a remote node. Use Next to fetch more answers.

edge(a, b).
edge(b, c).
edge(c, d).
edge(a, d).

path(X, Y) :- edge(X, Y).
path(X, Y) :- edge(X, Z), path(Z, Y).


/** <examples>

% Call a built-in on a remote node; backtracking enumerates X =
% a, b, c across the network.

?- rpc('https://n1.elfenbenstornet.se', member(X, [a,b,c])).

% Supply the code the call needs -- as a clause list, then as
% text.

?- rpc('https://n1.elfenbenstornet.se', p(X), [
       src_list([p(a),p(b),p(c)])
   ]).

?- rpc('https://n1.elfenbenstornet.se', p(X), [
       src_text('p(a). p(b). p(c).')
   ]).

% Ship our own local predicates (edge/2, path/2) to the remote
% node and run a recursive query there.

?- rpc('https://n1.elfenbenstornet.se', path(a, X), [
       src_predicates([edge/2, path/2])
   ]).

% A three-node call: n3 runs the goal, loading its code from n2.

?- rpc('https://n3.elfenbenstornet.se', ancestor_descendant(X,Y), [
       src_uri('https://n2.elfenbenstornet.se')
   ]).

?- rpc(localhost, ancestor_descendant(X,Y),
       [src_uri('https://n2.elfenbenstornet.se')
   ]).

*/
