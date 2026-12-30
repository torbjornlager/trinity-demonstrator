#!/usr/bin/env python3
"""Delegate the runtime algorithm guard to the pinned browser package."""
import argparse
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import shutil
from pinned_browser import check as browser_check
from setup_swi import check, DEFAULT

def native_execution(text):
    """Project native invocation cleanup and selected(T,Index) onto shared code.

    Keep the pinned browser checker intact. Match complete helper bodies so
    changed guard calls, priority or deduplication semantics still fail.
    """
    # The browser checker excludes inline child cancellation on both hosts.
    # Native SWI now delegates it to a helper shared with interpreter shutdown.
    # Require the same position between onexit and configuration deletion.
    if 'stop_invocations/1' in text:
        cleanup = '    stop_invocations(State),\n'
        sequence = ('    forall(statechart_actor:onexit(State, Content), execute_content(Content)),\n'
                    + cleanup + '    configuration_delete(State),\n')
        if text.count(sequence) != 1 or text.count(cleanup) != 1:
            sys.exit('statechart WASM shared microstep algorithm: FAIL (native state exit)')
        text = text.replace(cleanup, '', 1)
    text = text.replace("""    dedup_selected(EnabledTransitions0, [], EnabledTransitions1),
    remove_conflicting_transitions(EnabledTransitions1, Selected),
    maplist(trace_transition, Selected, EnabledTransitions).""", """    dedup(EnabledTransitions0, EnabledTransitions1),
    remove_conflicting_transitions(EnabledTransitions1, EnabledTransitions),
    maplist(trace_transition, EnabledTransitions).""")
    text = text.replace("""    clause(statechart_actor:after_transition(Source, Key, _Delay,
                                             Condition, Targets, Actions), true, RefId),
    traced_condition(Source, RefId, Condition, Index),
    trace_transition(selected(t(Source, Targets, Actions), Index), Transition),""",
                        """    statechart_actor:after_transition(Source, Key, _Delay,
                                      Condition, Targets, Actions),
    evaluate_condition(Condition),
    Transition = t(Source, Targets, Actions),
    trace_transition(Transition),""")
    text = text.replace("""select_transition(Event, State, selected(t(Ancestor, Targets, Actions), Index)) :-
    ( Event == null -> Trigger = '' ; Trigger = Event ),
    ancestor(State, null, Ancestor),
    clause(statechart_actor:transition(Ancestor, Trigger, Condition, Targets, Actions),
           true, Ref),
    traced_condition(Ancestor, Ref, Condition, Index).""", r"""select_transition(null, State, t(Ancestor, Targets, Actions)) :-
    ancestor(State, null, Ancestor),
    statechart_actor:transition(Ancestor, '', Condition, Targets, Actions),
    evaluate_condition(Condition).
select_transition(Event, State, t(Ancestor, Targets, Actions)) :-
    Event \== null,
    ancestor(State, null, Ancestor),
    statechart_actor:transition(Ancestor, Event, Condition, Targets, Actions),
    evaluate_condition(Condition).""")
    text = text.replace("""traced_condition(State, Ref, Condition, Index) :-
    statechart_inspection:transition_index(State, Ref, Index),
    ( evaluate_condition(Condition)
    -> statechart_inspection:emit(guard_result(State, Index, true))
    ;  statechart_inspection:emit(guard_result(State, Index, false)), fail
    ).""", "")
    text = text.replace("""dedup_selected([], _, []).
dedup_selected([selected(T,I)|Rest], Seen, Result) :-
    ( memberchk(T, Seen)
    -> dedup_selected(Rest, Seen, Result)
    ;  Result = [selected(T,I)|Tail],
       dedup_selected(Rest, [T|Seen], Tail)
    ).""", "")
    text = text.replace("""trace_transition(selected(T, Index), T) :-
    T = t(State, Targets, _),""", "trace_transition(t(State, Targets, _)) :-")
    text = text.replace("    statechart_inspection:emit(transition_fired(State, Index)),\n", "")
    text = text.replace("conflict(selected(Transition1,_), selected(Transition2,_), Configuration) :-",
                        "conflict(Transition1, Transition2, Configuration) :-")
    for source in ("Source", "OtherSource"):
        text = text.replace(f"selected(t({source}, _, _), _)", f"t({source}, _, _)")
    return text


if __name__ == '__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--native-root',type=Path)
    p.add_argument('--wasm-dir',type=Path)
    a=p.parse_args()
    package,_=browser_check()
    if a.native_root is None or a.wasm_dir is None:
        state=check(Path(os.environ.get('WP_NATIVE_STATE',str(DEFAULT))))
        a.native_root=a.native_root or Path(state['native_root'])
        a.wasm_dir=a.wasm_dir or Path(state['wasm_root'])
    with tempfile.TemporaryDirectory() as tmp:
        source = a.native_root / 'prolog/web_prolog'
        target = Path(tmp) / 'prolog/web_prolog'
        (target / 'wasm').mkdir(parents=True)
        for name in ('wasm/sxml_schema.pl', 'statechart_runtime.pl'):
            shutil.copyfile(source / name, target / name)
        executor = 'statechart_exec.pl'
        (target / executor).write_text(native_execution((source / executor).read_text()))
        raise SystemExit(subprocess.call([
            sys.executable, str(package / 'tools/check_statechart_wasm_equivalence.py'),
            '--native-root', tmp, '--wasm-dir', str(a.wasm_dir)]))
