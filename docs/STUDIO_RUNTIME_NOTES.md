# Studio and Discovery Hub · 16 December 2026

The [Studio guide](STUDIO_GUIDE.md) and [example catalogue](STUDIO_EXAMPLES.md) describe the current interface. The [December 14 walkthrough](usability-audit-2026-12-14/REPORT.md) records the earlier design. Run `python3 tools/build_studio_help.py` after editing either guide to refresh the bundled help.

## Runtime dependencies

Studio pins swi-wasm-node at `ee77ff7250d79b94c294e9c62a79902c644aa256`. This revision preserves compiler locations, rejects partial loads and clears a cancelled shell prompt before accepting more input. The native pin stays at `816b985a956f5137b7f3e60121743532bf6a1a36`.

## Live datamodel notes

Try the supplied queries from the Terminal in each runtime.

- Spawn **08 closure**. The final note contains six facts, including p(a,d).
- Spawn **09 gcd**. The empty note fills after sending integers([25,10,15,30]). Four copies of int(5) remain. A set comparison would miss a lost duplicate.

A top-level final state ends the actor. Studio retains the final configuration and facts for inspection until the user returns to editing.

SWI-WASM emits inspection traces. For native nodes started with the local web launcher, [local_web_datamodel.pl](../Deployment/local_web_datamodel.pl) temporarily observes traced charts submitted by Studio with an XML comment marker. This adapter emits changed snapshots of root datamodel clauses. It limits snapshots to 40 clauses and prints terms to depth 64. Ordinary native nodes without this adapter still lack live datamodel inspection.

### Moving inspection into swi-prolog-node

Start with the inspection tests in the pinned browser runtime. Exercise the native runtime independently of the local adapter. Compare datamodel_snapshot, transition_fired, guard_result, chart_invoked and macrostep_complete. Verify event order, actor identity and preservation of the final change. Guard evaluation must happen only once. Read chart-owned clauses without running their bodies or exposing shared predicates.

Define an opt-in inspection setting for WebSocket and HTTP clients. Preserve existing behaviour for clients that omit it. Once a tested native revision is available, update the pin and remove the wrapper, its import in local_web_studio.pl and the XML marker in the Terminal. Keep the filtering of inspection-only traces and the end-to-end tests.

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
