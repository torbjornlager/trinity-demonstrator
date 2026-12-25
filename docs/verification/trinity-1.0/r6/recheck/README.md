# R6 language comparison · 25 December 2026

[Explore the results](language.html) or open the [query matrix](comparison.csv),
[predicate inventory](predicates.csv) and [boundary checks](boundaries.csv).
The [original comparison](../README.md) remains available.

## Outcome

All 335 assertions agreed across the native ACTOR WebSocket, Chrome
Web Worker and Chrome main thread within each language. The two
languages differed on 36 assertions. The suite contains 223 feature
assertions and 112 standard library cases. All 112 library cases
succeeded on each of the six paths. The inventory lists 2,667 predicate
indicators. An inventory entry alone says nothing about call permission.

| Original discrepancies | Portable Web Prolog | Native SWI-Prolog |
|---|---|---|
| Five implicit reader cases | Double quotes read as character lists | Double quotes read as strings |
| Three zero-argument compound queries | Portable representation error | Local evaluation succeeds |
| `succ(1,2.0)` | Integer type error | Fails |

The comparison records success, failure and formal error class. Many
assertions check specific bindings inside the goal. The comparison does
not establish full identity of all returned values or diagnostic wording.
The ordinary SWI control with goal expansion agrees with Native SWI-Prolog
on 304 assertions. The other 31 all require Web Prolog additions.
27 exercise the extra library predicates, two more directly exercise
maplist/6 and countall/2, and two use self/1 and make_ref/1.
The original unexpanded control has one additional difference. It passes
the term D.x to call/1 without expanding dict access in terms-5.

The native reader wrapper is imported only into portable actor modules.
Explicit double_quotes options still win. The native session rewrite uses
compound_name_arguments/3 so a zero-argument compound survives rewriting.
The browser bridge supplies the checked successor relation in portable mode.

## Boundaries and regression checks

The 42 boundary probes cover source, option and callback readers, child
actors, two rejected answers and a subsequent successful query. A local
test such as `compound(f())` succeeds in Native mode. Sending `X = f()`
back as a binding remains outside the portable answer format. Cyclic
answers report a cyclic_term representation error. Paired sessions
alternated five calls per language, then reconnected and repeated.

The separate browser library harness passed 226 checks including two
child actors. Browser session checks passed 55 worker and 70 main-thread
checks, plus 61 promise checks. Typed transport passed 16 checks. The
Studio language suite passed across ACTOR, ISOTOPE, ISOBASE and both
browser paths. Native checks passed LINT, TEXT, T0, T1_NATIVE, T2,
T3_NATIVE, T4_NATIVE and T5, including the following retests.

- Added the portable reader to the layer inventory. Reran LINT.
- Supplied the Studio examples through WP_ASSET_ROOT for T3_NATIVE.
- The archived demonstrator cannot acknowledge swi_text_1. T5 now
  checks explicit rejection on that peer and exercises successful
  RPC, paging, once and promises against the current HTTP listener.
  Legacy WebSocket and golden response checks remain. No automatic
  retry or transparent typed RPC to legacy peers is claimed.

## Reproduction

The inputs were local edits on native cee2d76 and browser a8f65c6
with Studio 09a5497 assets. The native comparison tree omitted the
unrelated Observer edits. This is development evidence. Revalidate
the production archives when the revised dependencies are pinned.

Use the same SWI-Prolog 11.0.4 Linux arm64 Docker image and matching
WASM preload tree as the baseline. Use Chrome with Playwright available
to Node. Supply absolute paths to the native source, unpacked matching
browser package and preload tree. From this directory run

~~~sh
out=$(mktemp -d)
sh run.sh "$out" "$NATIVE" "$BROWSER_PACKAGE" "$PRELOAD"
for file in comparison.csv predicates.csv boundaries.csv; do
  cmp "$out/$file" "$file"
done
python3 ../view.py --recheck
~~~

The container has no public ports or external network. The original
wire.txt probe in the results directory deliberately exercises the
legacy reader. See the typed transport tests for negotiated values.
