# P1 · Production packaging

Passed locally on the [isolated R1 inputs](r1-2026-12-24.json).
[Build and check instructions](../../../tools/production/README.md).
Used Python 3.9.6, Node 22.23.4, Terser 5.44.1, parse5 7.3.0 and threaded
SWI-Prolog 11.0.4. Two builds with the same final recipe matched byte for byte.

| Archive | Files plus manifest | Bytes | SHA-256 |
| --- | ---: | ---: | --- |
| trinity-1.0.tar.gz | 320 + 1 | 7,650,332 | 70fd6cbc3a0131edcde49b3951d03f9181f1217be6921dafa1a321d5bbd6933f |
| babel-1.0.tar.gz | 97 + 1 | 13,491,682 | 16b6522cad9a321eca4917b9941e20360cfe35b79482ddafd84fee82e505759a |

The 46,506,867-byte R1 ZIP includes source snapshots and a static preview.
It remains the development archive. The managed package includes native Prolog
sources, browser runtime, Studio, administration, discovery and examples.
Install native SWI-Prolog separately. Use the manifest for Git revisions because
the installed native pack has no Git metadata.

| Processed JavaScript | External + inline | Source bytes | Minified bytes | tar.gz savings excluding manifest |
| --- | ---: | ---: | ---: | ---: |
| Managed | 58 + 32 | 2,103,449 | 1,333,585 | 128,563 |
| Babel | 40 + 0 | 514,733 | 290,893 | 36,039 |

Savings compare identical payloads before and after minification.
Prebuilt vendor bundles and the embedded engine were left intact.

All listed file digests matched after extraction. No Babel assets were in
the managed archive. Neither package included the development reports or
historical test trees. Managed configuration validated and the browser engine
reported 11.0.4. Chrome 159.0.8154.113 loaded Admin, Discovery Hub and Studio
(HTTP 200). Studio answered 42 for X is 6*7. The Babel multiplayer module
loaded in SWI and the standalone opening scene reached ready in Chrome.
R3–R5 still cover full browser, multiplayer and installation acceptance.
