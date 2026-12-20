# Admin Runtime layout release, 20 December 2026

The layout change at `e50c868` groups process resources, traffic and sessions,
and actor tracing, with responsive cards, chart time ranges, reference
lines and accessible current/peak values. Failed samples leave the last data
visible with faded charts and a stale status; successful sampling restores
the normal display. The source of truth is `web/admin.html`.

## Deployment

N1 and N2 were deployed with images derived from their existing image,
changing only the admin HTML. Their native runtime revision remains
`53225f2`. Health, readiness, served HTML and unchanged configuration were
verified after deployment. Independent Chrome checks passed live sampling,
all twelve metric cards, accessible chart summaries and narrow-screen bounds.

N3 and N4 retain their previous images and pages. N4 had an active WebSocket
actor during the release, so these connected ACTOR nodes were left running.
The candidate image for them is prepared but has not been rolled out. The
separate legacy admin service is unchanged.

The deployed HTML SHA-256 is
`4b05cd1ba7fafbf24fc5dbffc30396a333d1f19c0d88cff2e164710e91f1e440`.

Private before/candidate/rollback Compose models and verification results
remain in `.trinity/admin-release-20261220`. The rollback images are tagged
`trinity-rollback:admin-layout-n1-20261220` and
`trinity-rollback:admin-layout-n2-20261220`. Reapply the corresponding private
rollback model with the same project and single-service scope to restore the
old page. No Caddy or public admin API routes changed.

The initial N1 attempt rolled back automatically because verification
compared the order of environment variables. The values were unchanged.
Verification now compares sorted environment entries and checks candidate
HTML before replacing the service. The subsequent N1/N2 rollouts passed.

## Validation and integration

The updated `tests/wasm/admin_metrics.cjs` passed against an isolated
container using the deployed SWI 11.0.3 engine. It covers real metrics and
trace cleanup, all twelve accessible charts, narrow-screen layout, pause,
manual refresh, sample expiry, unavailable values, stale status, recovery
and access denial. `ADMIN_TEST_ORIGIN` allows this isolated fixture instead
of the older host SWI executable. The fixture container was removed.

Native main was fast-forwarded to `186146c` and manuscript main to `3aad6bd`.
The manuscript PDF rebuilt successfully and is included in its commit.
Studio's previously verified work was fast-forwarded to main at `842e6cd`;
its CI passed before integration. The layout commit passed both the native
integration and WASM jobs before integration; see
[run 50640759788](https://github.com/torbjornlager/trinity-demonstrator/actions/runs/50640759788).

Unrelated staged deployment evidence was preserved outside the commits.

## Subsequent engine rollout

The [shared-engine release](SWI_ENGINE_RELEASE_2026_12_20.md) subsequently
updated N1–N4 and the separate admin service. Its live browser checks passed
on all five services, completing the deferred layout rollout described above.
Use that newer release record and its rollback models for the current baseline.
