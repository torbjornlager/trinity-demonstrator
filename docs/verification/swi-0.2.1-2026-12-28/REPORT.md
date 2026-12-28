# Native Web Prolog 0.2.1 verification

The [native dependency](../../../dependencies/swi-prolog-node.json) selects [v0.2.1](https://github.com/torbjornlager/swi-prolog-node/releases/tag/v0.2.1) at `8397284a4a25466df3fede2db841e6e582042952`. This replaces `b1eeb7dc774707933ee14b4ea380f5f0a4326dc6`. The update optimizes repeated selective receives. Drain sessions and start fresh SWI processes when upgrading or rolling back because the internal saved queue changed shape.

Tests used a clean copy of demonstrator `c82b8e8` with only the native pin changed, SWI-Prolog 11.0.4 on macOS, Node.js 22.23.4, and the unchanged swi-wasm-node 0.2.4 package at `163f1e4`. The native checkout came from the pinned repository. Setup, module origins and the shared browser schema were verified against that checkout.

## Conformance

Both engines passed the [ACTOR release 0.2 profile](https://github.com/torbjornlager/trinity-conformance/blob/e185b534cee7cde6291e1ddf070f033a10b262f6/profiles/actor-release-0.2.json) with separate execution-only principals. The comparator was trealla-port `47b9e1d` on Trealla 3.14.20 (`841f819`).

| Scope | SWI | Trealla |
|---|---:|---:|
| ACTOR release, eight packs | 45/45 | 45/45 |
| Receive controls, including interrupted guards | 8/8 | 8/8 |

The demonstrator's `load.pl` also passed all 44 WebSocket cases from selective-receive 0.2, receive-wait-options 0.1 and receive-callback-context 0.1 on each pin. Each run checked module origins. Direct SWI checks agreed on 3,125 mailbox traces and the candidate passed 60 interruption trials. The exact-key workload made 319 selector calls, down from 8,320. The guard-only workload kept all 8,320 calls.

## Integration

The full local run of `tools/ci_pinned_swi.py` passed 36 of 38 groups and exited with status 1. Only `T4_INTEGRATION` and `WASM` failed. All packaged browser runtime scenarios passed. The Studio shell check accounts for the WASM group failure.

- The seven native test groups passed 2,949 test instances including parameterized cases. Layering and module origins passed.
- External-asset integration passed 1/1 in T1, 14/14 in T3 and 18/19 in T4. The demonstrator and five service groups passed 70 test instances. Discovery passed 137 test instances and the browser query checks.
- Startup, pin, packaging, origin, cross-origin native and browser-equivalence checks passed.
- The separate Admin fixture passed 11 gateway tests and four browser scripts using Chrome, a local OAuth stub and Docker Desktop. The disposable fixture used distinct container names and a Linux SWI 11.0.4 image assembled with the new native pin and the pinned browser package.

## Failures reproduced with the previous pin

1. `node_manual_page_served` expects the HTML title `Web Prolog Manual`. The page uses `Web Prolog manual · Trinity 1.0`. All four required predicate anchors are present. Restoring only the expected title in a disposable copy gave 19/19 in T4.
2. `tests/wasm/studio_shell.cjs` first fails on the source digest for `sxml-diagram.js`. An inventory check also found that `editor-format.js` differs from the recorded copy. Restoring both original scripts in a disposable copy exposed an outdated CSS allowlist that omits `admin-activity.css`. The shell check passed there after moving that stylesheet aside. The reported CI result uses the original assets and tests.

I also ran `bash tools/test.sh T1_INTEGRATION T3_INTEGRATION T4_INTEGRATION DEMONSTRATOR DISCOVERY WASM` on the working tree with 0.2.1 and on a clean copy of `c82b8e8` with its original pin. Both reproduced the two failures above. Only the previous pin run also failed the `remote_synchronous_worker` callback check once. That scenario passed three isolated reruns on the previous pin and passed both runs with 0.2.1.

## Reproducing the pinned CI and ACTOR checks

From a clean checkout, use fresh output directories and clean local checkouts of the pinned browser and Trealla sources. Export `CONFORMANCE` to trinity-conformance at `e185b53`, `TPL` to the pinned Trealla executable and `TPL_LIBRARY_PATH` to its library directory.

```sh
export SWIPL="$(command -v swipl)"
python3 tools/fetch_swi.py --destination .trinity/native-8397284
python3 tools/setup_swi.py --native-root .trinity/native-8397284 --browser-root "$HOME/swi-wasm-node"
python3 tools/setup_swi.py --validate
python3 tools/ci_pinned_swi.py --native-root .trinity/native-8397284 --swipl "$SWIPL" --output .trinity/ci-021
mkdir -p .trinity/inputs/swi .trinity/inputs/trealla
git -C .trinity/native-8397284 archive HEAD | tar -xf - -C .trinity/inputs/swi
git -C "$HOME/trealla-port" archive 47b9e1d | tar -xf - -C .trinity/inputs/trealla
python3 "$CONFORMANCE/adapters/local_actor_release.py" --sources .trinity/inputs --output .trinity/gate-021 --engine both
python3 "$CONFORMANCE/adapters/local_receive_controls.py" --swipl "$SWIPL" --tpl "$TPL" --swi-root "$PWD/.trinity/native-8397284" --trealla-root "$HOME/trealla-port" --output .trinity/controls-021
```
