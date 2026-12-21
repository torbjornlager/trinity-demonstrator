# Node Admin Tools — User Guide

## Overview

The Admin tools panel in the Web Prolog demonstrator provides real-time control over a running node's configuration, authentication, and resource management. Changes take effect immediately and apply only to the current runtime session. **They are not persisted across node restarts** unless you update the node's startup configuration separately.

---

## Overview tab

Overview uses Studio's shared themes and card layout for resource ceilings,
interaction-log rotation, security posture, maintenance and build versions.
Startup limits are read-only summaries, with explicit meanings such as
**Unlimited**, **SWI default** and **Rotation off** instead of unexplained zeros.
Byte values include readable units and the exact byte count.

**Refresh overview** reloads these cards without replacing unsaved Config or
Principals edits. Each card reports its own loading failure and hides unavailable
values. Missing values are shown as **Not reported**, rather than assumed to be
zero or permissive defaults.

Maintenance shows whether the node is accepting work or draining. Entering
maintenance asks for confirmation: new execution work is refused and `/readyz`
returns HTTP 503. Existing work can drain. Controls are disabled while a change
is pending. If a change cannot be confirmed, refresh the overview to establish
the node's current state before retrying. This is a runtime control, separate
from the startup-only limits. Build lists the running node's Web Prolog,
protocol, SWI-Prolog and revision values.

---

## Doctor tab

Doctor presents the node's read-only diagnostic report with an overall status,
counts of passed checks, warnings and failures, and individual check cards.
Checks needing attention appear first. The server's messages and identifiers
are retained; the UI gives the built-in checks readable names. The report
reflects the settings and request context at the displayed check time.

**Run checks** refreshes Doctor without replacing unsaved Config or Principals
edits. Requests are deduplicated and the button is disabled while running.
The header's Doctor button opens this tab and shows the latest report status.
While checking or after a failed refresh, the header uses a neutral state.
Previous results may remain visible, clearly labelled with their prior time.
Access denial clears them. An empty report is **No checks reported**, never
an all-passed result. Failures to load or validate a report can be retried.
No setting is changed automatically.

---

## Configuration Status Bar

At the top of the Admin panel, you'll see the current node's identity and operational mode:

### **Principal**

The authenticated user or service making changes. In the demonstrator, this is typically `dev` (the development principal).

### **Node Profile**

The node's capability level. Determines which operations are allowed:

- **RELATION** — Stateless query-only endpoint (`/call`). Query execution only.
- **ISOBASE** — Stateless execution via `/call`. RPC calls (`rpc/2-3`, `promise/3-4`, `yield/2-3`).
- **ISOTOPE** — HTTP semi-stateful API via `/toplevel_*` endpoints. Session-local I/O and assert/retract.
- **ACTOR** — Full actor runtime. `spawn/3`, WebSocket streaming, full actor control, unlimited capability.
- **WORKBENCH** — Same as ACTOR. Reserved for web-based IDE access.

### **Auth Mode**

The authentication boundary:

- **OPEN** — All requests accepted. No identity checking.
- **DEV** — Development mode. Requests with `X-Web-Prolog-User: dev` header trusted. Useful for localhost testing.
- **PRIVATE** — Production mode. All requests require authentication headers matching registered principals.

---

## Config Section

### Runtime settings

Config groups the editable settings into Node and access, Execution limits,
Concurrent capacity, Continuation cache, Payload sizes, Rate limits, and
Capability offerings. The System/Light/Dark icon buttons use Trinity Studio's shared
light and dark themes. Section shortcuts stay beside the settings on desktop
and wrap above them on smaller screens.

The header shows the node's canonical Self URL. The Profile, Authentication,
and Sandbox controls are editable runtime settings. Startup resource ceilings
and log rotation remain on Overview.

#### **Sandbox**

- **NO SANDBOX** — No language sandbox. All goals allowed (use only for trusted code).
- **WHITELIST SANDBOX** — Current SWI-Prolog safe-goal policy. Strongest existing option.
- **BLACKLIST SANDBOX** — Experimental deny-list over risky runtime and ISO predicates, combined with the existing profile and capability checks.

Legacy config values `on`, `demo`, and `strict` are still accepted and normalize to **WHITELIST SANDBOX**.

#### **Request Timeout** (seconds)

