:- module(gc_roots_cleanup, [run/0]).

% A surviving old-to-young reference forces minor-GC root tracking. Each
% worker must release that tracking buffer when its thread is joined.
worker(Generational) :-
    set_prolog_flag(gc_generational, Generational),
    Box = box(old),
    garbage_collect,
    functor(Young, young, 1), arg(1, Young, 42),
    setarg(1, Box, Young),
    statistics(collections, Before),
    collect(Before, 1000),
    Box == box(young(42)).

collect(Before, Left) :-
    Left > 0,
    length(_, 1000),
    statistics(collections, Now),
    ( Now > Before -> true
    ; Next is Left-1, collect(Before, Next)
    ).

batch(Mode, N) :-
    forall(between(1, N, _),
           ( thread_create(worker(Mode), Id, [alias(gc_roots_worker)]),
             thread_join(Id, true)
           )).

run :-
    batch(false, 200),
    batch(true, 2000),
    format('Minor-GC references survived 2000 joined worker threads~n').
