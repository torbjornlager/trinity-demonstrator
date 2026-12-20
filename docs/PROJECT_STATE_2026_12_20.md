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

Admin Runtime now shares Studio's palette, fonts and appearance preference,
with responsive metric groups, counter/gauge distinctions, 1/5/15-minute
views, pointer/keyboard sample inspection, clear history and explicit
pause/stale/restart states. Sampling preserves focused charts and operator
actions. The approved UI is merged into main and deployed on N1–N4 and the
admin service; the four public Studio bundles also consume the shared palette.
[The Admin Runtime release record](ADMIN_RUNTIME_RELEASE_2026_12_20.md)
contains CI, live acceptance and rollback details. The patched engine and
node startup configuration were preserved.

Admin Config now uses Studio's grouped panels, field validation, persistent
Apply/Reload controls and searchable capability matrix. Pending changes are
protected on reload and retained when requests fail. The shared Admin header
uses Studio's System/Light/Dark icon buttons and circular logo with the same
Trinity home link. These changes are merged into main and deployed on all
five services, preserving runtime/startup configuration and the verified
engine. The [Config release record](ADMIN_CONFIG_RELEASE_2026_12_20.md)
contains CI, live acceptance and rollback details.

Admin Principals now shares Studio's editor surfaces and controls, with a
policy/capability reference, schema validation, status feedback and draft
protection for Save, Reset, Reload and Reload All. It is merged into main and
deployed on all five services. The rollout preserved active principal
policies, runtime/startup configuration and the verified engine. The
[Principals release record](ADMIN_PRINCIPALS_RELEASE_2026_12_20.md) contains
CI, isolated restoration tests, live acceptance and rollback details.

Private rollout/rollback models remain in `.trinity/engine-release-20261220`.
Unrelated staged evidence under `tmp/hostup-20261204` remains outside these
commits. Older runtime and layout handovers describe historical baselines.
