# Local Prolog Web Plan

A design for running a small Prolog Web on one machine. A native node on
`localhost` serves Web Prolog Studio, which runs on the browser node as
today, and is also the local discovery hub. From the Studio, after
writing a shared database and choosing settings in an admin panel, the
user starts new nodes on new ports. The hub page shows them as a network
of local nodes in place of the globe.

Status: **a plan, recorded 12 December 2026, from a brainstorm.** Nothing
here is built. Section 1 is the idea as proposed. Everything after it is a
proposal unless marked as decided, and section 12 lists the decisions
still to make.

---

## 1. The idea

- A user runs one non-browser node on `localhost`, the **home node**.
- The home node serves `/studio` (Web Prolog and SXML), which runs on the
  browser node.
- The home node is a **discovery hub**, as
  [n0.elfenbenstornet.se/discovery-hub](https://n0.elfenbenstornet.se/discovery-hub)
  is for the public nodes.
- In this mode the hub page's globe is replaced by a **network of the
  local nodes**. At first the network shows only the hub.
- The user can optionally write a shared database in the Studio, still on
  the browser node, and choose settings in an **admin panel**. They then
  start a **new node** on a new port, and the network shows it.

This turns the Prolog Web from something you visit into something you can
grow on your own machine, one node at a time.

### 1.1 Compared with Erlang

Erlang has had local clusters of nodes since the 1990s, and several parts
of this plan have close counterparts there:

| This plan | Erlang/OTP |
| --- | --- |
| The local discovery hub | `epmd`, the port mapper on port 4369 of every machine running distributed Erlang. A node started with `erl -sname alpha` registers its name and port there, and `net_adm:names()` lists the local nodes. It maps names to ports and holds nothing else. |
| The launcher (§3.1) | `peer:start/1` (OTP 25; the older `slave` module before it) starts a node as a separate operating-system process, linked to the node that started it. |
| The network view (§5) | `nodes()` lists the connected nodes, and `net_kernel:monitor_nodes(true)` sends `nodeup` and `nodedown` messages. Observer switches between connected nodes but does not draw the network. |
| Chaos and labs (§10, thread 4) | "Let it crash": killing a node and watching `nodedown`, monitors and supervisors react is routine Erlang teaching. |

Where the local Prolog Web differs, and has something of its own to show:

- **Trust.** Distributed Erlang assumes a trusted cluster. Nodes
  authenticate with a shared cookie, and once connected a node can run any
  code on another, operating-system commands included. Nodes connect in a
  full mesh by default. Web Prolog nodes have profiles, sandboxes and
  auth, and speak HTTP and WebSocket to strangers, so the local web
  rehearses an **open** web, which Erlang's distribution was not designed
  for.
- **Discovery is a query.** `epmd` answers one question, from a name to a
  port. The hub's register is a database queried with goals such as
  `node_profile(N, actor)`.
- **Moving a database to a node.** The nearest counterparts to "Start a
  node with this database" (§7) are loading compiled modules on another
  node (`code:load_binary/3`), Mnesia, or building a release; none starts
  from a database written in an editor.
- **The browser node.** Erlang/OTP has no node in the browser; compiling
  the BEAM to WebAssembly has been tried in experimental projects only.
  The Studio runs a full node in the page beside the native nodes.
- **Desired state.** Erlang has no built-in way to describe a cluster as
  data and apply it (§4). Releases and supervision trees describe one
  node, and clusters are usually managed with outside tools.

So the local web is close to what Erlang does with `epmd`, `peer` and
`nodes()`. What it adds is the open web's trust model, discovery as a
query, and the browser node.

## 2. What already exists

Most of the parts are built or planned:

| Part | Where | State |
| --- | --- | --- |
| A discovery hub as a node, with a register queried over `/call` | [`DISCOVERY_HUB_PLAN.md`](DISCOVERY_HUB_PLAN.md), `examples/services/discovery_hub.pl`, `discovery_directory.pl` | slice 1 built |
| Self-registration by node opt-in: a node lists the hub in `discovery_hubs` in its `/node_info`, and the hub admits it after a probe | §5.1 there, `POST /discovery/nominate` | hub side built |
| Hub mode and node settings from the environment: `WP_DISCOVERY_HUB`, `WP_DISCOVERY_SEED_FILE`, `WP_DISCOVERY_HUBS`, `WP_PUBLIC_URL`, `WP_PORT`, `WP_PROFILE`, `WP_AUTH`, `WP_SHARED_DB_FILE`, `WP_DESCRIPTION` and the limits | `Deployment/start_node.pl` | built |
| A registration option for local tests and demos: `allow_unsafe_addresses(true)` accepts http and private or loopback addresses | `discovery_hub.pl` | built, but wider than loopback |
| The hub page, with the register on the left and the globe on the right | `web/discovery-hub.html` | built |
| Web Prolog Studio on the browser node, with the shared database as a document | [`EDITOR_UI_PLAN.md`](EDITOR_UI_PLAN.md) | built |
| "Deploy to a node", as a potential addition to the shared database document | `EDITOR_UI_PLAN.md`, "The browser node's shared database: potential additions", item 4 | not decided |
| Nodes on separate machines over a normative node-to-node protocol | [`DISTRIBUTION_AGENDA.md`](DISTRIBUTION_AGENDA.md) | top priority |

What is missing is mainly the **launcher**: something on the home node that
starts and stops other nodes. Also missing are a loopback-only admission
mode, the network view, and the Studio's way into all of it.

## 3. The home node

The home node is a native SWI-Prolog node started by a new
`Deployment/start_local_web.pl`. It serves on `http://localhost:3060` by
default, chosen so that it stays clear of the local test nodes on 3051 to
3055. It has three roles in one process:

1. **It serves the Studio**, and the browser node runs in the page as
   today. The Studio's node menu lists the local nodes from the hub, in
   place of the fixed N1 to N4 (`host.discoveryHubUrl` already lets the
   page name another hub).
2. **It is the local discovery hub**, with the same `discovery_hub.pl` in
   hub mode and a seed holding only itself.
3. **It launches nodes**. This is the new part: an owner-local module, as
   `discovery_hub.pl` is, that starts and stops node processes. It is
   reached only through admin routes (section 8), never through `/call`.

The hub and the launcher stay separate even though they share a process:

- **The hub** is a read-only query surface, as the hub plan decided:
  discovery is a query.
- **The launcher** starts operating-system processes, so it is an admin
  surface and only for the owner on this machine.

### 3.1 Launched nodes are processes

Each launched node is a separate `swipl` process running
`Deployment/start_node.pl`, started with `process_create/3` and the `WP_*`
settings of its description (section 4). Separate processes rather than
several servers in one `swipl`, because:

- they are closer to nodes on separate machines;
- a crash takes down one node, not the web;
- the launcher sees a process exit as soon as it happens.

Ports come from a range, by default 3061 to 3099. The launcher keeps each
node's standard output and error in a log file, so the panel can show it.

### 3.2 A launched node registers as a public node does

A launched node is started with
`WP_DISCOVERY_HUBS=http://localhost:3060` and
`WP_PUBLIC_URL=http://localhost:<port>`, so its `/node_info` reports the
hub in `discovery_hubs` and its own address as `self_url`. Once the node
answers, the launcher nominates it to the hub, and the hub admits it after
the usual probe (§5.1 of the hub plan).

So starting a node and seeing it appear exercise the path a real node on
the internet takes, with no shortcut into the register. This needs no
change to the node: the settings exist, and the launcher nominates in
place of the startup announcement the hub plan still lists as open.

### 3.3 A loopback-only admission mode

The hub refuses http and loopback addresses by design. The local hub needs
to admit `http://localhost:<port>` and nothing else. The existing
`allow_unsafe_addresses(true)` also admits private and link-local
addresses, so the proposal is a narrower value: `allow_unsafe_addresses(loopback)`
admits http and loopback addresses only. The home node sets it.

`discovery_hub.pl` is owned by this repository, so this change is made
here, with tests in `tests/discovery_hub_tests.pl`.

### 3.4 Liveness

Under the hub plan, a node never reports its own liveness: the hub
probes it, every 30 seconds. The launcher is not the node, so it may say
when a process has exited, and the hub can show "down" at once instead of
at the next probe. This is a new source of status, **launcher-observed**,
next to hub-observed, and is recorded in the register as such.

## 4. The local web as a Prolog program

Rather than an admin form that fires off "start a node" commands, the
local web is **described** in Web Prolog, and the description is
**applied**:

```prolog
% local_web.pl
local_node(alpha, [port(3061), profile(actor), auth(open),
                   shared_db('alpha_db.pl'),
                   description("Family relations")]).
local_node(beta,  [port(3062), profile(isotope), auth(token)]).
```

- **Apply** compares the description with what is running, then starts,
  stops or restarts nodes until the two match, as desired-state tools do.
  A node is restarted when its options change.
- **The admin panel** is a friendlier editor for these facts. It reads
  them, offers fields for the options, and writes them back.
- **The description is a document.** It can be saved, versioned, and
  shared as one file, and it brings the same web back after a restart. In
  the Studio it opens in the Web Prolog tab like any program.
- **The network view** shows both sides: a node that is described but not
  running is drawn dashed, and a node that is running but no longer
  described fades out until Apply stops it.

This keeps the hub plan's premise: the web is a program, not a protocol
stack.

The description lives in a folder the user chooses, by default
`~/.local-prolog-web/`, together with the nodes' shared database files,
logs and the admin token. It is never in the repository.

## 5. The network view

On the local hub page, the right pane shows a network in place of the
globe.

- **The hub** is in the centre. At first it is the only node, as section 1
  says.
- **Each launched node** is placed around it, with a spoke to the hub that
  stands for its registration. A node shows its name, its port, its
  profile badge and its status in the colours the hub page already uses.
  The layout is stable: a node keeps its place as others come and go.
- **Clicking a node** offers: open its `/studio`, connect the Studio's
  terminal to it, show its log, open its settings in the admin panel, and
  stop or restart it.
- **The left pane** stays the register, as on the public hub page.

The public hub page keeps the globe. The local mode is chosen by the hub
itself: the home node sets it, and the page asks the hub which view to
show.

The graph is drawn as SVG, as SXML Studio's diagram is, and can reuse its
ELK layout if a force layout proves restless.

## 6. The admin panel

The admin panel is where the user decides a new node's settings. The first
fields:

| Field | Setting | Default |
| --- | --- | --- |
| Name | the `local_node/2` key, shown in the network | `node1`, `node2`, … |
| Port | `WP_PORT` | the next free port in the range |
| Profile | `WP_PROFILE`: ISOBASE, ISOTOPE or ACTOR | ACTOR |
| Auth | `WP_AUTH`: open or token | open |
| Description | `WP_DESCRIPTION` | empty |
| Shared database | `WP_SHARED_DB_FILE` | the node's default |

The limits (`WP_MAX_*`, `WP_TIMEOUT`, rate windows) and location come
later, behind an "Advanced" section. The panel lives in the Studio, as a
side tab or a dialog when the Studio is served by a home node, and on the
hub page beside the network.

## 7. From the Studio's shared database to a node

The Studio already keeps the browser node's shared database as a document.
In a local web, the shared database pane gains **Start a node with this
database**: it opens the admin panel with the document as the new node's
shared database. On Start, the launcher writes the document to the node's
folder and starts the node with `WP_SHARED_DB_FILE` set to it.

This sidesteps the language decision that "deploy to a node" (item 4 of the
shared database's potential additions) raises. A node's shared database
stays fixed for the node's lifetime, because each Start makes a **new**
node. Changing a running node's database is a **restart** with the new
file, which is observable as a restart and changes nothing in the language.

The round trip: write the database on the browser node, start alpha with
it, open alpha's database in the Studio, change it, and restart alpha with
the new version.

## 8. Security

A web page that starts processes on the user's machine is remote code
execution by design, so the launcher is guarded from the first slice:

- **The home node binds to loopback only** (`127.0.0.1` and `::1`), never
  to all interfaces.
- **An admin token**, generated at the first start, is printed in the
  console with a link that carries it, as Jupyter does. The admin routes
  need it; the Studio keeps it in session storage.
- **Origin and Host checks** on every admin route, against DNS rebinding:
  the Host must be `localhost` or a loopback address with the home node's
  port, and the Origin must be the home node's.
- **Launched nodes bind to loopback** too, unless the user explicitly
  chooses otherwise for a node.
- **The launcher starts only `start_node.pl`**, with settings from a fixed
  list of `WP_*` names. A description cannot name another program or
  another setting.
- **Admin routes** are `POST` routes the launcher registers, as the hub's
  `POST /discovery/nominate` is, so `/call` stays free of side effects.

## 9. Layering

Following CLAUDE.md:

- **Here:** `start_local_web.pl`, the launcher as an owner-local example
  service beside `discovery_hub.pl`, the loopback admission mode in
  `discovery_hub.pl`, the network view in `discovery-hub.html`, the
  Studio's admin panel and its "Start a node with this database", and the
  consumer tests.
- **Upstream in `swi-prolog-node`:** anything the node itself must do
  differently. Slice 1 needs nothing new there. Binding a node to loopback
  only may need a node option, if the node cannot do it today; check
  first.
- **Later, with phase 8:** Trealla, GNU Prolog and ECLiPSe nodes in the same
  network.

## 10. Further threads

Not in the first slices, but worth designing for.

1. **Lifecycle as a statechart.** Each node's lifecycle (starting, up,
   draining, down, crashed, restarting) is an SXML chart the launcher runs.
   The network's colours are that chart's configuration, clicking a node
   can show its chart lit in the Studio's diagram, and restart policies
   are transitions you can read.
2. **The browser node in the network.** It has no spoke to the hub, since
   nothing can connect to it, but it has **outgoing** edges: each query,
   remote spawn or rpc from the Studio is a connection to a local node. It
   is drawn at the edge as "you are here".
3. **Traffic.** Nodes report their node-to-node messages (spawn, send,
   rpc, monitor and down signals) to the hub, as charts report traces, and
   the network animates them along edges between nodes, which makes the
   star a web. A sequence diagram of the same events is a second view.
   This is what the node-to-node protocol of the distribution agenda moves.
4. **Chaos and labs.** With every node local, the home node can kill or
   pause a node, cut a link, or add latency or drop messages on it, so
   monitors, supervisors and timeouts can be watched at work. Ready-made
   labs: two nodes with rpc, pub/sub across three nodes, a supervisor
   reviving a node, a partition and its recovery.
5. **A name and an origin per node.** Browsers treat `*.localhost` as
   loopback. The home node as a reverse proxy gives `alpha.localhost:3060`
   for port 3061, so nodes have names, and each is a separate origin, so
   cross-origin and WebSocket origin rules behave as between real sites.
6. **Querying the network.** A goal such as
   `node_provides(N, human/1), node_status(N, up)` typed over the network
   lights the nodes that match: the hub plan's "filtering is query
   building", drawn.
7. **From local to real.** Export a local node as a Dockerfile and
   Caddyfile, from the patterns in `Deployment/`. Let the local hub
   follow n0 and show the public nodes as a faint outer ring.
8. **Settings a node describes.** A node publishes a schema of its
   settings (names, types, defaults, meanings), and the admin panel is
   generated from it, so nodes of other kinds bring their own settings.
9. **A local web with nothing to install.** Several browser nodes in Web
   Workers and a hub in another, in one tab, for classrooms and the book
   site. It needs a node-to-node transport between workers, and it
   complements the native local web rather than replacing it.

## 11. Phasing

**Slice 1 — the hub alone.** `start_local_web.pl` starts the home node on
loopback with the hub, the loopback admission mode and a seed of itself,
and serves the Studio. The hub page shows the network view with the hub as
the only node. The Studio's node menu lists the local hub's nodes. Tests:
the loopback mode admits `http://localhost:<port>` and still refuses
private addresses; the page shows the network view in local mode and the
globe otherwise.

**Slice 2 — starting a node.** The launcher, its admin routes and token,
the Origin and Host checks, and the admin panel with the fields of
section 6. Start writes a `local_node/2` fact, starts the process and
nominates it, and the node appears in the network. Stop, restart, logs,
and "down" at once when a process exits. Tests: a node started from the
panel registers and appears; a request without the token, or with another
Origin or Host, is refused; a killed process shows as down.

**Slice 3 — the description and the shared database.** The description as
a document with Apply, dashed and fading nodes, the web restored at the
next start, and "Start a node with this database" from the Studio.

**Then, in an order to decide:** the browser node and traffic (threads 2
and 3), chaos and labs (4), names per node (5), lifecycle as a statechart
(1), and the rest.

## 12. Decisions and open questions

To decide before slice 1:

1. **The home node's port** and the launched nodes' range: 3060 and 3061
   to 3099 are proposals.
2. **Is the hub's narrow public surface kept** in the local web, or may the
   home node also take queries as an ACTOR node does? The hub plan decided
   the narrow surface for n0; a local home node may not need it.
3. **Where the network view lives**: on the hub page only, or also as a
   side tab in the Studio.

To decide before slices 2 and 3:

4. **Is the description the source of truth** (section 4), with the panel
   only editing it, or does the panel start nodes directly and the
   description record them?
5. **Does the local web survive a restart**: brought back from the
   description, or empty each time?
6. **What the admin panel offers first** (section 6), and whether limits
   and location wait.
7. **Is the browser node in the network from the start** (thread 2), or
   only once traffic is drawn?
