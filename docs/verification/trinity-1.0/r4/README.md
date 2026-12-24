# R4 · Studio user workflows

**Passed on 24 December 2026.** Both browsers passed all 35 examples, the Studio workflow and the separate Babel test.

## R4 sign-off on the rebuilt candidate

See the [verified release record](verified-release.json) for the full input
revisions, two archive digests, extracted manifests, browser versions,
catalogue results and test exits. Use the [production recipe](../../../../tools/production/README.md)
at commit `c34e2aa` or later with Studio `7899eb4`, native `991332c`
and WASM `e6f7186` (0.2.4). The native sources did not change from R2.

The original P1 findings below remain historical. The pinned rebuild ships
the portable receive selectors and the corrected Box Shop 2. A further
R4 run exposed an Abort race during lazy ACTOR startup. A delayed spawn
test showed that the cancelled sleep could run after the replacement goal.
Studio now settles the pending call and checks that the original request
is still current before sending it. The regression test failed before
`47ddb32` and passed afterwards. The actor-session changes are independent
of the experimental observer work.

Two test corrections affected verification. The asynchronous RPC option
test waits for its request at the coordinator before checking its fields.
The chart 14 check allows the printed spawn PID between ordered answers.
Neither change drops an expected answer or option check.

The final build was extracted into a fresh directory. R3 checks included
the standalone browser package, the Studio WASM tier (900-second outer
watchdog), the eight minified browser suites and the live actor checks.
The R4 results cover the workflows and browser engines listed below.

## Earlier candidate and local diagnosis

**24 December 2026 · Blocked on the [P1 candidate](../packaging.md).**
Chrome 159.0.8154.113 and Playwright WebKit 27.2 on macOS reproduced both
failures. The repairs passed locally in both engines. WebKit here is a desktop
test engine. This run establishes no device-specific support for Safari,
iPadOS or Quest.

| Workflow | Original managed package | Local repair build |
| --- | --- | --- |
| Fresh Studio session, page results, switch node, Abort, Reconnect, query | Passed | Passed on repeat |
| Discover beta in the Hub, open the matching entry in Studio, query | Passed | Passed |
| Prolog examples 01–20 and statecharts 01–14 | Box Shop 2 blocked | All 34 passed |
| Distributed ping-pong 26 on two native peers | Passed | Passed |
| Distributed ping-pong 26 from two browser tabs | Remote spawn rejected | Five rounds per tab and zero remaining trace rows on both nodes |
| Separate Babel archive | Shared door, dog response and disconnect passed | Unchanged |

## What failed

**B2.** The R3 probe sent a literal receive. In example 26, src_predicates/1
ships a compiled clause. The browser compiler emitted a module-qualified
call to swi_wasm_actor_bridge:receive_dispatch/2. The native node rejected
the private call. The same issue had already been addressed on the native
side in 991332c. Both WASM compilers now emit a public receive selector
and stop expanding when only the tag variable would change. Native policy
was unchanged. A second test shipped a guarded echo predicate with a timeout.
Both worker and main modes returned pong(42) and released the actor
(1 → 2 → 1) in both browsers.

**B3.** In [Box Shop 2](../../../../examples/statecharts/12%20boxshop-2.xml)
Studio reported that datamodel must be a direct child of statechart. The
example now declares its dynamic predicates at the root. The menu enabled
spawn, red led to Size, and small reached Respond with “You want a small
red box!”

The repair build was a scratch copy of the extraction with the two browser
scripts re-minified using the P1 tool and the corrected XML. The original
manifest applies only to the original files. No dependency pins, archives
or deployments changed. Close B2 and B3 only after a new pinned build and
the affected R1, P1, R3 and R4 checks.

## Regression checks

[Results and file hashes](results.json) include the 16 checks from the final
standalone browser package run. All exited zero. This used a local build
from the modified WASM tree with --allow-dirty, --swipl and --browser-executable.
An earlier concurrent run failed two promise tests. The monitor test could
sample a previous reply. It now waits for the request and its successful
answer before testing an installation failure. The browser test for competing
collectors passed unchanged on rerun. Its initial failure remains unexplained.

The timed ping-pong chart initially showed only Ping at a fixed three-second
sample. The catalogue check now waits for both messages. The six cases with
asynchronous output were rerun successfully on both engines.

## Scope and reproduction

Use the P1 installation instructions with a fresh WP_LOCAL_WEB_DIR,
WP_PORT=36492 and the default alpha and beta nodes on 3061 and 3062.
Set TRINITY_ROOT to the absolute extracted trinity directory and NODE_PATH
to the directory containing Playwright. Tests used Playwright 1.61.0 for
Chrome and playwright-core 1.66.1 for WebKit. WEBKIT_DRIVER optionally
selects a matching Playwright module by absolute path. Run from here.

~~~sh
for browser in chrome webkit
do
  node flow.cjs "$browser"
  node catalogue.cjs "$browser"
done
~~~

[Flow](flow.cjs) checks the first two answers ruby and opal, then 45 on
alpha and 54 on beta. The Hub lists the local nodes. The test uses Studio’s
node menu to open the discovered address. A Chrome Abort timed out at
12 seconds during concurrent testing. An unchanged retry and five additional
fresh sessions all aborted and recovered. This does not establish a cause.

[Catalogue](catalogue.cjs) runs representative queries and checks results
or active states for every curated example except 26. It uses a local ACTOR
node for RPC and promises. The Hub alone only serves registered relations.
The distributed test used the R1 studio_distributed_actors.cjs fixture with
the extracted web, native and wasm roots, local peer URLs and a wait for the
edited source to reach the query menu. Both native directions, concurrent
browser games and disconnect cleanup were checked.

Babel used the separate P1 assets, local WordNet data, packaged rooms and
together modules, and Playwright routing to loopback services. Two clients
joined each scenario. Moving one camera to the doorway opened Door 1 on
both screens while the other visitor stayed still. A touch on the dog's
head in Dog moved him off the pedestal on both screens. The remaining
client saw the peer leave and both sockets closed. WebKit needed navigation
away before closing the page to exercise the pagehide handler reliably.
