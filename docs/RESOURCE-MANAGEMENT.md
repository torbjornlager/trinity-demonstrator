# Trinity resource management review

## Set limits at startup

All 16 numeric settings that Admin can change at runtime can also be
set at startup. Save permanent changes in `web-prolog.conf` in the
working directory, or set `WP_CONFIG` to a different file. For a file
key, remove `WP_` from the environment variable and use lowercase.
For instance, this file overrides four defaults.

```prolog
time_limit = 90.
idle_limit = 600.
cache_ttl = 120.5.
max_ws_actors_per_principal = 12.
```

A nonempty environment variable overrides the corresponding file entry.
Omitted settings keep their defaults. Check the resolved settings without
opening a port, then start the node using the same environment.

```sh
export WP_CONFIG="$PWD/web-prolog.conf"
WP_CHECK=1 swipl -q -f none -s Deployment/start_node.pl
swipl -q -f none -s Deployment/start_node.pl
```

For the 16 live settings, counts, byte sizes and the rate window take
positive integers. The HTTP wait accepts nonnegative seconds. Cache TTL
and session timers accept positive seconds. Fractional seconds are
supported for these four duration fields. The two session timers also
accept `infinite`. The legacy `WP_RATE_WINDOW` alias still works. Prefer
`WP_RATE_WINDOW_SECONDS` when both names are present at the same priority.

Admin edits remain temporary. On restart the launcher reads the file
and environment again. It never writes Admin edits back to the file.

## What was measured

Studio `bd49d79`, native `a0368ec`, SWI-Prolog 11.0.4 on macOS arm64.
Nine fresh processes used the [managed launcher](../Deployment/start_node.pl)
option resolver with a clean environment and temporary home. Each started
one private loopback node. We read the numeric fields from
`node_admin:current_admin_config/1` in its node context. ISOBASE, ISOTOPE
and ACTOR each ran with `portable`, `swi` and `both`.

All nine snapshots returned the same 21 values. The profile determines
which operations are available. These snapshots describe configured
limits. They do not measure throughput, test enforcement at the boundary
or establish capacity for a particular host. The
[security contract](SECURITY-CONTRACT.md) tracks that distinction.

## What an operator can change

Admin can change 16 numeric settings for the running node. The changes
reset on restart. The first seven retain their existing launcher names.

| Live control | Default | Managed startup setting |
| --- | ---: | --- |
| HTTP response wait | 10 s | `WP_TIMEOUT` |
| Concurrent /call requests per principal | 3 | `WP_MAX_INFLIGHT` |
| Rate window | 60 s | `WP_RATE_WINDOW_SECONDS` |
| Calls per principal per window | 120 | `WP_MAX_CALLS_PER_WINDOW` |
| Session starts per principal per window | 120 | `WP_MAX_SPAWNS_PER_WINDOW` |
| Term text | 32 KiB | `WP_MAX_TERM_BYTES` |
| Source text | 128 KiB | `WP_MAX_LOAD_TEXT_BYTES` |

The nine additional settings use the native option names with the
`WP_` prefix and uppercase spelling.

| Startup setting | Default | Scope |
| --- | ---: | --- |
| `WP_TIME_LIMIT` | 300 s | Active stateful execution |
| `WP_IDLE_LIMIT` | 300 s | Inactive session |
| `WP_CACHE_SIZE` | 100 | Continuation cache entries |
| `WP_CACHE_TTL` | 300 s | Unused cached continuation |
| `WP_MAX_SESSIONS_PER_PRINCIPAL` | 8 | HTTP sessions |
| `WP_MAX_WS_ACTORS_PER_PRINCIPAL` | 16 | WebSocket-owned actors |
| `WP_MAX_WS_COMMANDS_PER_WINDOW` | 1,000 | Commands per principal per window |
| `WP_MAX_WS_FRAME_BYTES` | 256 KiB | WebSocket frame |
| `WP_MAX_ADMIN_JSON_BYTES` | 64 KiB | Admin JSON request |

**Plan changes to session timers.** In `node_admin.pl`, an update
containing `time_limit` or `idle_limit` triggers recycling of public
ISOTOPE sessions and WebSocket actors. Admin lists the affected settings before you apply a change and asks
for confirmation. The same warning applies to profile, authentication,
sandbox and built-in capability changes. Cancel keeps your edits without
sending a request. Apply sends only the changed fields, so a change to
the HTTP wait alone leaves active sessions running. The 10-second HTTP wait and 300-second
execution timer control different stages.

Five further values are visible in Admin and configured at startup only.

| Startup setting | Default | Meaning |
| --- | ---: | --- |
| `WP_MAX_ACTORS` | 10,000 | Actor admission counts live actors and pending reservations |
| `WP_MAX_ACTOR_STACK_BYTES` | 256 MiB | Stack ceiling for an actor thread |
| `WP_MAX_CALL_INFERENCES` | 1 billion | Work allowed for a result page in the native toplevel |
| `WP_MAX_LOG_BYTES` | 50 MiB | Interaction log rotation threshold per file |
| `WP_MAX_LOG_BACKUPS` | 5 | Retained backup files |

