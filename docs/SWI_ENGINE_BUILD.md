# Shared SWI engine build

CI and the production Dockerfile call `Deployment/build-swi.sh`. It builds
SWI-Prolog 11.0.3 from the pinned official source archive with these exact
upstream changes, applied in order with zero fuzz:

| Issue | Upstream revision | Fix |
| --- | --- | --- |
| 1668 | `47959a7dc6d7b2bc2ffc1b4fdad05905e7118a85` | Reuse atom slots after promotion and collection |
| 1671 | `cbac036f6ec8b84564c4cc1f2f519ee74fce5d1f` | Propagate retractions and clause collection through deep indexes |
| 1673 | `b702ff96d75e82cd4a838069e23c0df6bb5aaf96` | Release the generational GC root buffer on thread exit |

The complete upstream patches, including their regression tests where
provided, are vendored under `Deployment/swi-patches`. `series.sha256`
records their checked byte digests and application order. The build rejects
modified patches and patch failures. No locally named Docker image or
experimental builder is an input to this recipe.

The build runs the upstream GC, thread, thread_wait, db and engines CTest
groups. CI also exercises surviving old-to-young references through minor
collections and 2,000 joined thread exits, then runs the existing pinned
native integration and browser/WASM suites. This thread exercise checks
correct execution; it does not impose a threshold on process RSS or allocator
retention. The earlier isolated, matched retention experiments remain the
evidence for the specific memory leak.

The installed engine contains `share/trinity-swi/source.txt`,
`series.sha256` and `libraries.sha256`. Inspect these relative to the engine
prefix (normally `/opt/swipl` in a node image). Verify the actual installed
libraries with:

```sh
cd /opt/swipl
sha256sum --check --strict share/trinity-swi/libraries.sha256
```

Compare the installed `series.sha256` with the repository copy. The SWI
version string intentionally remains 11.0.3 and is insufficient to identify
these fixes. CI uploads this provenance for both jobs.

For deployment, build a candidate from the committed recipe, test the exact
candidate, retain the previous image and complete Compose configuration,
and roll the SWI services individually. Verify readiness, health, the actual
library checksums, patch manifest and application behavior after replacement.
The public gateway configuration and non-SWI runtimes need no change.
