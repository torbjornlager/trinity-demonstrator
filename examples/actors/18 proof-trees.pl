%% From answers to explanations, locally and across nodes.
%
% Compare a local answer with its proof tree. The last query uses
% n3 and n4.

% Knowledge base

:- dynamic mortal/1, human/1.

mortal(X) :- human(X).
human(socrates).

% Interpreter

prove(true, true) :- !.
prove(rpc(URI, A), Proof) :- !,
    prove(rpc(URI, A, []), Proof).
prove(rpc(URI, A, Options), Query@URI/Proof) :- !,
    rpc(URI, prove(A, Query/Proof), [
        src_predicates([prove/2])
      | Options
    ]).
prove((A, B), (ProofA, ProofB)) :- !,
    prove(A, ProofA), prove(B, ProofB).
prove(A, A/Proof) :- clause(A, B), prove(B, Proof).

/** <examples>

% An answer: Who = socrates.

?- mortal(Who).

% An explanation: mortal(socrates)/(human(socrates)/true).

?- prove(mortal(Who), Proof).

% Only prove/2 travels to n3. Use Next to see which proofs also
% rely on human/1 facts from n4.

?- prove(rpc('https://n3.elfenbenstornet.se', mortal(Who)), Proof).

*/
