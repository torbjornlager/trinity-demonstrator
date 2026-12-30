# Native SWI dependency verification, 30 December 2026

The [native pin](../../../dependencies/swi-prolog-node.json) moves from 0.2.1 (`8397284`) to [`e5551f0`](https://github.com/torbjornlager/swi-prolog-node/compare/8397284a4a25466df3fede2db841e6e582042952...e5551f05388d5e52adad7393fafbde00ff2a47bb). The two fixes copy supervisor worker definitions into isolated children and let a statechart finish when a remote invocation has already retired. The browser package stays at `163f1e4` (0.2.4).

Native state exit now calls `stop_invocations(State)` in place of its inline loop. The demonstrator comparison requires that call exactly once, between the exit actions and configuration deletion. The pinned browser checker already excludes host-specific cancellation. Tests reject a missing, duplicated or reordered call. The comparison passed against both native revisions.

## Integration

Checks ran on a clean demonstrator checkout at `9214fde` using SWI-Prolog 11.0.4 and Node.js 22.23.4 on macOS.

- All 38 groups in `tools/ci_pinned_swi.py` passed, including the module origin audit, the Studio shell and the packaged WASM scenarios. The seven native test groups passed 2,956 test instances. The demonstrator and service tests passed 70 instances and discovery passed 137.
- External integration passed 1/1 in T1, 14/14 in T3 and 19/19 in T4, including the manual page check.
- The separate Admin fixture passed 11 gateway tests and all four browser scripts in Chrome. It used temporary Docker names, a standalone Linux SWI 11.0.4 image with the new pin, and a local OAuth stub.
- Two local processes loaded the demonstrator through `load.pl` and checked module origins. For example 14 the toplevel used the N4 node option instead of a time limit. WebSockets routed the N3 and N4 names to loopback. All 100 runs with the updated caller and previous peer returned a, b, c and d in order and ended normally. All 20 traced runs with both nodes updated also reached the final state.

## Conformance

The [ACTOR release 0.2 profile](https://github.com/torbjornlager/trinity-conformance/blob/e185b534cee7cde6291e1ddf070f033a10b262f6/profiles/actor-release-0.2.json) used two execution-only principals per engine. The comparator used trealla-port `47b9e1d` with Trealla 3.14.20 (`841f819`).

| Suite | SWI | Trealla |
|---|---:|---:|
| ACTOR release, eight packs | 45/45 | 45/45 |
| Receive controls | 8/8 | 8/8 |

Both demonstrator pins passed the same 48 WebSocket cases from selective-receive 0.2 (29), receive-wait-options 0.1 (3), receive-callback-context 0.1 (12) and statechart-document 0.1 (4). The two SWI revisions produced identical results for 3,125 mailbox traces. Both made 319 exact-key and 8,320 guard-only selector calls. The new revision passed all 60 interruption trials.

## Repeating the checks

Use a clean checkout and fresh output directories. Set `BROWSER` to the clean swi-wasm-node checkout at `163f1e4`, `CONFORMANCE` to trinity-conformance at `e185b53`, `TREALLA_PORT` to trealla-port at `47b9e1d`, and `TPL` to the Trealla 3.14.20 executable.

```sh
export SWIPL="$(command -v swipl)" TPL
export TPL_LIBRARY_PATH="$(dirname "$TPL")/library"
native="$PWD/.trinity/native-e5551f0"
python3 tools/fetch_swi.py --destination "$native"
python3 tools/setup_swi.py --native-root "$native" --browser-root "$BROWSER"
python3 tools/setup_swi.py --validate
python3 tools/ci_pinned_swi.py --native-root "$native" --output .trinity/ci-e5551f0
mkdir -p .trinity/inputs/swi .trinity/inputs/trealla
git -C "$native" archive HEAD | tar -xf - -C .trinity/inputs/swi
git -C "$TREALLA_PORT" archive 47b9e1d | tar -xf - -C .trinity/inputs/trealla
python3 "$CONFORMANCE/adapters/local_actor_release.py" --sources .trinity/inputs --output .trinity/release-e5551f0 --engine both
python3 "$CONFORMANCE/adapters/local_receive_controls.py" --swipl "$SWIPL" --tpl "$TPL" --swi-root "$native" --trealla-root "$TREALLA_PORT" --output .trinity/controls-e5551f0
```
