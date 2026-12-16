# Studio and Discovery Hub · 16 December 2026

The [Studio guide](STUDIO_GUIDE.md) and [example catalogue](STUDIO_EXAMPLES.md) describe the current interface. The [December 14 walkthrough](usability-audit-2026-12-14/REPORT.md) records the earlier design. Run `python3 tools/build_studio_help.py` after editing either guide to refresh the bundled help.

## Runtime dependencies

Studio pins swi-wasm-node at `ee77ff7250d79b94c294e9c62a79902c644aa256`. This revision preserves compiler locations, rejects partial loads and clears a cancelled shell prompt before accepting more input. The native pin is `bc23fc2c645bd95ecb410cc6a8f4f7d6761c075d`. Setup checks the packaged browser schema against its original provenance and compares the bytes with the selected native schema.

## Live datamodel notes

Try the supplied queries from the Terminal in each runtime.

- Spawn **08 closure**. The final note contains six facts, including p(a,d).
- Spawn **09 gcd**. The empty note fills after sending integers([25,10,15,30]). Four copies of int(5) remain. A set comparison would miss a lost duplicate.

A top-level final state ends the actor. Studio retains the final configuration and facts for inspection until the user returns to editing.

### Native inspection

Studio reads `statechart_inspection` from `/node_info`. On capable ACTOR connections it sends `statechart_inspection: true` with `toplevel_spawn`. Charts spawned by this toplevel inherit the default. Explicit `inspect(false)` disables it on a chart and `trace(false)` suppresses all chart traces. Older nodes retain ordinary tracing and diagram transition inference. Studio submits the original XML unchanged.

Studio receives native inspection events directly as `statechart_trace` frames on the same ACTOR WebSocket used to spawn the chart and send events. HTTP ISOTOPE sessions cannot spawn charts.

The inspector emits `datamodel_snapshot`, `transition_fired`, `guard_result`, `chart_invoked` and `macrostep_complete`. Snapshots include full clauses and duplicates. The local wrapper and XML comment marker have been retired.

Other follow-up topics include selective receive, source-level listings and the [distribution agenda](DISTRIBUTION_AGENDA.md).

## Discovery Hub release

The public Hub UI was updated on 16 December. This deployment changed only the Hub HTML. The Studio shell was tested locally with the public iframe. At verification time the register showed eight live nodes. The query for human/1 returned seven matching cards even with the predicate catalogue blocked in the browser. Snapshot recovery restored the live register with Demo off. The link layer was unavailable on the public server.

## Checks

From the repository root with Node.js, Playwright and Chrome available, run the following checks. The first two use fixtures. The datamodel test uses a running local Studio actor node on port 3061 by default. Override STUDIO_PORT for another local actor node.

```sh
node tools/test-discovery-query.cjs
node tools/test-discovery-focus.cjs
node tools/test-studio-datamodel.cjs
```

For release verification, `node tools/verify-discovery-release.cjs` checks the public HTML against the checkout and exercises the public directory and local Studio at port 3061. It expects sample nodes including N3 to be present. Pass a candidate HTML path to rehearse with browser-local substitution before deployment.
