# Project state, 20 December 2026

Studio supports native and browser ACTOR execution, statechart inspection,
transport-aware example menus, distributed actor views and numbered
ping-pong examples. Statechart controls are limited to ACTOR transports;
drafts survive profile changes. The Discovery Hub and Studio assets are
served through the existing deployment configuration.

The native dependency is pinned to `186146c9ef296b720119c36ea558888dd175b898`.
It includes actor resource cleanup, ordered distributed tracing, the shared
PID/monitor quarantine, and WebSocket reader/relay stack trimming. N3/N4
currently run `0a6806e`, whose runtime code matches that pin; the later change
classifies the stack policy in the layering lint. N1/N2 retain `53225f2`.
A green Studio CI run at `842e6cd` covered the pinned native integration.
These observations do not establish a long-term process-memory bound.

The native branch has been fast-forwarded into main. The manuscript branch
has also been fast-forwarded into main at `3aad6bd`. Appendix D already
covers portable terms, scalar lists, federation and monitor contracts.
Appendix E now explains the bounded identifier quarantine and the distinction
between process metrics and individual actor memory. The existing statechart
timing revision is preserved, and `latexmk -pdf -interaction=nonstopmode
-halt-on-error book.tex` rebuilt the tracked PDF successfully.

The Admin Runtime layout now groups process resources, traffic and sessions,
and actor tracing. Charts show their time range, zero-to-peak scale,
reference gridlines and accessible numeric summaries. Sampling failures mark
retained values as stale until recovery. The browser check covers sampling,
trace cleanup, narrow-screen card bounds, pause, recovery and access denial.
It can use `ADMIN_TEST_ORIGIN` for an isolated container running the deployed
engine, or start a local fixture with `SWI_NODE_ROOT`.

The release preserves existing runtime revisions and configuration. It uses
images derived from each deployed base with only `web/admin.html` replaced.
Retain private Compose snapshots and rollback images under
`.trinity/admin-release-20261220`; do not commit them. Roll out only when
sessions and actors are idle, and verify served HTML, health, readiness and
configuration after replacement. Public admin API routing remains unchanged.

Older staged deployment evidence under `tmp/hostup-20261204` is unrelated to
this release and remains outside its commits. The old runtime handover is a
historical record, not the current release baseline.

The layout update is deployed and verified on N1/N2. N3/N4 retain their
previous images while N4 has an active actor; candidates and rollback models
are prepared. The separate legacy admin service is unchanged. See the
[layout release record](ADMIN_RUNTIME_LAYOUT_RELEASE_2026_12_20.md) for scope,
validation and rollback details.
