# R6 · What changes in Web Prolog?

**Historical baseline.** See the [completed recheck](recheck/README.md) for both language modes.

Open [the offline comparison](language.html) in a browser. Filter by predicate,
goal or difference. The [observations](observations.csv) and [inventory](predicates.csv)
are also available as CSV. Use a text viewer or import columns as text to
preserve Prolog operators. The [proposed contract](CONTRACT.md) is a design
for review. No runtime or Studio settings were changed.

## Finding

The current portable environment is SWI with a character-list reader,
additional predicates, context-specific wrappers and a distribution contract.
It already exposes real strings and many SWI extensions. The documented
portable catalogue is smaller than the set of goals that happen to work.
A mode switch needs an explicit contract for parsing and exchanging terms.
A flag alone leaves some readers and the wire format unchanged.

We compared SWI-Prolog 11.0.4 with the [F5 archive](../f5/verified-release.json)
using a native ACTOR WebSocket session and both Chrome browser execution
models. The ordinary SWI process ran in the same Linux arm64 image as the
native node. A fifth control changed only user:double_quotes to chars
before loading the source and parsing goals.

| Comparison | Different outcomes in 223 feature cases | Different outcomes in 112 library cases |
| --- | ---: | ---: |
| Ordinary SWI vs native Web Prolog | 34 | 27 |
| Ordinary SWI vs browser worker | 35 | 27 |
| SWI chars vs native Web Prolog | 13 | 27 |
| SWI chars vs browser worker | 4 | 27 |
| Native Web Prolog vs browser worker | 9 | 0 |
| Browser worker vs browser main | 0 | 0 |

These are selected assertions, sometimes complementary tests of one feature.
They are not percentages of the language. Of the 34 native differences,
26 matched the chars control. Five other cases that agreed with ordinary
SWI diverged from that control, all involving implicit term readers.
That explains why the control leaves 13 differences rather than eight.

## Feature findings

| Feature and case | Ordinary SWI | Native ACTOR | WASM worker and main |
| --- | --- | --- | --- |
| Double quotes, text-1–8 | String, atomic | List of one-character atoms, compound when nonempty | Same as native |
| Empty double quotes | Empty string | Empty list | Empty list |
| Backquotes, text-9 | Character codes | Character codes | Character codes |
| Construct a string with atom_string/2, text-11 | String | String | String |
| string_length("ab",2), text-15 | Succeeds | Succeeds | Succeeds |
| string_concat("a","b",S), text-16 | Succeeds | Type error on list | Type error on list |
| split_string/4, text-17 | Returned strings equal quoted literals | Equality fails | Equality fails |
| term_string/2 reading quoted text, text-26–27 and source-8–9 | String | String | Character list |
| Explicit double_quotes option, text-44–45 | Honoured | Honoured | Honoured |
| Literal in a source fact, source-1–2 | String | Character list | Character list |
| Quoted DCG terminal, source-3–6 | Consumes integer codes | Consumes character atoms | Consumes character atoms |
| Dict access in source, source-10 | Succeeds | Succeeds | Succeeds |
| Zero-argument compound f(), terms-6–7 and extensions-9 | Accepted | Portable representation error | Accepted locally |
| succ(1,2.0), libraries-28 | Fails | Integer type error | Fails |
| maplist/6–8 and countall/2 | Missing in this baseline | Provided | Provided |
| self/1 and make_ref/1 | Missing | Provided | Provided |

Three differences account for all nine native versus browser cases.
Implicit term readers account for five, zero-argument compounds for three,
and succ/2 for one. The browser test of f() was local. It does not show
that a remote peer can decode it. Failure means the assertion had no
solution. The CSV separates that from an exception and records its class.

### A string is already possible

~~~prolog
?- atom_string(ab, S), string(S), S == "ab".
~~~

In ordinary SWI the final equality succeeds. With portable quotes the first
two goals succeed and the equality fails. A user can therefore hold two
different representations of the same text in a single portable query.
The difference is observable in sorting, concatenation and formatted output.
Changing quote mode should never rewrite existing data silently.

### Other constructs

The selected tests also exercised unification, occurs checks, ordering,
collections, attributed variables, delayed goals, dicts, soft cut, cleanup,
exceptions, higher-order calls, arithmetic, rationals, large integers, Unicode,
list utilities, regex matching and local dynamic clauses. See [the actual
assertions](features.json). Both raw engines listed the same 79 arithmetic
indicators. This does not guarantee identical numerical results or limits.
Local success for SWI-specific predicates such as is_dict/1, dif/2, freeze/2
and re_match/2 does not make them portable across other Prolog systems.

