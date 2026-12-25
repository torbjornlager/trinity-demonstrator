# F4 · Staged upgrade and rollback

25 December 2026 · Docker Desktop on the release Mac · private ACTOR on loopback only

We used the latest published Studio tag, `studio-2026.12.24`, as the predecessor
for the first Trinity release. The cached Studio image had browser package
0.2.2. We used its tools and pinned native checkout with a fresh application
tree from the tag and its pinned browser package 0.2.3. The previous archive
hash identifies the local snapshot used twice in this run. Repacking can
change timestamps. The candidate was the unchanged F3 tarball.

## Operator procedure

1. Suspend writes, drain the service and keep the previous image, application
   archive, configuration and persistent data together. The rehearsal used
   known fixtures copied before startup. No writes or schema changes occurred.
   Reconcile any later writes before restoring an older database.
2. Replace the container on the same endpoint. Keep the data and apply the
   intended configuration. Check readiness and the private ACTOR profile.
   A startup hook queried both inventory facts through the native shared
   database. The harness compared file hashes and checked the effective
   inflight limit in the startup log.
3. Identify the running build with the image ID from `docker inspect`, the
   archive SHA-256 printed at startup and HTTP hashes of the diagram and
   WASM scripts in [results.json](results.json). Both builds use SWI
   11.0.4. The packaged node reports an unknown Git revision at `/version`.
4. Inspect `docker logs CONTAINER` and the exit status before removing a
   failed container. Restore the saved application, image, configuration
   and data. Repeat readiness, identity and data checks, run the browser
   query, restart and run a second query before reopening access.
5. Expect server sessions, actors and pending work to be lost at shutdown.
   Reconnect clients and recreate transient state. Fresh Chrome sessions
   tested recovery. Session resumption was outside this rehearsal.

## Result · passed

| Interval | Seconds |
| --- | ---: |
| Previous shutdown through verified candidate query | 4.855 |
| Candidate shutdown through logged invalid profile and exit 2 | 2.396 |
| Snapshot restore through verified query | 3.637 |
| Total outage through verified query, including failed container removal | 6.085 |
| Total including a further restart and verification | 10.428 |

All five checks passed. The inflight limit changed from 3 to 4 and returned
to 3. Both inventory records and the database digest survived every stage.
The R5 test returned 42 on first starts and 54 after restarts. For the
predecessor only, the expected Git field was set to its exact native commit.
The injected invalid profile triggered rollback automatically in the harness.
No manual repair was needed. These are single-run local timings with cached
images and a one-second drain grace period. Production operator decision
time, active users, large databases and image downloads are excluded.

## Repeat locally

Use an empty working directory with a clean tagged checkout at
`src/trinity-demonstrator`. Check out the previous native and browser
revisions in results.json as siblings named swi-prolog-node and swi-wasm-node.
From the tagged checkout run
`python3 tools/setup_swi.py --native-root ../swi-prolog-node --browser-root ../swi-wasm-node`
and `python3 tools/setup_swi.py --validate`. Return to the working directory.
Have the two recorded Docker images available locally, free port 36501,
install Chrome and make Playwright available via NODE_PATH. Set ARCHIVE to
the candidate tarball and run `python3 /path/to/f4/rehearse.py` with assertions
enabled. The [harness](rehearse.py) creates a unique trial directory and
removes its own containers. Keep results.json and the snapshot together.
