:- module(local_web_datamodel, []).

/** <module> Datamodel inspection for Studio on a local native node

The pinned interpreter has ordinary traces but no datamodel_snapshot.
Observe only Studio's opt-in traced charts, using the same trace shape as
the browser runtime. The SXML schema allows one root datamodel. Keep the
observer scoped to one interpreter call, including failure and shutdown.
*/
:- use_module(library(prolog_wrap)).
:- use_module(library(solution_sequences), [limit/2]).
:- thread_local inspecting/0, owned/3, previous/1.

install :-
    wrap_predicate(statechart_actor:interpret_text_trace(Trace, Text),
                   studio_data, Run, inspect_chart(Trace, Text, Run)),
    wrap_predicate(statechart_actor:assert_local(Module, Term),
                   studio_data, Load, (call(Load), record_clause(Module, Term))),
    wrap_predicate(statechart_runtime:initialise_event_processing,
                   studio_data, Init, (call(Init), snapshot)),
    wrap_predicate(statechart_runtime:execute_content(_Content),
                   studio_data, Exec, (call(Exec), snapshot)).

:- meta_predicate inspect_chart(+, +, 0).
inspect_chart(true, Text, Run) :-
    sub_string(Text, _, _, 0, "<!--trinity:inspect-datamodel-->"), !,
    setup_call_cleanup(assertz(inspecting), call(Run),
                       (retractall(inspecting), retractall(owned(_,_,_)), retractall(previous(_)))).
inspect_chart(_, _, Run) :- call(Run).

record_clause(Module, Term) :-
    ( inspecting
    -> forall(indicator(Term, F, N),
              (owned(Module,F,N) -> true ; assertz(owned(Module,F,N))))
    ;  true
    ).

indicator((:- dynamic(Spec)), F, N) :- !, dynamic_indicator(Spec, F, N).
indicator((:- _), _, _) :- !, fail.
indicator((Head :- _), F, N) :- !, functor(Head, F, N).
indicator(Fact, F, N) :- functor(Fact, F, N).

dynamic_indicator(F/N, F, N) :- atom(F), integer(N), N >= 0.
dynamic_indicator((A,B), F, N) :- (dynamic_indicator(A,F,N); dynamic_indicator(B,F,N)).

snapshot :-
    ( inspecting, owned(_,_,_)
    -> ignore(catch(send_changes, E, control_guard:rethrow_reserved(E)))
    ;  true
    ).

send_changes :-
    findall(Text, limit(41, clause_text(Text)), All),
    ( length(All, 41) -> append(Facts, [_], All), Truncated = true
    ; Facts = All, Truncated = false ),
    Data = [data('#root', Facts, Truncated)],
    ( previous(Data) -> true
    ; statechart_runtime:root_state(Root),
      findall(Id, (statechart_actor:n(_,Id), Id \== Root), Ids),
      statechart_actor:emit_trace(datamodel_snapshot(Ids, Data)),
      retractall(previous(_)), assertz(previous(Data))
    ).

% Never call a datamodel predicate or enumerate the shared database.
clause_text(Text) :-
    owned(Module, F, N),
    functor(Head, F, N),
    predicate_property(Module:Head, dynamic),
    \+ predicate_property(Module:Head, imported_from(_)),
    clause(Module:Head, Body),
    ( Body == true -> Clause = Head ; Clause = (Head :- Body) ),
    numbervars(Clause, 0, _),
    with_output_to(atom(Text),
        ( write_term(Clause, [quoted(true),numbervars(true),max_depth(64)]),
          write('.') )).

:- initialization(install).
