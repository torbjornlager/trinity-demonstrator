# R6 language contract

Studio defaults to **Native SWI-Prolog** and retains an explicit
**Portable Web Prolog** choice. The browser defaults to Web Worker.
Execution location and source language are independent. See the
[measured results](recheck/README.md) and [original proposal](https://github.com/torbjornlager/trinity-demonstrator/blob/09a5497/docs/verification/trinity-1.0/r6/CONTRACT.md).

## Application semantics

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
| Zero-argument compound literals in terminal queries | Consistent portable representation error | Allow locally, check transport separately |
| succ/2 | Apply the checked integer relation consistently | Use SWI semantics |
| maplist/6–8, countall/2 and actor predicates | Retain | Retain as Web Prolog additions |
| Application callbacks and meta-calls | Retain admission and context checks | Retain admission and context checks |
| I/O, database lifetime, resource limits and privileges | Existing node and actor policy | Same policy |

Portable should promise a common subset. Avoid withdrawing working SWI
extensions from existing programs in this change. A strict portability
checker would be a separate feature. SWI mode cannot promise every
desktop facility inside WASM or a managed remote session.

## Selection and lifetime

Studio remembers the choice per browser. Files remain plain source
without embedded language metadata. Select Portable before loading
programs written for the character-list convention. Changing language
asks for confirmation, retains editor text and replaces the session.
The node default for requests without an explicit language remains
portable. A session establishes its reader before loading source.
Children inherit the creating language. The host keeps its own reader.

## Values and transport

The selected language governs how source is read. It does not convert
an existing string into a list. Typed paths use swi_text_1 to preserve
strings, atoms, codes and character lists. Treat missing acknowledgement
as unsupported for typed RPC and promises. Do not retry a submitted
operation under another codec. Legacy wire reads can still interpret
quoted text as character lists.

The common terminal answer format excludes zero-argument compounds,
cyclic terms and residual constraints. Local computation and transmission
are separate operations. In Native mode, compound(f()) can succeed while
X = f() still cannot be returned. Keep the existing actor and node
admission checks in both languages.

## Verification scope

The [recheck](recheck/README.md) closes the three measured language
discrepancies. The release candidate must repeat affected checks from
the pinned production packages. The original design ideas for document
metadata and a comprehensive mixed-version interoperability matrix
are outside this measured claim.