A stack ceiling is not preallocated memory. Do not multiply the actor
count by the stack ceiling to estimate normal consumption. Size the host
using measured resident memory and thread counts at expected concurrency.
Set independent process or container budgets. Review disk space for the
active log and backups separately.

## Startup verification

After preparing the pinned checkout, run
`python3 tests/test_resource_startup.py`. The test uses fresh loopback
processes and the native Admin configuration reader. It checks all 16
defaults across the three profiles, file overrides across two starts,
environment precedence, timer values, both rate window names and invalid
input. All nine profile and language-policy combinations also matched the
original 21 numeric settings byte for byte after the launcher update.

## Read current usage in Admin

Open **Runtime** from the navigation bar or from **Config**. Live metrics
update every five seconds while the tab is active and sampling is on.
Each reading and its limit come from the same Admin metrics response.

| Reading | What counts | Comparison |
| --- | --- | --- |
| Actor slots | Live actors plus pending spawn reservations in the process | This node’s actor admission ceiling |
| Continuation cache | Cached continuations for this node | Maximum cache entries |
| Interaction log | Actual bytes in the current file, excluding backups | Rotation threshold |

The actor count uses the same accounting as spawn admission. A process
can host multiple nodes. Its actor count includes more than the WebSocket
actors listed for one node. A log can briefly exceed its rotation threshold
before the next append. A missing file size appears as unavailable. An
unlimited actor ceiling or disabled log rotation has no percentage.

Under **Sessions and activity**, use **Refresh snapshot** for a fresh
per-principal breakdown. The timestamp identifies the last snapshot.
Concurrent use includes pending reservations. Rate usage counts events
in the current fixed window, including completed calls. Each row uses
its own effective limit. If a limit falls below current usage, the bar
stops at full width and the numbers still show the actual overage.

These readings intentionally omit percentages for resources that have
no comparable budget. Resident process memory cannot be compared to one
actor’s stack limit. Inference and payload limits apply to individual
operations. Runtime does not measure continuous use against those limits.

## Activity history

**Admin → Activity → In memory** reads the current node's recent events.
**History** reads optional disk summaries of logged HTTP requests,
WebSocket commands and administrative changes. A restart clears the
memory view. The disk view survives if the directory and port stay the
same. Earlier events are never backfilled.

To enable history, set `WP_ACTIVITY_DIR` to an absolute, private,
writable directory before starting the native node. Use one directory
per deployment and a stable port. For example, with Deployment/compose.yaml
set `WP_N3_ACTIVITY_DIR=/var/log/webprolog/n3-activity` and recreate
the n3 container. That directory uses the existing log volume. Leave the
variable unset to disable reading and writing. Disabling preserves files.

The writer rotates `activity-PORT.jsonl` at 512 KiB and retains three
backups, about 2 MiB per port plus the last record in each segment.
This is separate from the interaction log budget. Each write closes the
file. This best-effort log is unsuitable for guaranteed audit delivery.
Admin reports missed writes since startup and unreadable rows on read.
Protect the volume and its backups. Summaries can identify principals.
Fields include UTC time, event type and available principal, action,
route, transport, status, duration, profile and error category. The writer
omits raw goals, output, answer terms, request headers and free-form summaries.

Refresh events to take a new snapshot. Periods end at snapshot time and
cover only retained rows. The chart divides the selected interval into
24 equal parts. Filters apply before pagination. Request counts include
polls and commands, so they differ from goals or visits. The 95th
percentile uses nearest rank among matching requests with a duration.
Admin changes do not contribute to request counts or latency. Server
durations exclude delivery to the browser. A Prolog failure is a distinct
outcome from a server error.

### Approximate request origins

City lookup is optional and independent of disk history. Download the
[DB-IP City Lite CSV](https://db-ip.com/db/download/ip-to-city-lite)
and use the following command from the demonstrator checkout.

```sh
python3 tools/build-city-index.py /path/to/dbip-city-lite.csv.gz /path/to/cities.bin
```

Set `WP_ACTIVITY_CITY_INDEX` to the absolute path of the resulting file
and restart the native node. For Compose, mount the index read-only
and set the per-service variable such as `WP_N3_ACTIVITY_CITY_INDEX`
to its container path. Ensure the node user can read the index. Rebuild
it when updating the source. Keep the DB-IP attribution in the UI.

Activity uses the node's existing client IP resolver. Lookups run locally
for HTTP requests and at WebSocket connection time. No visitor address
is sent to an external service. Addresses without a match, including
loopback and private addresses, have no city. A proxy or VPN may locate
the network exit elsewhere. Treat these estimates as aggregate usage
information. The city and country code are included in new saved request
summaries when enabled. Older rows remain unchanged.

## Deployment budgets

The [capacity budgets and measurements](verification/capacity/README.md)
give proposed resource targets for each profile, a measured workstation
[baseline for up to eight users](verification/capacity/MULTI-USER.md) and the checks required before increasing deployment load.

The native source references above are under `prolog/web_prolog/`.
The scope of calls and rate windows follows `node_limits.pl` and
`node_rate_limits.pl`. Actor thread and inference settings flow through
`node_glue.pl` and the page calculation in `toplevel_actors.pl`.
