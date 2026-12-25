# Browser execution in Studio

Keep the worker as the Studio default. Consider a separate advanced
browser setting for programs that need the page DOM once program
replacement works on the main thread. Both models run SWI-Prolog
compiled to WebAssembly. The language menu controls Prolog semantics
independently of where execution takes place.

## Follow-up

Studio now defaults to Web Worker and offers Main thread separately.
The main engine reconsults the editor file in place. Regression checks
cover replacement, deletion, empty source, recovery after invalid input,
session disposal and restoring the saved mode. The measurements below
describe the original implementation.

## Local Chrome observations

Using a fresh page per mode, create a SwiWasmNode with language
`swi`, sharedDatabaseUrl set to null and mode `worker` or `main`.
Load the following program and run `busy` three times while recording
a 10 ms page timer. Include query start and completion as samples.

```prolog
busy :- get_time(N), T is N+0.4, spin(T).
spin(T) :- get_time(N), (N >= T -> true ; spin(T)).
```

| Observation | Worker | Main thread |
| --- | --- | --- |
| Longest timer gap per run, ms | 11, 12, 11 | 40, 40, 40 |
| Abort scheduled for 60 ms, dispatched / query ended | 61 / 68 ms | 91 / 92 ms |
| Subsequent query of true | Success | Success |
| Direct page helper and DOM node creation | Unavailable | Success |
| Query after Studio shell replacement | Success | Undefined predicate |

These timings describe one cooperative loop on one machine. They
do not establish an upper bound on interruption latency.

For the last check, await `node.replaceSwiWasm2Shell("fresh(ok).")`
and then query `fresh(ok)` on the same node. The replacement path
spawns a worker shell. In main mode the next query still uses the
page engine and reports an existence error for fresh/1.

Before exposing a switch, implement main-thread program replacement,
verify that old definitions disappear, and test abort, recovery and
session disposal through Studio. The main engine has one session owner
per page. Explain direct page access when offering this option.
