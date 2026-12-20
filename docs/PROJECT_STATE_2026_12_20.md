# Project state, 20 December 2026

Studio supports native and browser ACTOR execution, statechart inspection,
transport-aware examples, distributed actor views and numbered ping-pong
examples. Statechart controls are limited to ACTOR transports; drafts survive
profile changes. The Discovery Hub and Studio assets retain their existing
gateway deployment.

The native dependency is `186146c9ef296b720119c36ea558888dd175b898`, including
resource cleanup, ordered distributed tracing, the shared PID/monitor
quarantine, and WebSocket reader/relay stack trimming. N1–N4 and the admin
service now run that revision with SWI-Prolog 11.0.3 plus the upstream
atom-slot, deep-indexing and generational GC roots cleanup fixes. The
[shared engine recipe](SWI_ENGINE_BUILD.md) is used by CI and deployment;
installed manifests identify the patches and actual library bytes.

Both native integration and WASM CI passed at engine source commit
`b715b7d`. The arm64 candidate also passed upstream engine suites, actor and
PID tests, a 12,000-actor distributed acceptance run and live browser checks.
The [engine release record](SWI_ENGINE_RELEASE_2026_12_20.md) describes the
scope, evidence, limitations and rollback procedure. Caddy and N0 were
unchanged. This evidence does not establish a long-term memory bound.

The manuscript source and rebuilt PDF are merged into book main at
`de2e01a`. Appendix D covers portable terms, scalar lists, federation and
monitor contracts. Appendix E explains identifier quarantine, process
metrics, the three engine fixes, shared-build provenance and the measured
retention evidence. The existing statechart timing revision is preserved.

Admin Runtime groups process resources, traffic and sessions, and actor
tracing, with responsive cards, visible chart scales and time ranges,
accessible summaries and stale-data status. It is now deployed and verified
on N1–N4 and the admin service, completing the earlier partial layout release.
Further admin work can proceed from this baseline.

Private rollout/rollback models remain in `.trinity/engine-release-20261220`.
Unrelated staged evidence under `tmp/hostup-20261204` remains outside these
commits. Older runtime and layout handovers describe historical baselines.
