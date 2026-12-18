# Trinity Studio handover · Native statechart inspection

Updated 16 December 2026. **Native inspection is already underway in a separate Trinity Studio discussion.** This document records the UI release and the runtime work visible at the time of this update. Check that discussion and the current Git state before making changes.

## Published and verified

Both repositories fast-forwarded to the tested commits, SWI-WASM first. GitHub’s post-merge runs on main passed.

| Repository | Verified main | GitHub Actions |
| --- | --- | --- |
| swi-wasm-node | [ee77ff7](https://github.com/torbjornlager/swi-wasm-node/commit/ee77ff7250d79b94c294e9c62a79902c644aa256) | [Package and Trinity integration passed](https://github.com/torbjornlager/swi-wasm-node/actions/runs/49916940801). The release job runs only for version tags. |
| trinity-demonstrator | [6e4d303](https://github.com/torbjornlager/trinity-demonstrator/commit/6e4d3031f8f3c05cec607b5d187a04554722070f) | [WASM and combined native/browser checks passed](https://github.com/torbjornlager/trinity-demonstrator/actions/runs/49916946120). |

The two WASM commits preserve compiler diagnostics and reject partial loads (1179389), then retire cancelled prompts (ee77ff7). The demonstrator merged six commits covering the WASM pin (dcd97c5), Studio UI and Terminal (a28cabf), local datamodel observer (c7917ad), examples and help (b6b5f53), Discovery Hub and recovery checks (cb30de5), and [public technical notes](STUDIO_RUNTIME_NOTES.md) and usability audit (6e4d303).

One [pre-merge run](https://github.com/torbjornlager/trinity-demonstrator/actions/runs/49912096880) reported a SWI-Prolog race and segmentation fault during live_peer_probed_up. Four local Discovery runs, the unchanged GitHub rerun and post-merge CI passed. The root cause remains open if it recurs.

## Native inspection in progress

The native main branch remains at `816b985`, the native dependency in the merged Studio release. The separate runtime discussion has already produced two local commits on `codex/native-statechart-inspection` in the worktree ending in `-wt-main`.

- `18404ec` adds opt-in actor-local inspection and native regression tests. See `prolog/web_prolog/statechart_inspection.pl` and `tests/tiers/behaviours/statechart_actor_tests.pl`.
- `262c6648cf78ede91cf276fc45b1c864e9ee51e7` negotiates inspection per ACTOR toplevel session. At this check the native branch was local only.

The demonstrator working tree already points its native dependency at 262c664. Local edits request statechart_inspection on supported ACTOR sessions and remove the observer import and XML marker. These edits are outside the verified main release. Preserve them and coordinate further changes in the active runtime discussion. Verify that the native revision is fetchable before publishing a pin that depends on it.

**Acceptance check.** Verify examples 08 and 09 on native Studio without the local observer. Compare the rendered notes with WASM and run the native tests independently. The green UI release tested the earlier workaround. Its CI results do not establish that the new native implementation passes.

## Choose the right source

All paths below are on the owner’s Mac. These are observations at handover. Check current status before editing.

| Path | Role and revision |
| --- | --- |
| `/Users/lager/swi-prolog-node-wt-main` | Active native development worktree on `codex/native-statechart-inspection`. Its directory name predates the branch change. |
| `/Users/lager/swi-prolog-node` | Separate checkout on `claude/project-thread-fxf4hh` at `07d4141`. Its five unpublished commits concern Trinity Bar. Leave those and the untracked release brief separate. |
| `/Users/lager/trinity-demonstrator` | Local `codex/studio-hub-release` at the merged UI tip plus newer runtime integration edits. Private handovers, deployment records, staged logs and review notes remain local. Stage only intended paths. |
| `/Users/lager/swi-wasm-node` | Checkout on `remote-spawn-monitor` at `4de94ef`. Studio pins main at `ee77ff7250d79b94c294e9c62a79902c644aa256`. Use git show for that revision. |
| `/Users/lager/boken/author` | Book manuscript. Existing local changes include the statechart chapter and book PDF. |
| `/Users/lager/Documents/ChatGPT/Trinity Studio` | Project reports and screenshots, including Discovery-Hub-Phase-12.pdf. |

Studio validates the native revision and cleanliness on startup. Its generated checkout at `.trinity/native` is a dependency cache. Develop in the native repository. After native tests pass and the revision is available for builds, update `dependencies/swi-prolog-node.json` and use the repository’s setup and validation tools. Keep the WASM pin stable for comparison.

## Verify the examples

Use `http://localhost:3061/studio#sxml-08` for local native alpha. Add `?node=swi-wasm` before the fragment for the browser runtime. Change the fragment to `#sxml-09` for GCD. In the Terminal’s **?-** menu choose the supplied spawn query.

| Example | Action and expected visible result |
| --- | --- |
| `examples/statecharts/08 closure.xml` | Spawn only. The three initial edges grow to six facts including p(a,c), p(b,d) and p(a,d). |
| `examples/statecharts/09 gcd.xml` | Spawn, then send `$Pid ! integers([25,10,15,30]).` The note begins empty and ends with four copies of int(5). Preserve duplicates. The Terminal prints 5. |

A top-level final state ends the actor. Studio keeps the final configuration and facts visible until **Return to editing**. Do not send a halt to inspect a completed chart. Inspection-only messages stay out of the ordinary SXML trace display.

Before the workaround, native execution printed the correct results but emitted zero datamodel snapshots. SWI-WASM sent the expected snapshots. This was an existing native capability gap, documented in [the editor plan](EDITOR_UI_PLAN.md#statechart-inspection-on-native-nodes-agenda-14-december-2026).

### Local baseline before native integration

From the demonstrator repository, with the local web running and Chrome installed, run

```sh
export NODE_PATH="$HOME/eclipse-node/node_modules"
node tools/test-studio-datamodel.cjs
```

All four combinations passed twice on port 3061. The test drives the Queries menu and reads the visible note after completion. It checks final values and logger filtering. Add direct runtime tests for intermediate snapshots, ordering and isolation. The test supports STUDIO_PORT for a separate local actor node.

The home Hub is on 3060. Alpha on 3061 was restarted with the owner’s permission. Gamma on 3063 was left running. The temporary test node on 3089 was stopped. A restart can end sessions and actors. Use a separate test instance while developing.

## Temporary observer in the merged UI release

These files were committed in the UI release. The descriptions below refer to 6e4d303. Use git show to compare with the current integration edits.

- [Deployment/local_web_datamodel.pl](../Deployment/local_web_datamodel.pl) wraps native interpreter entry, datamodel loading, initialisation and executable content via library(prolog_wrap). Its thread-local observer tracks declared predicates and reads stored clauses. It emits changed root snapshots only, caps them at 40 clauses and prints terms to depth 64. These limits are implementation details of the workaround.
- [Deployment/local_web_studio.pl](../Deployment/local_web_studio.pl) loads the observer for local web nodes.
- [components/terminal.js](../web/vendor/studio/js/components/terminal.js) appends `<!--trinity:inspect-datamodel-->` to the submitted local native chart copy. The editor text stays unchanged. It also suppresses inspection-only log lines while passing raw traces to the diagram. Remove the marker when runtime negotiation works. Keep the filtering.
- [components/diagram.js](../web/vendor/studio/js/components/diagram.js) parses snapshots, buffers facts arriving before the first configuration and follows the chart PID. [sxml-diagram.js](../web/vendor/studio/js/sxml-diagram.js) renders updates and marks additions. Check the hard-coded 40-clause truncation message if the runtime uses a different limit.
- [tools/test-studio-datamodel.cjs](../tools/test-studio-datamodel.cjs) is the end-to-end regression test. Keep it after removing the observer.

## Native review checklist

Use this to review the implementation already in progress. Confirm remaining scope in the runtime discussion, particularly HTTP support and public rollout.

1. **Establish the event contract.** Read the browser reference at the pinned revision and compare ordering, PID attribution, state IDs, transition indices and term quoting. The proposed events are `datamodel_snapshot`, `transition_fired`, `guard_result`, `chart_invoked` and `macrostep_complete`. Treat the existing browser implementation as evidence and verify any differences explicitly.
2. **Verify snapshot behaviour.** Inspect native files under `prolog/web_prolog/`. Start with `statechart_actor.pl` for source loading, trace configuration and emit_trace/1, `statechart_model.pl` for ownership, `statechart_runtime.pl` for executable content and `statechart_exec.pl` for initialisation, transitions and completion. Read only the chart’s own stored clauses. Never run rule bodies to inspect them. Exclude shared or imported predicates. Preserve duplicates and variable names consistently. Emit initial data and changed snapshots after actions, including the last change before termination. Clear caches on cleanup and restart.
3. **Check session opt-in.** Keep ordinary trace output and execution unchanged by default. Define the interaction with trace(false), which suppresses browser snapshots. Investigate `node_isotope_options.pl`, `node_ws.pl`, `node.pl` and `node_response.pl`. Verify that the setting actually reaches the correct chart actor over both WebSocket and HTTP. Avoid a node-global switch. Existing transport trace settings and the actor’s trace option have distinct roles.
4. **Preserve semantics.** Evaluate guards only once. Report the exact selected transition, including eventless and targetless transitions. Cover parallel states, delayed transitions, invocation, concurrent charts, observer failure and disabled inspection. Check that Studio’s fallback transition inference remains usable with older nodes. Decide how to bound large payloads and signal truncation.
5. **Verify the migration.** Check Studio’s capability negotiation on both new and older nodes. Check each event’s consumer before claiming UI support. Test without the observer and XML marker. Confirm the pin and removal of the temporary observer, then repeat the native, WASM and browser checks. Avoid double emission during migration.
6. **Rehearse release separately.** Identify the public nodes that actually support statecharts from their current profiles. Verify a candidate with isolated state, retain rollback images and seek approval for the specific deployment. Verify both examples against the served runtime after rollout. No public runtime upgrade was performed in this discussion.

Reference commands from the WASM repository

```sh
git show ee77ff7:tests/test_statechart_inspection.pl
git show ee77ff7:prolog/web_prolog/wasm/statechart_wasm_runtime.pl
git show ee77ff7:prolog/web_prolog/wasm/statechart_wasm_exec.pl
```

The browser tests include complete snapshots, long clauses, rule isolation, disabled tracing and observer errors. The local wrapper’s 40-clause limit is a known difference. A later WASM reimplementation is possible. It does not need to precede native inspection.

## Deployment boundary

The [public Discovery Hub](https://n0.elfenbenstornet.se/discovery-hub) UI was deployed and verified on 16 December. Only N0’s Hub HTML changed. The previous release left all peer containers in place. Eight live nodes and seven matches for human/1 were verified. N0 lacks node_link/3 and the UI reports links unavailable. The updated Studio shell was tested locally with the public iframe.

Read [the N0 release record](DISCOVERY_HUB_PHASE_14.md) before touching deployment. Its Compose override pins the HTML-only image. Rebuilding from an earlier model can lose that page. Its rollback image belongs to this Hub release. Establish a fresh baseline for runtime work. Keep private models, credentials and tokens out of shared documents.

## Deferred work

- **Selective receive and source listings.** [OPEN_DECISIONS.md](OPEN_DECISIONS.md#selective-receive-source-listings-and-appendix-e) records the comparison with Appendix E, including timeouts, deferred messages, guards and the cut. Native listing exposes the internal control_guard bridge. Preserve actor control semantics when considering source-level presentation. The owner deferred WASM differences.
- **Distribution and protocol.** Read [DISTRIBUTION_AGENDA.md](DISTRIBUTION_AGENDA.md). Consider a shared distribution layer for handshake, browser_io_request, browser_io_reply and related protocol behaviour. The boundaries remain undecided.
- **Manuscript.** The active includes in `/Users/lager/boken/author/book.tex` point to `protocol-reference.tex` for Appendix D and `implementation.tex` for Appendix E. Align D with the agreed wire contract and revisit E’s Selective receive subsection against the implementation. Preserve unrelated edits.
