# Shared SWI engine build

CI and the production Dockerfile call `Deployment/build-swi.sh`. It builds
SWI-Prolog 11.0.4 from the checksum-pinned official stable archive.
The release incorporates the three fixes previously applied to 11.0.3
(issues 1668, 1671 and 1673). The old patches remain as historical
references. The installed series.sha256 is empty because no local patch
is needed. The build rejects a nonempty series pending recipe review.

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

Compare the installed `series.sha256` with the repository copy. CI uploads this provenance for both jobs.

For deployment, build a candidate from the committed recipe, test the exact
candidate, retain the previous image and complete Compose configuration,
and roll the SWI services individually. Verify readiness, health, the actual
library checksums, patch manifest and application behavior after replacement.
The public gateway configuration and non-SWI runtimes need no change.
