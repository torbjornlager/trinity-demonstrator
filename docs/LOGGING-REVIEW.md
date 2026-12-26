# What can a node owner learn from Trinity's logs?

Reviewed native 4f04b69 and demonstrator 4c61378. This describes the
source and managed defaults. No live node configuration or visitor data
was inspected.

A node owner investigating a failed call yesterday may already have lost
the evidence. The node records request outcomes in memory. The file
behind the separate viewer records only selected interactions and Admin
changes. Moving the viewer into Admin alone would leave this gap.

## What is available today

| Source | Contents | Lifetime and access |
|---|---|---|
| Native node_log.pl | Logged HTTP operations, WebSocket commands, session and actor activity, Admin events and some actor output | Per node in memory. Defaults of 500 events and 24 hours, whichever is reached first. Admin Runtime returns the newest 40 plus summaries. Restart loses history. |
| Native node_interaction_log.pl | Server portal loads, browser reports of portal views, tutorial calls and example spawns, plus selected Admin mutations | UTF-8 JSON Lines in logs/interactions.jsonl by default. WEB_PROLOG_INTERACTION_LOG can change the destination. |
| Native node_log_viewer.pl | Recent file events, daily counts, owner and agent filters, CSV | Separate token-controlled viewer. Reads the active file. Cursor updates every three seconds when following, 2,000 per fetch and 5,000 retained in the page. Recent CSV requests 20,000. |

The browser reports come from web/demonstrator.html. A page served and
a page viewed are two observations that can describe one visit. A
browser-reported example spawn does not prove that the server ran it.
An ISOTOPE poll is a request but does not represent a new user goal.
Keep these counts separate. Peer-derived client identifiers cannot
reliably count people.

In node.pl, logged HTTP duration ends before logging and response
delivery. The call context includes goal and template hashes and source
length. In node_ws.pl, command dispatch duration can differ from actor
lifetime. Admin already shows duration and error kind in Recent Events.
In node_admin.pl, configuration changes record updated keys. Principal
changes, reclamation, maintenance and token operations also have audit
paths. Admin events can appear in both stores. Audit writes are best
effort and failures can go unreported.

## Storage and cost

Deployment/start_node.pl defaults to 50 MiB per file plus five backups
(WP_MAX_LOG_BYTES and WP_MAX_LOG_BACKUPS), roughly 300 MiB per log
destination. Direct native use defaults to no size rotation. The viewer
does not search the backups. Its date filters describe loaded rows.
At ten logged events per second the default memory window spans roughly
50 seconds, even with a 24-hour age limit.

The memory writer serializes updates under a mutex and uses a transaction
for retention. Runtime copies and reverses the retained events before
selecting the latest 40. The file writer checks rotation, opens, writes
and closes under a separate mutex on each append.

A local single-writer check on the benchmark Mac used 600 warmup pairs
then five batches of 2,000 per writer. Median batch averages were 6.09
microseconds per synthetic HTTP success in memory and 47.26 microseconds
per synthetic portal load in a temporary JSONL file. The 10,600 file
records occupied 1,811,395 bytes. These are different event shapes.
The check excludes HTTP, identity lookup, concurrent writers, rotation
and forced disk sync. It cannot predict production latency.

Ten existing tests passed covering FIFO and age limits, scope isolation,
clock reversal, concurrency, rollback, Admin activity, viewer filters,
partial lines, cursor reset, UTF-8 and CSV.

## Recommended first increment

1. Keep Runtime focused on live resources. Add Activity under existing
   Admin authorization with a paged recent-event list. Show the oldest
   available timestamp, source, node, action, principal, status and
   duration. Label duration by operation. Filter before pagination.
2. Offer separate views of requests, administrative changes and optional
   demonstrator analytics. Use one authoritative source per category
   to avoid counting the same mutation twice. Keep CSV export scoped
   to the selected filters and state the time coverage.
3. For history across restarts, define an explicit allowlist for a
   durable request summary. Include a node identifier, timestamp,
   correlation ID, transport, action, profile when known, outcome,
   elapsed time and error category. Avoid copying arbitrary summaries,
   actor output, goals, answers, source, credentials and raw peer data.
   Make persistence and retention explicit owner choices.
4. Before enabling persistent request logging by default, measure
   concurrent writer latency, rotation, restart and storage failure.
   Expose write failures and dropped events. Give administrative records
   a separate retention budget so portal traffic cannot evict them.
   Retire the separate viewer only after verifying export, filters and
   access for existing owners.