Maximum time an HTTP execution request waits for its next result. For a
stateless `/call`, expiry returns `error(timeout)` and retires the ephemeral
computation. For an ISOTOPE session endpoint, expiry returns a non-destructive
`timeout` event without aborting the goal or terminating the session. Clients
can request shorter waits; the effective timeout is the **minimum** of the
requested and owner values.

- Default: 1 second
- Typical range: 1–30 seconds
- Use case: Bound HTTP request latency independently of PTCP lifecycle policy

#### **Time Limit** (seconds)

Hard upper bound on goal execution while a PTCP session is working in state
**s2**. Expiry reports `error(resource_error(time), _)`; the current goal is abandoned,
but the session actor remains alive and returns to state **s1**.

- Default: 300 seconds
- A client may request a tighter limit but cannot weaken the owner's ceiling
- Enter `infinite` to disable the node ceiling

#### **Idle Limit** (seconds)

Maximum inactivity while a PTCP session waits in state **s1** or **s3**.
Expiry terminates the session normally and releases its capacity; monitored
clients observe a normal `down` event.

- Default: 300 seconds
- Waiting in **s3** does not consume the running time limit
- Enter `infinite` to disable the node ceiling

#### **Cache Size**

Maximum entries in the `/call` stateless cache. Caches results for repeated queries with identical `goal`, `template`, `offset`, and `src_text`.

- Default: 100
- Increase to reduce repeated computation cost
- Decrease if memory is constrained

#### **Max /call** (concurrent requests)

Maximum number of simultaneous `/call` requests allowed on this node.

- Default: 10
- Increase to handle more parallel clients
- Decrease if CPU is overloaded

#### **Max Sessions**

Maximum number of ISOTOPE session actors per principal.

- Default: 10
- Increase if you need many concurrent sessions per user
- Exceeding this limit causes `toplevel_spawn` to fail with "Too many sessions"

#### **Max WS Actors**

Maximum number of WebSocket actor connections per principal.

- Default: 16
- Increase for high-concurrency workloads
- Each connection consumes memory; monitor resource usage

#### **Max Term Bytes** (src_text)

Maximum size in bytes of term text supplied via `src_text` option.

- Default: 1 MB (1,000,000 bytes)
- Prevents denial-of-service via oversized payloads

#### **Max src_text Bytes** (source code)

Maximum size in bytes of source code text in `src_text` option.

- Default: 10 MB
- Controls memory used for loading Prolog clauses

#### **Max WS Frame Bytes**

Maximum size of a single WebSocket frame.

- Default: 1 MB
- Prevents memory exhaustion from malformed frames

#### **Max Admin JSON Bytes**

Maximum size of JSON payloads sent to admin endpoints (e.g., principals update).

- Default: 100 KB
- Protects against admin payload attacks

#### **Rate Window** (seconds)

Time window for rate limiting buckets.

- Default: 60 seconds
- Controls the measurement period for rate limits below

#### **Max /call Per Window**

Maximum calls to `/call` per principal per rate window.

- Default: 100 per 60 seconds
- Prevents resource exhaustion from rapid-fire queries

#### **Max Spawns Per Window**

Maximum `toplevel_spawn` calls per principal per rate window.

- Default: 20 per 60 seconds
- Controls session/actor spawn rate

#### **Max WS Cmds Per Window**

Maximum WebSocket commands per principal per rate window.

- Default: 1000 per 60 seconds
- Prevents WebSocket-based denial-of-service

### Apply & Reload Buttons

**Apply changes**
Updates in-memory configuration values (shown in the Config fields above). Changes take effect immediately but are lost on node restart.

**Reload**
Refreshes the displayed values from the server (in case another admin changed them).
Reload and Reload All ask before discarding pending Config changes. A failed
request keeps the current edits and displays an inline error.

Apply remains visible while scrolling and is enabled when there are valid
pending changes. Positive durations accept fractions; execution and idle limits
also accept `infinite`. Counts and byte limits require positive whole numbers.
Changed fields are marked, and validation messages appear beside invalid fields.

The capability filter matches names, descriptions, and predicates without
changing hidden settings. Each checkbox names its capability and profile for
keyboard and screen reader users. Missing default offerings have a visible `!`
marker; custom offerings can still be applied.

---

## Principals Section