The [standard library suite](https://github.com/torbjornlager/swi-wasm-node/blob/e6f7186/tests/fixtures/standard-library.json)
had 112 successful cases in each Trinity session. Each browser model also
passed its separate child-actor check. Ordinary SWI and SWI chars each
passed 85 cases. The other 27 encountered existence errors in tests of
maplist/6–8 and countall/2. The native [catalogue](https://github.com/torbjornlager/swi-prolog-node/blob/991332c/docs/WEB_PROLOG_BUILTINS.md)
and [route matrix](https://github.com/torbjornlager/swi-prolog-node/blob/991332c/docs/WEB_PROLOG_BUILTINS_ACCEPTANCE_MATRIX.md)
still call these proposals. Their [implementation](https://github.com/torbjornlager/swi-prolog-node/blob/991332c/prolog/web_prolog/standard_library.pl)
and session results supersede that claim. The test did not establish
availability on every HTTP route.

### Terms crossing a boundary

The [native codec replay](wire.txt) used the packaged wire_text module.
A SWI string containing ab came back as [a,b] and an empty string as [].
An atom, a list of codes and a character list preserved identity. f() and
the atom '[]' were rejected. The [native reader](https://github.com/torbjornlager/swi-prolog-node/blob/991332c/prolog/web_prolog/wire_text.pl)
selects the portable text mode. The [worker](https://github.com/torbjornlager/swi-wasm-node/blob/e6f7186/web/swi_wasm_actor_worker.js)
and [main engine](https://github.com/torbjornlager/swi-wasm-node/blob/e6f7186/web/vendor/swi-wasm-node.js)
distinguish language_read (chars) from wire_read (string). These are codec
observations, not a complete cross-node transport test.

A direct exploratory cyclic answer was rejected by the native session
and the worker did not return before the diagnostic was stopped. This is
unresolved. The repeatable suite checks cyclic terms locally under double
negation to avoid returning a cycle. It makes no claim of cyclic transport.

## Reading the 2,667 indicator rows

* The SWI and WASM columns combine system built-ins and INDEX.pl entries.
  A module name indicates indexed provenance. The native iso label is SWI's
  predicate property. Enumeration excludes dollar-prefixed system names.
  Explicit index and policy records can still name internal predicates.
* Native listed 674 system predicates, WASM 627. Including library indexes,
  1,856 indicators appear on both sides, 510 only in the native inventory
  and 134 only in the browser inventory. Some differences reflect how
  libraries are indexed. An index entry alone proves neither successful
  autoloading nor permission to call it.
* Additional rows cover arithmetic, Web Prolog families, wrappers, policy
  patterns and documented ordinary routes. A name/arity can occur in
  multiple categories. The 188 route rows reproduce historical documentation.
  A blank means no entry from that source. Policy patterns can be conditional
  on arguments. For example, actor-local write/1 and ambient stream I/O
  have different rules despite overlapping names.
* [Profile policy](https://github.com/torbjornlager/swi-prolog-node/blob/991332c/prolog/web_prolog/node_profile_policy.pl)
  sets route ceilings. Actor-local database lifetime, permissions, imports,
  family settings, callbacks, directives and statechart context also matter.
  Session I/O is redirected. A language mode must preserve all these checks.
  The inventory is a finite snapshot. It cannot enumerate arbitrary future
  modules, user-defined predicates or every possible argument mode.

## Repeat

Use Node 22, Chrome 159, Playwright, Python 3 and Docker with the local
trinity-swi:11.0.4 arm64 image from R5. Use clean browser e6f7186 and
native 991332c source trees. PRELOAD is the directory extracted from
inputs/preload.tar.gz in the [companion](../f5/COMPANION.md).
Set the following arguments to absolute paths. Start in this directory.

~~~sh
work=$(mktemp -d)
sh collect.sh "$work" "$ARCHIVE" "$BROWSER" "$NATIVE" "$PRELOAD"
cmp "$work/predicates.csv" predicates.csv
cmp "$work/observations.csv" observations.csv
cmp "$work/wire.txt" wire.txt
python3 view.py
~~~

The disposable native fixture has no external network or published ports.
It uses the ACTOR profile and blacklist policy with local test access.
It sends one goal at a time in a private application module. The browser
uses the packaged worker and main via the public session API. Ordinary
SWI loads the same fixture in user with the JSON test harness. The tests
compare success, failure and error classes. They do not compare rendered
answers, stack traces or all solutions unless the goal checks them.
Two clean runs agreed on the four primary outcomes. A further run added
the chars control and repeated those results. No deployment was involved.
