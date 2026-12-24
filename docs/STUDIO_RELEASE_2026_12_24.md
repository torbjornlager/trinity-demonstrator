# Trinity Studio 2026.12.24

The native node and the browser node now run SWI-Prolog 11.0.4.
Browser runtime 0.2.3 replaces the previous npm bundle with a WebAssembly
build from the same verified release archive used by the native node.
The browser still runs actors in web workers. No native service restart
is required for this change.

Reload an open Studio tab to start the new engine. Select the local
browser node and query `current_prolog_flag(version, V).` The expected
answer is `V = 110004`. Run the same query on the native node to compare.

The [build notes](SWI_ENGINE_BUILD.md) describe the source checks.
The package also checks the running engine in worker and main-thread sessions.