### JSON principal policy editor

The Principals tab uses Studio's shared light/dark palette, fonts and controls.
The editor shows the current policy, principal/line counts and caret position,
with a policy-format example and capability reference alongside it. The actions
stay visible while scrolling; the reference moves below the editor on mobile.

Each policy entry assigns capabilities to an authenticated principal ID. It
does not create login credentials. Identity resolution and the node profile
remain separate settings in Config.

```json
[
  {"id": "alice", "capabilities": ["execute"]},
  {"id": "maintainer", "capabilities": ["admin"]}
]
```

Each entry requires a non-empty string `id` and an array of capability names.
The accepted policy capabilities are `public_read`, `execute`,
`source_load_server_predicates`, `source_load_uri`, and `admin`. The node
normalizes capability names to lowercase, removes duplicates, sorts them and
adds `public_read` automatically. `admin` implies all capabilities. The
`internal_transport` capability is reserved for node transport, and
principal-specific `profile` fields are not supported. The older `introspect`
and `open` examples were not valid policy capabilities.

**Save policy** replaces the entire runtime principal policy on this node.
Changes take effect in memory and reset on node restart. An explicit empty
array, `[]`, clears the listed policies; blank text is invalid JSON and cannot
be saved. Syntax and policy-shape errors appear below the editor and disable
Save. Formatting or object key order alone does not require saving.

**Format JSON** indents valid JSON without submitting it. **Reset edits**
restores the last loaded/saved policy locally. **Reload** fetches the policy
from the node. Reset and Reload ask before discarding edits, and Reload All
uses one confirmation covering pending Config and Principals edits.

The editor and its actions are disabled during a policy request. Failed loads
or saves preserve the draft and show an inline error. An unreadable server
response is treated as an error rather than an empty policy. The server
remains authoritative for the active policy and authorization.

---

## Runtime Section

Real-time inspection of active sessions, actors, and resource usage. Click **Refresh snapshot** to poll the latest state.

### Rolling metrics

The Runtime page uses Trinity Studio's shared palette, typography and theme
preferences. The header's **System/Light/Dark** icon buttons select the colour
mode and share the existing Studio/demonstrator preference.

**Live · 5s** samples aggregate metrics while Runtime is visible. The page
retains up to 15 minutes; the **Window** selector shows the last 1, 5 or 15
minutes of recorded data without fetching or changing the snapshot lists.
**Clear history** clears only chart samples. While paused, **Refresh snapshot**
adds a sample and refreshes the session/activity lists. Reloading clears chart
history. A detected node restart or backwards clock change resets the history.

Charts are grouped into process resources, traffic and sessions, and actor
tracing. Each uses its own scale starting at zero. Current values remain
visible, with memory in MiB. Counter cards show totals since node restart and
the increase in the selected window; gauge cards show current values and the
visible peak. Missing values are shown as unavailable, rather than zero.

Hover over a chart to inspect a retained sample. Keyboard users can focus a
chart and use Left/Right Arrow, Home or End. Its accessible value includes the
sample time and units. Sampling preserves focused chart controls and session
action buttons. Charts break across missing samples or polling gaps.

When sampling fails, retained values remain visible, the charts fade and the
status shows the last sample time. Successful sampling restores them. Losing
admin access clears the history and stops live sampling. Process memory,
thread counts and tracing gauges cover the entire process.

### ISOTOPE Sessions

Lists active ISOTOPE (semi-stateful HTTP) session actors grouped by principal.

Each session entry shows:

- **Session Pid** — Unique identifier for the session actor
- **Principal** — Owner of the session (e.g., `alice`, `dev`)
- **Capability** — Profile granted to this session (ISOTOPE, ACTOR, etc.)

**Terminate** button: Forcibly kill the session and free its resources.

### WebSocket Actors

Lists active WebSocket actor connections grouped by principal.

Each entry shows:

- **Actor Pid** — Unique identifier for the WebSocket actor
- **Principal** — Owner (e.g., `dev`)
- **Capability** — Profile (typically ACTOR or WORKBENCH)

**Terminate** button: Close the WebSocket connection and terminate the actor.

**Use case:** Kill hung or misbehaving actors to free resources.

### Concurrent Limit Usage

Shows how many active sessions/actors each principal currently has vs. their limits.

Format:

