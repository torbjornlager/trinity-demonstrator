# Discovery Hub public release · 16 December 2026

**Deployed and verified on N0 at 21:23 UTC on 16 December 2026.** The active Compose project uses the existing model plus `.trinity/hub-phase14/candidate.yaml`. Only the N0 container ID changed. The previous image is retained for rollback.

The first request during startup returned HTTP 502. Subsequent requests returned HTTP 200 and the candidate HTML digest matched. The release check ran against the public page without HTML substitution. All eight nodes were up. Chrome confirmed seven matching cards even with the predicate catalogue blocked, snapshot recovery with Demo off, and selection in the public frame inside local Studio. Two automated waits timed out in an additional refresh check. Direct measurements across the next test cycle showed the refresh timestamp advancing by 9.968 seconds, with N3 selected and the human/1 filter and seven results retained. N0 does not publish node_link/3, and the footer correctly reports Links unavailable.

## Before deployment

 The public page at [N0](https://n0.elfenbenstornet.se/discovery-hub) returned HTTP 200. Chrome showed eight live nodes and seven matching cards for `human/1`. Its HTML matched the running container and the file at Git revision `6c930c3`. The candidate digest check correctly rejected that earlier page.

## Release boundary

Only `/app/web/discovery-hub.html` changes. The local candidate extends the running N0 image by one COPY layer. Docker image configuration and resolved Compose settings other than the image ID matched. This leaves Studio, peer services, the runtime and vendor scripts at their deployed versions. Studio integration was tested with the updated local Studio shell. Publishing Studio is separate.

| Artifact | SHA-256 |
| --- | --- |
| Previous image and rollback | `4fa50392b614ab5bd1a9fda69d91367192f55e457df00cb27a3b56a79e070a9d` |
| Candidate image | `7f7fed76af2ab5caf17b44e35735727eab42f85be89a57f43a3b2ad2bd516e0c` |
| Previous HTML | `e8be8a57c2c54e7638e6724763a50ba2cf109476303a941641d351af6ae076f2` |
| Candidate HTML | `a6b825a7b671c527fe366f6be367f5d3e74449f4256b79e28ef870fa32d2eb18` |

The private release directory is `.trinity/hub-phase14/`. It holds the Docker build context, extracted candidate page, previous page and Compose override. The Docker tags are `trinity-hub:baseline-4fa50392b614` and `trinity-hub:phase14-a6b825a7b671`. Retain both through verification.

## Checks completed

Chrome at 1024 × 768 substituted the extracted candidate HTML in the test browser only. The public origin supplied the register, scripts and response headers. N0 through N7 loaded. With the predicate catalogue blocked, the explicit query recovered the seven correct cards. With directory requests blocked, the dated snapshot appeared. Retry restored eight real nodes with Demo off. The cross-origin frame accepted N3 selection and passed it to the local Studio link. No registrations were submitted.

The offline query and browser regression suites passed. Both Compose dry runs targeted only `web-prolog-hub-n0-1`. The running container retained its original start time and zero restarts. No candidate service restart or live rollback was exercised.

## Repeat from the demonstrator repository

Use the local Studio at port 3061 and Chrome with Playwright available on NODE_PATH.

```sh
export NODE_PATH="$HOME/eclipse-node/node_modules"
node tools/test-discovery-query.cjs
node tools/test-discovery-focus.cjs
node tools/verify-discovery-release.cjs .trinity/hub-phase14/image.html
```

## Deployment and rollback reference

Check that the running image and Compose source still match this record. If either changed, rebase the candidate on the new live image and repeat the comparison. Recreating N0 briefly interrupts discovery. Use the existing project and named volumes.

```sh
model=.trinity/sandbox-release-20261214/swi/models/n0-candidate.json
docker compose -p web-prolog-hub -f "$model" -f .trinity/hub-phase14/candidate.yaml up -d --no-build --pull never --no-deps --force-recreate n0
```

Once the directory has repopulated, run `node tools/verify-discovery-release.cjs` without a file argument. This requires an exact public HTML match and repeats the browser checks against the served page. Inspect the running image, service health and restart count. Record the result and retain the override in the active release configuration.

If the service cannot recover, the digest differs or a release check consistently fails, restore the original model and verify the previous HTML digest and live register.

```sh
docker compose -p web-prolog-hub -f .trinity/sandbox-release-20261214/swi/models/n0-candidate.json up -d --no-build --pull never --no-deps --force-recreate n0
curl -fsS https://n0.elfenbenstornet.se/discovery-hub | shasum -a 256
```
