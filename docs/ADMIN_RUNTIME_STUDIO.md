# Admin Runtime in the Studio style

The Runtime page now uses the same palette, font families and appearance
preference service as Trinity Studio. `studio-theme.css` is consumed by both
pages; the final muted-text contrast values were moved from Studio's own
overrides into that shared file. The original SXML stylesheet copies retain
their recorded hashes.

## Layout and chart behavior

The header, tabs, toolbar controls, panels, spacing and light/dark surfaces
follow Studio's visual language. Runtime starts with process resources,
followed by traffic/session gauges and counters, then actor tracing. Manual
session/activity snapshots remain below the charts with their existing
actions. Live metric polling never replaces those action controls.

The toolbar offers live sampling every five seconds, 1/5/15-minute views,
clear history and raw metrics. View changes use retained samples without
fetching data. The page retains at most 181 samples and 15 minutes. Paused
sampling supports manual snapshot refresh; clearing while paused stays empty
until the next refresh. Reloading clears history.

Each chart shows units, a zero-based scale and its recorded time range.
Counter cards distinguish totals since restart from increases within the
visible samples. Gauge cards show the latest sample and visible peak.
Zero-only charts use a nonzero display range; missing values are not invented
as zeros. Lines break across missing values and sampling gaps, and isolated
points remain visible.

Hovering inspects the nearest sample. Focused charts support arrow keys,
Home and End, with accessible times/values. Their DOM controls stay mounted
across samples so keyboard focus and the chosen timestamp survive polling.
A node restart or backwards clock change resets the history. Unavailable
sampling retains the last values with a stale indication; access denial
clears the samples and stops live polling.

## Verification

The browser suite passed against an isolated ACTOR node running the patched
production engine, including:

- Live aggregate values, trace membership creation and cleanup, pause/manual
  refresh, expiry, failure/recovery and access denial.
- History-window filtering, counter deltas, pointer and keyboard inspection,
  focus/action-button stability, missing values, isolated points, restart,
  backwards clock reset and clear history.
- Studio/Admin computed palette parity in both themes, theme persistence,
  system-theme changes and 390-pixel layouts without document overflow.

The Studio shell check passed asset resolution, provenance hashes, component
registration and Vue template compilation. The local Studio proxy checks
passed as well.

```sh
NODE_PATH=/path/to/playwright/node_modules \
ADMIN_TEST_ORIGIN=http://127.0.0.1:57352 \
node tests/wasm/admin_metrics.cjs
node tests/wasm/studio_shell.cjs
node tools/test-serve-studio.cjs
```

Run the browser suite against an isolated ACTOR fixture: it creates a test
WebSocket actor. `ADMIN_PREVIEW_DIR` optionally captures desktop/mobile and
light/dark screenshots. The before/after images below use isolated synthetic
samples to illustrate the UI, not production measurements.

## Review images

- [Previous layout](verification/admin-runtime-studio/before.png)
- [Studio light theme](verification/admin-runtime-studio/light.png)
- [Studio dark theme](verification/admin-runtime-studio/dark.png)
- [Narrow dark layout](verification/admin-runtime-studio/mobile-dark.png)

The working preview is available at
[local Admin Runtime](http://127.0.0.1:57352/admin#runtime) while its fixture
container is running. The approved changes are merged into main and deployed
on N1–N4 and the admin service. The [live local Admin Runtime](http://127.0.0.1:3054/admin#runtime)
and [deployment record](ADMIN_RUNTIME_RELEASE_2026_12_20.md) describe the
current release; the previously verified patched engine is preserved.