```
alice
WS actors 2 · pending 0 · limit 16
```

- **WS actors** — Current count of active WebSocket connections
- **pending** — Spawn requests waiting for capacity
- **limit** — Max allowed (from "Max WS Actors" config)

**Interpretation:**

- If `WS actors == limit`, new actor spawns will be rejected
- If `pending > 0`, requests are queued waiting for an actor to terminate

### Rate Buckets

Shows active fixed-window rate limit buckets. Each principal has buckets for:

- `/call` rate limit
- `toplevel_spawn` rate limit
- WebSocket command rate limit

Format:

```
alice:
  /call: 45 / 100 in window
  spawns: 8 / 20 in window
  ws_cmds: 420 / 1000 in window
```

- **Active requests** — Requests counted in the current window
- **Limit** — Threshold from Config

**Interpretation:**

- If any bucket hits its limit, new requests are rejected with "Too many requests"
- Buckets reset after the rate window expires (default 60 seconds)
- "No active buckets" means no principal has made any requests in the current window

---

## Tokens Section

Tokens uses Studio's shared themes and controls for issuance and token metadata.
Enter a principal, select explicit capabilities, and optionally supply a label
and positive expiry duration in seconds. Blank expiry means no expiry;
fractional durations are preserved. No scopes are added implicitly. An empty
selection issues a token with no capabilities. `admin` implies all capabilities;
execution still follows the node profile and sandbox.

**Issue token** returns a secret once, initially masked. **Reveal**, **Copy token**,
and **Dismiss secret** control that transient panel. Leaving Tokens, navigating
away, losing Admin access or revoking the displayed credential clears it. Leaving
and returning during issuance also discards the eventual secret. The UI never
stores credentials in local/session storage and uses no-store token requests.
Clipboard failure offers manual selection. Issuing another token asks before
clearing an undiscarded secret.

The metadata list shows public IDs, principal, scopes, label, timestamps and
Active/Expired/Revoked states. Search and status filters retain the complete list.
Expiry updates preserve row controls. **Revoke** asks for confirmation and is
irreversible. Existing token scopes are independent of later principal-policy
edits; revoke a credential to withdraw it.

**Refresh list** preserves the form. Ordinary failures retain the previous list
with a stale indication; access denial clears metadata and the displayed secret.
An uncertain or malformed issue response requires a successful refresh before
another issuance. Actions and fields are disabled during requests. Token
persistence depends on the configured token store; an in-memory store resets on
restart.

## Shared navigation and feedback

The [Admin finishing pass](ADMIN_FINISHING_STUDIO.md) adds keyboard tab navigation,
visible selected tabs on small screens, persistent dismissible warnings/errors,
and Studio-styled access recovery. Untouched token fields stay neutral until
interaction. Runtime termination confirms the target, disables duplicate actions
while pending and requires a snapshot refresh after an unconfirmed result.

## Typical Workflows

### Adjust Timeout for a Slow Query

1. Increase **Timeout** in Config to 10 seconds
2. Click **Apply changes**
3. Clients' requests will now wait up to 10 seconds (unless they request less)

### Prevent a Runaway Principal from Consuming Resources

1. In Principals, remove `execute` capability from their entry or set capabilities to `[]`
2. Click **Save Principals**
3. That principal's new requests will be denied (existing sessions remain active)

### Kill a Hung WebSocket Actor

1. Find the actor Pid in "WebSocket Actors"
2. Click **Terminate** next to it and confirm the target
3. The client loses the connection; it must reconnect

### Monitor Active Sessions

1. Click **Refresh snapshot**
2. Check "Concurrent Limit Usage" to see if any principal is hitting their limits
3. If approaching limits, either:
   - Increase "Max Sessions" / "Max WS Actors" in Config
   - Manually terminate idle sessions/actors
   - Ask clients to clean up their sessions

---

## Notes

- **Not persisted:** All changes via Admin tools are in-memory only. Restart the node to reset to startup options.
- **No rollback:** Changes take effect immediately with no undo. Use "Revert" in the Principals editor to discard unsaved edits.
- **Access control:** The Admin tools require the `admin` capability. Dev mode (`dev` principal) has this by default.
- **Performance:** Large principal lists or many active sessions may slow the "Refresh snapshot" response. Consider paginating or caching in production.
