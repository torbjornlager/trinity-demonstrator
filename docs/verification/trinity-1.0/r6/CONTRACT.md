# Proposed R6 language contract

**Decision for review.** Offer Portable Web Prolog (default) and
SWI-Prolog with Web Prolog actors. Keep the existing engines, node
profiles and permission model. The [baseline](README.md) records current
behaviour. The following rules are proposals.

## What should change?

| Construct | Portable | SWI |
| --- | --- | --- |
| Double-quoted source and query literals | Character atoms in a list | SWI string |
| Empty double-quoted literal | [] | Empty SWI string |
| Backquotes and single quotes | Codes and atoms | Codes and atoms |
| Quoted DCG terminal | Character atoms | Codes, as in ordinary SWI |
| Implicit term readers in application code | Use chars consistently | Use string consistently |
| Explicit reader option | Honour the local override | Honour the local override |
| Genuine SWI strings created by library calls | Preserve locally as extensions | Preserve |
| Dicts, attributed variables and SWI libraries | Document as extensions where available | Use engine implementation where available |
| Zero-argument compounds | Consistent portable representation error | Allow locally, check transport separately |
| succ/2 | Apply the checked integer relation consistently | Use SWI semantics |
| maplist/6–8, countall/2 and actor predicates | Retain | Retain as Web Prolog additions |
| Application callbacks and meta-calls | Retain admission and context checks | Retain admission and context checks |
| I/O, database lifetime, resource limits and privileges | Existing node and actor policy | Same policy |

Portable should promise a common subset. Avoid withdrawing working SWI
extensions from existing programs in this change. A strict portability
checker would be a separate feature. SWI mode cannot promise every
desktop facility inside WASM or a managed remote session.

## Where the selection belongs

1. A saved program or chart records its language. Documents without
   metadata retain portable semantics. The Studio setting supplies the
   default for new documents. Changing an existing program is explicit.
2. Creating a session fixes its language before the first source read.
   A change starts a fresh session and warns about transient state.
   Never change a process-wide flag on a running multi-user node.
3. Child actors inherit the creator's language by default. An explicit
   override governs newly read source, not terms already constructed.
   Shared service code keeps its own declared semantics.
4. Requests with no persistent session need an explicit mode or the
   portable default. An older endpoint must report unsupported mode
   before accepting SWI source. A client cannot silently reinterpret it.
5. The program and its application module agree on readers for queries,
   source, DCGs, dynamically compiled clauses, input and statechart
   expressions. Host implementation modules keep their own defaults.

## Transport decision

The [typed WebSocket experiment](transport/README.md) preserved strings
and character lists with the existing writer and a dedicated value reader.
It provides evidence for an opt-in codec. Live distribution and HTTP RPC
still need end-to-end trials.

Keep language choice separate from the encoding of values. A received term
should retain the sender's type regardless of the receiver's source mode.
Do not globally change how protocol 1 reads quotes. Existing peers depend
on its conventions. Negotiate a type-preserving capability for native
strings, or reject an unsupported value explicitly when preservation is
required. Do not silently downgrade an SWI string to a character list.
Specify the supported term set separately for RPC, answers, actor messages,
source options and statechart events. Test all four sender/receiver mode
pairs and mixed-version peers before promising distributed SWI semantics.

## Implementation and acceptance

* Replace startup-only selection in the native text configuration with
  explicit per-session context. Review node_call_context, node_ws,
  isolation, control_guard, the profile source reader and wire_text.
  The two browser implementations have separate language and wire readers.
  Review the explicit chars setting in statechart_wasm_model.pl as well.
* Keep Web Prolog operators and actor expansion available in both modes.
  Pin the parsing module for nested readers. Explicitly test operator
  precedence, goal expansion, guards and tail calls after this change.
* First reconcile the nine divergent native/browser cases in the baseline.
  Record compatibility decisions before changing portable results. Resolve
  or bound the cyclic-answer issue. Update the stale library catalogue.
* Run paired portable and SWI sessions concurrently on one node. Alternate
  identical queries and source loads in both sessions, then spawn children,
  restart, reconnect and reload saved programs. Verify no mode leakage.
* Compare the SWI column with ordinary SWI for the feature assertions,
  except agreed Web Prolog or platform-specific differences. Maintain the
  112 library cases, child checks, actor/session policy and statechart tests.
  Add explicit transport, I/O and persistence tests. Re-run affected release
  checks against the new candidate.

R6 can close once the scope of the two modes, compatibility changes and
transport strategy are accepted. Implementation belongs to a later step.
