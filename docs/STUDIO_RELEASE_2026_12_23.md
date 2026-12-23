# Trinity Studio 2026.12.23

The four Studio sites share the Web Prolog browser runtime 0.2.2
and native revision f3360d8 on SWI-Prolog 11.0.4. The browser package
continues to embed its separately versioned swipl-wasm 8.2.5 engine.
The exact revisions and package hash are in dependencies.

A compiled literal receive now dispatches the selected arm in the
calling clause. A recursive last call can reuse the current frame.
Skipped messages stay in a private FIFO. A guard sees a fresh copy and
a failed guard leaves the message available in its original position.
The native implementation and both browser execution modes use this
approach. Dynamically assembled receives still use the interpreter.

The [Tower of Babel](BABEL_EXPLORATION.md) illustrates the difference
with long-lived actors for the players, group, dog and elevator.
