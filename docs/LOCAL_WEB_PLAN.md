# Local Prolog Web Plan

A design for running a small Prolog Web on one machine. A native node on
`localhost` serves Web Prolog Studio, which runs on the browser node as
today, and is also the local discovery hub. From the Studio, after
writing a shared database and choosing settings in an admin panel, the
user starts new nodes on new ports. The hub page shows them as a network
of local nodes in place of the globe.

Status: **a plan, recorded 12 December 2026, from a brainstorm. Slices 1
to 9 are built** (12 and 13 December 2026, branch `claude-lw`; sections
11.1 to 11.9 say what they are and what they decided). Section 1 is the idea as proposed. Everything
after it is a proposal unless marked as decided or built, and section 12
lists the decisions still to make.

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
query, and the browser node. Section 13 goes further: the Erlang/OTP
features that would work on the local or global Prolog Web.

## 2. What already exists

Most of the parts are built or planned:

| Part | Where | State |
| --- | --- | --- |
| A discovery hub as a node, with a register queried over `/call` | [`DISCOVERY_HUB_PLAN.md`](DISCOVERY_HUB_PLAN.md), `examples/services/discovery_hub.pl`, `discovery_directory.pl` | slice 1 built |
| Self-registration by node opt-in: a node lists the hub in `discovery_hubs` in its `/node_info`, and the hub admits it after a probe | §5.1 there, `POST /discovery/nominate` | hub side built |
| Hub mode and node settings from the environment: `WP_DISCOVERY_HUB`, `WP_DISCOVERY_SEED_FILE`, `WP_DISCOVERY_HUBS`, `WP_PUBLIC_URL`, `WP_PORT`, `WP_PROFILE`, `WP_AUTH`, `WP_SHARED_DB_FILE`, `WP_DESCRIPTION` and the limits | `Deployment/start_node.pl` | built |
| A registration option for local tests and demos: `allow_unsafe_addresses(true)` accepts http and private or loopback addresses | `discovery_hub.pl` | built, but wider than loopback |
| `allow_unsafe_addresses(loopback)`, the home node, the network view and the Studio's local node menu | section 11.1 | slice 1 built |
| The launcher, its admin routes and the admin panel | section 11.2 | slice 2 built |
| The description with Save and Apply, the web restored at start, and "Start a node with this database" in the Studio | section 11.3 | slice 3 built |
| The browser node in the network, and the traffic between nodes reported to the hub and drawn as moving dots | section 11.4 | slice 4 built |
| The first start: the browser opens by itself, and a new local web has two nodes | section 11.5 | slice 5 built |
| The Studio's Network tab: the local nodes, a card per node, and its actions | sections 11.6, 11.10 | slice 6 built; the drawing replaced by a list |
| Find nodes, a query of the hub built in the Network tab, and the node menu's status, port and profile | section 11.7 | slice 7 built |
| The first lab, "Your first local Prolog Web", in the Network tab | section 11.8 | slice 8 built, then removed (section 11.10) |
| The traffic as a sequence diagram in the Network tab | sections 11.9, 11.10, 11.11 | slice 9 built; the Studio's only view of the traffic; lifelines chosen, hidden and moved |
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
   **Not taken** (decision 10 in section 12): the port already makes each
   node a separate origin, and the hub already names it.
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

### 11.1 Slice 1 as built

Run it with:

```bash
swipl Deployment/start_local_web.pl
```

and open `http://localhost:3060/studio` and
`http://localhost:3060/discovery-hub`.

- **`Deployment/start_local_web.pl`** sets the home node's defaults and
  then loads `start_node.pl`. A `WP_*` variable or a config file entry
  overrides any of them. The defaults: port 3060, `WP_PUBLIC_URL` on
  `localhost`, the RELATION profile, open auth, the IP allowlist
  `127.0.0.0/8`, hub mode with `WP_DISCOVERY_ADMIT=loopback`, and the seed
  `Deployment/discovery-seed.local.pl`, which has no facts.
- **`WP_DISCOVERY_ADMIT`** (`public` or `loopback`) is a new
  `start_node.pl` setting for hub mode. `loopback` sets
  `allow_unsafe_addresses(loopback)`.
- **`allow_unsafe_addresses(loopback)`** in `discovery_hub.pl` admits an
  http or https address only if every address it resolves to is a loopback
  address (127.0.0.0/8, `::1`, or IPv4-mapped 127). Private, link-local
  and public addresses are refused as `unsafe_address`. Other values than
  `true`, `false` and `loopback` are a domain error.
- **`hub_scope/1`** is a new relation of the hub's register. It answers
  `local` when the hub admits loopback addresses only, and `public`
  otherwise. It is how the hub page chooses its view (section 5).
- **An empty configured seed** now means the hub alone. Before, an empty
  seed file fell back to the default n0 to n4.
- **The hub page** asks the hub `hub_scope(S)`. For `local` it shows the
  network: the hub in the centre, the other nodes on a circle round it
  with a spoke each, in the hub page's status colours, and "No other
  nodes yet" when there are none. A click or Enter shows a node's details,
  as on the globe. The page is titled "Local Prolog Web", its texts speak
  of this machine, and Add your node suggests `http://localhost:3061`. For
  `public`, or with no answer, it shows the globe as before.
- **The Studio** is served at `/studio` by `Deployment/local_web_studio.pl`,
  which injects `localWebHub` into `window.WEB_PROLOG_HOST`. With
  `localWebHub` the page runs on the browser node by default, and the node
  menu lists "Local nodes": the local hub's page and the nodes the hub
  lists, each as its `/studio` page. The menu asks the hub again each time
  it opens. Open from node in the shared database pane offers the same
  nodes.
- **Tests:** `tests/discovery_hub_tests.pl` (the loopback mode, the domain
  check, `hub_scope/1` on a running hub, the empty seed),
  `tools/test-trinity-host.cjs` and `tests/wasm/studio_remote_node.cjs`
  (`localWebHub`, `localNodes()`, the local node menu), and
  `tests/wasm/local_web_browser.cjs`. That last one runs real Chrome
  against a home node and one more node, so it is run by hand, as the
  other Chrome tests are:

  ```bash
  NODE_PATH=~/eclipse-node/node_modules node tests/wasm/local_web_browser.cjs
  ```

What slice 1 decided, or left for later:

- **Port 3060**, as proposed (question 1).
- **The narrow surface is kept** (question 2): the home node runs the
  RELATION profile, as n0 does, so only the register's relations are
  callable. The Studio's own queries run on the browser node.
- **The network view is on the hub page only** for now (question 3).
- **Binding to loopback** needs the node to take a host in its port
  setting, which `swi-prolog-node` does not offer today. Until it does, the
  home node listens on all interfaces, and the IP allowlist stops other
  machines from running goals but not from fetching pages. This is an
  upstream change (section 9).
- **`/studio` on the home node** is a stopgap in this repository until
  `swi-prolog-node` serves `/studio` itself (phase 7 of the editor plan).
  Other nodes do not serve `/studio` yet, so the node menu's links to them
  need that, or another way in, before slice 2 is useful.
- **Registered ids are `host:port`**, such as `localhost:3061`, as the hub
  derives them. Names per node are thread 5.
- **The hub's liveness probe** is still every 30 seconds, so a stopped
  node shows as down only after that (section 3.4).

**Slice 2 — starting a node.** The launcher, its admin routes and token,
the Origin and Host checks, and the admin panel with the fields of
section 6. Start writes a `local_node/2` fact, starts the process and
nominates it, and the node appears in the network. Stop, restart, logs,
and "down" at once when a process exits. Tests: a node started from the
panel registers and appears; a request without the token, or with another
Origin or Host, is refused; a killed process shows as down.

### 11.2 Slice 2 as built

The home node now prints its links once it is up:

```text
Local Prolog Web
  Studio:  http://localhost:3060/studio
  Network: http://localhost:3060/discovery-hub
  Admin:   http://localhost:3060/discovery-hub?token=…
  Folder:  ~/.local-prolog-web
```

The admin link opens the hub page with the launcher's panel, "Nodes on this
machine". Without the token the panel only says where the link is.

- **The launcher** is `examples/services/local_web_launcher.pl`, an
  owner-local service beside `discovery_hub.pl`, which
  `start_local_web.pl` loads. Its folder is `WP_LOCAL_WEB_DIR` (by default
  `~/.local-prolog-web`, readable by this user only). The folder holds the
  admin token and `nodes/<name>/node.log`. The launcher's ports are
  `WP_LOCAL_WEB_PORTS` (by default 3061-3099).
- **Starting a node** writes a `local_node(Name, Options)` fact. The
  launcher then starts `swipl Deployment/start_node.pl` in the node's
  folder with the node's settings:
  - the port, `http://localhost:<port>` as its public URL, the profile, the
    description and the shared database file;
  - open auth, the `127.0.0.0/8` allowlist, the hub in `discovery_hubs`,
    and `WP_LOCAL_WEB_HUB`.

  Every other setting `start_node.pl` reads is passed empty, and so unset,
  WP_CONFIG included, so nothing of the home node's own configuration
  reaches the node. Once the node answers `/healthz`, the launcher
  nominates it under its name (`nominate/3` with `id(Name)`, a new
  owner-only option). The hub probes it and lists it as it would any node
  that opts in.
- **The panel** offers Name, Port, Profile (ISOBASE, ISOTOPE or ACTOR),
  Description and Shared database (a `.pl` file on this machine). The name
  and port default to the next free ones. Each node has a row with its
  state, and buttons for Studio, Log, Stop or Start, Restart and Remove.
  The node's details in the network offer the same.
  - Stop sends SIGTERM, so the node drains, and kills the process ten
    seconds later if it is still there.
  - Remove stops the node and takes it out of the register; its folder and
    log stay.
  - Stopping the home node stops its nodes.
- **"Down" at once.** The launcher waits on each process. When one exits it
  tells the hub (`node_exited/1`), which stamps `exited_at` in the
  register. The directory shows the node as down from then until a probe
  finds it again. This is the launcher-observed status of section 3.4, a
  relation `node_exited_at/2`. When a node comes back, the launcher asks
  the hub for a probe at once (`probe_node/1`).
- **The admin routes** are `POST /local-web/admin/<action>`: status,
  create, start, stop, restart, remove and log. Each request must:
  - name the home node's port with `localhost`, `127.0.0.1` or `::1` in
    its Host;
  - come from the home node's Origin;
  - carry JSON;
  - carry the token in `X-Local-Web-Token`.

  Otherwise the route answers 403, 405 or 415. The token is made on the
  first start and kept in the folder. The page keeps it in session
  storage and takes it out of the address bar.
- **The launched nodes serve the Studio**, as the home node does:
  `start_node.pl` adds `/studio` when `WP_LOCAL_WEB_HUB` is set, which
  the launcher sets. A node started by hand gets it the same way. On the home node the Studio
  runs on the browser node; on a launched node, on that node. Both list
  the local hub's nodes in the node menu.
- **The register for the other nodes' pages.** A launched node's Studio
  reads the hub's register from another origin. In production the edge
  proxy allows that for n0. Locally the home node adds
  `Access-Control-Allow-Origin` to GET `/call` for loopback origins, and
  for no other origin.
- **`start_node.pl`** gains a multifile `node_started_hook/1`, run once
  the node listens. The launcher uses it to print its links.
- **Tests:**
  - `tests/local_web_launcher_tests.pl`, in the DISCOVERY tier: the admin
    checks, a launched node's settings, and what a request may say.
  - `tests/discovery_hub_tests.pl`: a named nomination, a refused name,
    and an observed exit that is down at once and up after a probe.
  - `tests/wasm/local_web_browser.cjs`: start a node from the panel, and
    see it appear and open its Studio. Kill it (down in the register at
    once), start it again, read its log, check the refusals, and remove
    it.

What slice 2 decided, or left for later:

- **Auth is open** for launched nodes. The panel has no Auth field yet: a
  private node needs a tokens file and a way to give the user its token.
- **Limits and location wait** (question 6), as section 6 proposed.
- **The panel lives on the hub page**, beside the network, where the
  admin link opens. A panel in the Studio is still to come, with
  "Start a node with this database" (slice 3).
- **The description is in memory** in this slice: the `local_node/2`
  facts are lost when the home node stops, and so are its nodes. Writing
  and restoring them is slice 3 (questions 4 and 5).
- **A starting node is not in the network** until the hub lists it; the
  panel's row says "starting…". Dashed nodes are slice 3.
- **Launched nodes listen on every interface**, as the home node does,
  until `swi-prolog-node` can bind to loopback (section 11.1). Their
  allowlist is `127.0.0.0/8`.

**Slice 3 — the description and the shared database.** The description as
a document with Apply, dashed and fading nodes, the web restored at the
next start, and "Start a node with this database" from the Studio.

### 11.3 Slice 3 as built

- **The description is a file**, `local_web.pl` in the launcher's folder,
  with one `local_node(Name, Options)` fact per node. The options are
  `port(Port)` (required), `profile(Profile)`, `description(Text)` and
  `shared_db(File)`; a relative file is in the folder. The first start
  writes a file with only a comment that says so. The launcher reads it
  with `read_term/3`, so it is data and is never consulted.
- **It is the source of truth** (question 4). The panel's Start a node
  appends a fact and Remove deletes one. Both edit the text, keeping
  comments and layout as written: a comment after a fact's full stop, on
  the same line, goes with the fact. Both then apply the change for that
  one node. Stop, Start and Restart on a row act on the process only,
  so a stopped node stays described.
- **The hub page edits it as text**, in "The description" under the
  panel, with Save, Save and apply, and Read it again. Save refuses a
  description with errors, and lists them by line: a bad name, a port
  outside the range or used twice, an unknown option, a bad profile or
  description, a missing shared database file, or a syntax error. A fact
  with an error is left out when the home node reads the file at start;
  the console names it.
- **Apply** compares the description with what runs, then stops each
  running node that is not described, starts each described node that
  does not run, and restarts each that runs with other options
  (`apply_plan/3`). Above the rows, a bar says what Apply would do
  whenever the two differ, with an Apply button. Since Stop leaves a node
  described, Apply starts a stopped node again: the description wins.
- **The web is restored** (question 5): once the home node is up, it reads
  the description and applies it. Stopping the home node stops its nodes,
  as in slice 2.
- **The network shows both sides.** A described node that does not run is
  drawn dashed, with a dashed spoke, from the moment it is described,
  before the hub lists it. A node that runs but is no longer described is
  drawn faded until it stops; once it has stopped it leaves the hub's
  register. The panel's rows are marked the same way, with a note for a
  node Apply would restart or stop.
- **Start a node with this database** is a button in the browser node's
  shared database pane. It appears only on the home node's Studio opened
  with the admin token: the panel links to `/studio?token=…`, and the
  Studio, like the hub page, keeps the token for that tab and takes it
  out of the address bar. The button opens a dialog. The dialog starts a
  new node (name, port, profile, description), or restarts a described
  node with the document. The launcher writes the document to
  `nodes/<name>/shared_db.pl` (at most 256 KB) and sets the node's
  `shared_db` to it. The round trip of section 7 is: Open in the pane
  offers a node's shared database, then this dialog restarts that node
  with the edited version.
- **New admin actions:** `description`, `save {text}`, `apply`, and
  `update_db {name, text}`; `create` also takes `shared_db_text`. `status`
  now marks each node `described`, `running` and `changed`, and lists the
  pending actions.

Left for later: the description does not open in the Studio's Web Prolog
tab yet (section 4 proposes it), since saving there would need the
launcher's checks; auth, limits and location still wait (question 6).

### 11.4 Slice 4 as built

The browser node and traffic (threads 2 and 3), on branch `claude-lw`.

**Who reports what.** The node that sends or receives a message notes it,
and reports it to the hub. Each message is reported once, by the node
that sees it:

- **Between two native nodes** the sender notes its rpc, remote spawn,
  send and other remote commands, and the replies that come back to it
  (the answer to an rpc, `spawn_reply`, messages and `down` from the
  remote node). The receiving node notes none of these.
- **The browser node** reports nothing: a page cannot reach the hub's
  report endpoint with a secret, and the browser runtime belongs
  upstream. The native node it talks to reports instead: a WebSocket
  from a page of another origin (its remote spawn, send and commands, and
  what goes back to it), and `/call` or `/toplevel_call` from such a page
  (its rpc and the answer). The browser node is `browser:<origin>`, so
  each page origin is its own browser node; the home node's Studio is
  `browser:http://localhost:3060`.
- **A node's own pages are not traffic:** its own Studio talking to it is
  a client and its server, not two nodes. A page counts as another node
  only when its origin is not the node's own (by URL, or a loopback name
  on the same port).

**How a node notes it, with no change upstream.**
`Deployment/local_web_traffic.pl` wraps a few predicates of the native
pack with `library(prolog_wrap)`: the remote spawn, send, command and
reply handling of `distribution`, the answer reading of `rpc`, the
WebSocket open, dispatch and relay of `node_ws`, and the `/call` and
`/toplevel_call` controllers of `node`. Each wrapper notes the event in
`ignore(catch(...))` and then calls the wrapped predicate, so it changes
no answer and no error. The wrapping is installed only when
`WP_LOCAL_WEB_HUB` is set, that is on the home node and on the nodes it
launches; a public node loads nothing of it. A missing predicate is
warned about and skipped. This leans on internal predicates of the
pinned pack, so a pack update may move them: the Chrome test catches
that. The clean form is an upstream hook in `distribution`, `rpc` and
`node_ws` that reports each message, as charts report traces; that hook
belongs to swi-prolog-node and would make this file a subscriber.

**How a node reports it.** A reporter thread collects events (at most 400
waiting, the rest counted as dropped) and, every quarter second, posts
them to `<hub>/local-web/traffic` with a token the launcher gave that
node (`WP_LOCAL_WEB_REPORT_TOKEN`, 16 random bytes per name). The home
node adds its own events directly. The hub keeps the latest 2000, and
the hub page reads them with `GET /local-web/traffic?after=N`. Both
directions are for this machine only: a request must name a loopback
host and come from a loopback address, and a report must carry its
node's token. An event is `{from, to, kind, dir, t}`: two endpoints, the
message's kind (`rpc`, `spawn`, `send`, `answer`, `down`, ...), `req` or
`rep`, and the time in milliseconds (to the microsecond since §11.10).

**What a launched node also gets.** The browser node's remote spawn opens
a WebSocket from its page's origin, which a node refuses by default
unless it is the node's own. The browser node runs in the home node's
Studio and in each node's own Studio, so the launcher sets
`WP_WS_ALLOWED_ORIGINS` to the loopback origins (`localhost` and
`127.0.0.1`) of the home node and of every port in `WP_LOCAL_WEB_PORTS`,
and only those. The node matches origins exactly, so each is listed, and
a node added later is let in without restarting the others. (Slices 1
to 8 listed only the home node's origins: a spawn on another node from
a node's own Studio was refused with 403, which the browser node
reported only as `<js>(N,'Error')`.) `GET /call` answers a
loopback origin with CORS headers, as slice 3 began.

**The hub page.**

- **The browser node** is drawn in a centred row along the bottom (one
  per page origin), as a small screen with no spoke, while a Studio of that origin is open or has talked in the
  last two minutes. The home node's Studio says it is open over a
  `BroadcastChannel` (`local-web-presence.js`), every four seconds and on
  request, and that it has gone when its tab closes. Other origins
  appear when their pages talk. A browser node that is open and silent is
  drawn faint.
- **A link** joins two nodes that talked in the last 30 seconds, dashed
  and violet: a node and another node, or the browser node and a node.
  The hub and a node already have their spoke.
- **Dots** move along the link: violet for a request, green for a reply,
  one dot per pair and direction in each poll (with "×n" when several
  messages went the same way), staggered by the events' times. A count
  under the network says how many messages went in the last ten seconds.
  Clicking the browser node says what it is and links to the Studio.

**Also fixed.** Every page and node on this machine asks the hub as one
anonymous client at 127.0.0.1, so the home node's public-node limits
(120 calls a minute, 3 at a time) left the pages' register stale once a
few pages were open; this was the occasional failure in the slice 3
test. The home node now allows 6000 calls a minute and 16 at a time.

**Tests.** `tests/local_web_launcher_tests.pl` adds a `local_web_traffic`
unit (endpoints, a node's own pages, one event per message, the store
keeping the latest, report checks, loopback only) and checks the two new
settings of a launched node. The Chrome test adds: Apply restarts a node
whose options changed; a home Studio puts the browser node in the
network; the browser node's rpc to a node is reported by that node with
its answer, and drawn as a link; its remote spawn and send are reported
and dots move both ways; a node's rpc and remote spawn on another node
are reported by the sender, and the two get a link; a node's own Studio
is not traffic.

Left for later: the sequence diagram of the same events (thread 3's
second view, and `seq_trace` labels, §13.7); monitor and link signals
other than `down`; traffic between nodes on other machines.

### 11.5 Slice 5 as built

The first two minutes, on branch `claude-lw`. Trying slices 1 to 4 by
hand showed too many steps before anything happens: a link with a token
to copy from the console, a form to fill in, and an empty network. This
slice cuts the start to one command.

- **The browser opens by itself.** Once up, the home node opens the admin
  link (the hub page with the token) in the browser, as `jupyter
  notebook` and Livebook do, through SWI-Prolog's `www_open_url/1`. The
  console still prints the link, for opening it again. The page takes
  the token out of the address bar, as before, so the protection of
  section 8 is unchanged. `WP_LOCAL_WEB_OPEN=yes` or `no` decides; by
  default the browser opens only when the console is a terminal, so a
  home node started by a script or a test opens nothing.
- **A new local web has two nodes.** On the first start, when the folder
  has no `local_web.pl`, the home node writes one that describes two
  ACTOR nodes, `alpha` and `beta`, on the first two free ports, and
  starts them. They are ordinary facts, with a comment saying how to
  take them away (Remove on the hub page, or delete the lines and Save
  and apply). A folder that already has a description, even an empty
  one, is left as it is.

The network's layout was also tidied: the key is top right, the message
count top left, the spokes are shorter, a node's circle shows its port
rather than its profile (the profile stays in the register and the info
box), and on a stage much wider than tall the ring stretches sideways so
nodes sit beside the hub.

The browser opens the hub page rather than the Studio: until the network
is in the Studio (idea 3 below), the hub page is where the web is seen
and changed, and it links to the Studio with the token.

**Tests.** The unit tests check that the first start describes alpha and
beta as ACTOR nodes, that a second start leaves the file alone, and that
`WP_LOCAL_WEB_OPEN` decides. The Chrome test starts its usual home node
from an empty description, and ends by starting one in a new folder: it
describes and starts alpha and beta, which come up in the network, and
opens no browser.

**Next, from the same review of the first two minutes:**

1. **Everything in the Studio**: the network as a Studio pane beside the
   terminal (question 3), and **New node** in the Studio's node menu,
   one click with the next free name and port. Today's form stays for
   choosing.
2. **Names instead of ports**: thread 5's `alpha.localhost:3060`, so a
   goal reads `node('http://alpha.localhost:3060')`; until then, picking
   a node in the node menu inserts its address. Dropped after slice 7:
   ports stay (decision 10 in section 12).
3. **A first lab**: a Studio tutorial section, "Your first local Prolog
   Web", with runnable goals (an rpc to alpha, a spawn on beta, alpha
   talking to beta) and what to watch in the network; the first of
   thread 4's labs.

### 11.6 Slice 6 as built

The discovery information in the Studio (item 1 of the next steps above),
on branch `claude-lw`.

- **One network, two pages.** The network drawing and its traffic moved
  out of the hub page into `web/vendor/studio/js/local-web-network.js`,
  which the hub page and the Studio both use. A page gives it the
  elements, the rows the hub lists (and, with the token, the launcher's),
  and what a click does; it lays them out, draws them, asks the home node
  for the traffic and moves the dots. It brings its own styles, in the
  page's colour variables, since the Studio's stylesheet folder holds only
  the copies from SXML Studio and `wp-studio.css`.
- **A Network tab** in the Studio's side panel, before the Logger, on a
  page whose node belongs to a local Prolog Web: the home node's Studio
  and the Studios of the nodes it launched. It asks the hub with the same
  queries as the hub page (`node_directory_row/10`, `node_provides/2`),
  every three seconds while shown. On the home node it draws the browser
  node too: the Studio is it.
- **A card per node**, on a click: its status, address, profile, auth,
  implementation, description and what it provides. Its actions:
  - **Insert address** puts `'http://localhost:3061'` at the terminal's
    cursor, for `rpc/2` or a `node/1` option.
  - **Shared database** opens the node's shared database in the shared
    database pane (on the browser node), as Open from node does.
  - **Studio** opens the node's Studio.
  - With the admin token: **Stop** or **Start**, **Restart** and **Log**,
    and **New node** above the network, which starts a node with the next
    free name and port and the ACTOR profile.
- **For the node's side:** a launched node's root, where it serves its
  shared database, and the home node's `/local-web/traffic` now answer
  loopback origins with CORS headers, as `/call` did; and the home node
  no longer reports pages that ask it, the hub, as traffic: that is
  discovery, and a launched node's Studio asks every few seconds.

**Tests.** The Chrome test adds: the tab draws the local web and the
browser node; a card says what the hub knows and inserts the address at
the cursor (the goal then runs); it opens the node's shared database; with
the token it shows the log, stops and starts a node, and New node asks the
launcher; a launched node's Studio has the tab, and its asking the hub is
not traffic. The hub page's own checks run unchanged on the shared script.

Left for slice 7: query building from the tab (filters that write
`rpc(Hub, ...)` goals into the terminal, and light the nodes that match),
and the node menu's status, port and New node.

Since then, nodes shrink with the network's width (full size from 640
pixels, to at most 55 %), a network much taller than wide stretches its
ring upwards, and the address under each node is gone: the port is in the
ring, and the address in the card and the node's accessible name.

### 11.7 Slice 7 as built

Discovery as a query, shown in the Studio, and a richer node menu (the
two items slice 6 left), on branch `claude-lw`.

- **Find nodes**, below the network in the Network tab. Three filters,
  Profile (ISOBASE or more, ISOTOPE or more, ACTOR), Status (up, down) and
  Provides (a predicate such as `human/1`, suggested from what the nodes
  provide, or a service name), build a conjunction of the hub's own
  relations, as the hub page's filters do: `node_profile_at_least/2`,
  `node_status/2`, `node_provides/2` or `node_service/2`. The tab shows
  the goal it will run:

  ```prolog
  ?- rpc('http://localhost:3060',
         (node_profile_at_least(Id, actor), node_provides(Id, 'human/1'),
          node_url(Id, Url))).
  ```

  The tab asks the hub the conjunction itself as the filters change, says
  how many nodes match and which, and lights them in the network while the
  others fade.
- **Run in terminal** runs that goal in the terminal on the browser node,
  at once when the terminal is ready, or leaves it on the command line
  when it is busy. The answers are ordinary bindings of `Id` and `Url`, so
  the user can go on from them: discovery is a query, and the tab only
  writes it.
- **The node menu**, on a local Prolog Web: each local node shows a status
  dot, its port and its profile (`alpha  :3061 · ACTOR`), and its
  accessible name says the same. Below the nodes, **Show the network**
  opens the Network tab, and with the admin token **New node** starts a
  node with the next free name and port, and **Start a node with this
  database…** opens the shared database pane's dialog. `WPStudio.node.links()`
  gives each local node its status, profile and port for this.

- **A node calling itself pulses.** An `rpc/2` to a node's own address,
  as from that node's own Studio, used to be dropped, since the network
  has no line from a node to itself, so nothing showed. The node now
  reports it with itself at both ends, and the network draws a ring that
  widens from the node and fades: violet for the call, green for the
  answer just after.

- **The browser node in a launched node's own Studio.** alpha's Studio
  switched to SWI-WASM (`/studio?node=swi-wasm`, from the node menu) is a
  browser node too, but its calls to alpha come from alpha's own origin,
  so they were taken for alpha's own pages and left out, and no browser
  node was drawn. A browser sends no Origin to its own origin, so alpha
  now knows such an rpc by its Referer (its `/studio` with `node=swi-wasm`)
  and the browser node's remote actors by their WebSocket subprotocol,
  `web-prolog-sync-v1`, which the Studio's own terminal on alpha does not
  ask for; the terminal is still left out. A Studio on the browser node
  draws its own browser node whichever node served it, and every browser
  in the network is labelled a browser node, with the node that served
  its page.
- **Links bend around nodes.** A talk link that would pass through
  another node, as the browser node's to alpha does in the narrow Studio
  panel, is bent to the side just enough to clear it, and the dots follow
  the curve.

**Tests.** The Chrome test adds four checks: a node calling itself is
reported and pulses (with the unit test changed to match); the browser
node in alpha's own Studio is drawn, and its rpc to alpha is reported (a
unit test covers the Referer, the subprotocol and the terminal left out);
Find nodes builds the goal
above, lights alpha and fades the hub, runs the goal in the terminal
(`Id = alpha`), says when no node matches, and Clear brings the network
back; and the node menu shows alpha's port and profile, has the
launcher's items with the token, and opens the Network tab. The earlier
menu checks read a node's name from its item. The unit test of
`WPStudio.node.links()` checks the status, profile and port.

### 11.8 Slice 8 as built

A first lab (item 3 of the next steps in section 11.5), on branch
`claude-lw`.

- **Where.** The tutorial pages run their goals through the
  demonstrator portal, and the Studio opens them in a tab of their own,
  where nothing can run them. So the lab lives in the Network tab, as
  "First lab", between the network and Find nodes: one step at a time,
  so the network stays in view while a step runs. It is open the first
  time, and afterwards as the user left it
  (`components/local-lab.js`).
- **A step** says what it shows, gives a goal with this machine's
  addresses, runs it in the terminal with **Run in terminal** (as Find
  nodes does), and says what to watch in the network. **Back** and
  **Next** move between the seven steps:
  1. Ask a node: `rpc(Alpha, X is 6*7)`: a dot to alpha and back.
  2. Send a program with the call: `src_list` clauses that alpha uses
     for that call only.
  3. Ask the hub which nodes are up: no dots, since asking the hub is
     discovery.
  4. Spawn an actor on beta, with its code in `src_text`, and ping it.
  5. One node asks another: `rpc(Alpha, rpc(Beta, X = hello))`: alpha
     and beta talk directly, and their link appears.
  6. A node calls itself: the pulse.
  7. When a node goes away: stop beta (from its card with the token, or
     on the hub page), ask it again, and see the error.
- **Which nodes.** Two ACTOR nodes that are up: alpha and beta when they
  are, otherwise the first two by port. Once picked they are kept while
  the hub lists them, up or not, since step 7 stops one. With fewer the
  lab says how to get them, and on a Studio that does not run on the
  browser node it says where the lab runs.
- **Seen on the way:** a call to a node that is gone reaches the browser
  node's terminal as `<js>(41,'Error')`, the WASM runtime's error for a
  failed fetch. Step 7 says so; a clearer error belongs upstream, in
  swi-wasm-node.

**Tests.** The Chrome test checks that the lab is open with alpha's
address, that step 1 answers `X = 42`, that step 5 answers `X = hello`
and alpha reports asking the other node, and that alpha's own Studio on
alpha says the lab runs on the browser node. A headless walk through all
seven steps, with beta stopped through its card before the last, ran each
goal as the step describes.

**Then, in an order to decide:** chaos and labs (4), lifecycle as a
statechart (1), the sequence diagram, and the rest. Names per node (5)
were dropped (decision 10 in section 12).

### 11.9 Slice 9 as built

The sequence diagram of thread 3: the same traffic as the network's
dots, in order. On branch `claude-lw`.

- **Where.** The Network tab gets a switch, **Network** and **Sequence**,
  on a row of its own above the drawing; the choice is kept. The two
  views share one poll: the network script hands the events on with a
  new `onEvents` option, to `local-web-sequence.js`, which brings its own
  styles and no framework, so the hub page can use it too.
- **The drawing.** A lifeline for each endpoint that talked: the
  browser nodes first, by their page's port, then the nodes by port,
  each headed by its port and the hub's name for it. An arrow for each
  message, named by the protocol's own message (`transport_hello`,
  `spawn`, `spawned`, `send`, `browser_io_request`,
  `down`, `rpc`, `answer`, ...): requests violet and solid, replies
  green and dashed, as the dots are (by kind since §11.10), and a call to itself as a loop on
  the lifeline. A run of the same message within 60 ms is one arrow
  with a count (until §11.10), a pause of more than 200 ms is shown with its length,
  and an arrow thickens when hovered, along a band wide enough to find. The view is redrawn
  only when it changes, so the tab's refresh of the hub's rows every 3 s
  leaves a tooltip be.
- **What a message carries.** An arrow's tooltip says it in Prolog,
  as the node reported it:
  `spawn(ping(3, pid@:3061))`, `pid@:3061 ! ping(pid@:3063)`,
  `spawned(pid@:3063)`, `output("Ping received pong.")`,
  `rpc(A=hello)`, `success([v(hello)], false)`, `down(pid@:3061, …,
  true)`. A pid is written with its node's port (`pid@browser` for an
  actor of the browser node), a pid a node knows by its own number
  too, and the text is cut at 160 characters. So each event now has a
  `what`, made where the node observes the message
  (`message_summary/3` in `local_web_traffic.pl`); slice 4 reported no
  content, a choice made only to keep the reports small. The traffic is
  read by this machine's pages only, which can already run goals on
  these nodes. The answer to the browser node's own rpc has none: the
  node writes it straight to the HTTP reply, where the observer does
  not see it. A node's reply to a browser page's spawn,
  `spawn_reply(Id, spawned(Pid))` on the wire, is named by what it says,
  `spawned`, as the reply between nodes already is.
- **Order.** Each node posts its events every quarter second, so a
  later batch can hold earlier events: they are kept sorted by time,
  the last 500. The view follows the newest unless the reader has
  scrolled back; **Clear** starts afresh.
- **Hiding.** Two toggles beside the view switch, **Handshake** and
  **I/O**, show or hide two groups of messages, to leave the protocol's
  own picture: the handshake a browser node makes with each node it
  first talks to (`transport_hello`, `transport_welcome`), and terminal
  I/O (`browser_io_request`, `browser_io_reply`, `io_request`,
  `io_reply`, `output`, `prompt`, `toplevel_respond`, `responded`). A
  hidden message is still recorded but not drawn, not counted in a
  pause, and gives no endpoint a lifeline; the choice is kept with the
  view (`wps.networkSeqHidden`). Hiding I/O changes only the drawing:
  a remote actor's output still goes to the spawner's terminal. Turning
  that channel off would be a language decision, such as a spawn
  option that sends an actor's output elsewhere; the handshake would
  stay either way, since spawning, `down` and messages to browser pids
  need the connection it opens.
- **Seen on the way:** in ping-pong each node relays two `down`
  messages to the browser node for the one actor it monitors, and the
  program receives one (the mailbox is empty afterwards). The browser
  node does not pass `monitor(true)` on with the `spawn` command: it
  sends a `monitor` command of its own after `spawned`, with the pid as
  the reference, as `monitor(true)` does elsewhere; that monitor's down
  is `down(pid@:3061, pid@:3061, true)`, the one the program receives.
  The other, `down(pid@:3061, 5738378503, true)`, is the node's own:
  every actor spawned over a WebSocket is monitored for its connection
  with a fresh reference (`monitor_target`, `monitor_ref` in
  `node_ws.pl`), so the connection learns of its end, and the browser
  node drops it when no monitor of the program's has that reference.
  (The slice's commit message had the two the other way round.)
  Because the monitor follows the spawn instead of being part of it, an
  actor that ends before the `monitor` command arrives is never
  reported: from the browser node, `spawn(true, Pid, [node(N),
  monitor(true)])` and then waiting for its down timed out 20 times in
  20, while an actor living 0.5 s was reported 10 times in 10. A native
  node, remote or local, and the browser node spawning locally, got
  `down(Pid, _, true)` 20 times in 20. That deviated from the language's
  semantics, and swi-wasm-node fixes it in the browser, with no change to
  the node (pinned here since 13 December 2026). `561afc6`: a `down` that
  matches none of the browser's monitors ends the actor for the browser
  node; monitors still waiting on it are told, with the reason, and a
  monitor placed later is answered at once (the spawn's own with the
  reason, any other with `no_process`, as for a local actor). `cd3b88e`:
  the spawn's own monitor sends no `monitor` command at all, since the
  node's own `down` serves it; it is in place however soon the actor
  ends, and it gets the node's reason. The same probe now gets
  `down(Pid, Pid, true)` 20 times in 20, an actor spawned with
  `monitor(true)` and killed reports `kill`, and in ping-pong each actor
  shows `spawn`, `spawned` and one `down`, with no `monitor` arrow.
  An explicit `monitor/2` of an actor killed with `exit(P, kill)` got the
  reason `true` as well, since the node's browser-monitor hook looked up
  `exit_reason/2` under the global pid while the reason is kept under the
  local one; swi-prolog-node `3c7b02b` (pinned here with swi-wasm-node
  `4de94ef`) gives it the reason a native monitor gets. The same lookup in
  `node_session.pl`'s hook remains: an ISOTOPE session that ends by itself
  reports `true`.

**Tests.** The Chrome test switches to Sequence after the lab's step 5
and checks the arrows for alpha's `rpc` to the other node and its
`answer`, in that order, their tooltips (`rpc(A=hello)` and
`success([v(hello)], false)`), the lifelines' headings with the browser node
first, that Clear empties the view, and that the choice is kept. A
spawn on gamma, which that page's browser node has not talked to over
its WebSocket before, draws the handshake and the output's I/O; the
toggles hide each group, leave `spawn`, `spawned`, `down` and `rpc`,
and keep the choice through a reload. A headless run of ping-pong from
the home Studio drew each round, with its 0.3 s pauses.

**Then:** chaos and labs (4), lifecycle as a statechart (1), the
sequence view on the hub page, and the rest. Wished for: lifelines for
actors, not only nodes, so that traffic between actors on one node can
be drawn too. That needs a node to report its internal sends, spawns
and downs (the upstream reporting hook of §11.4 for native nodes; the
browser node's coordinator already routes all of its own), actors as
lifelines grouped under their node, and a choice of what to trace,
such as what one query spawns, much as Erlang's `seq_trace` (§13.7).

### 11.10 The Studio's network drawing and the lab removed

On 13 December 2026, on branch `claude-lw`, the Studio's Network tab lost
its drawing of the network and the first lab (§11.8). The sequence
diagram had shown more of what the nodes say to each other, and had
already found protocol faults the dots never showed; the drawing and the
lab added much to the tab, and to its code, for little use. The hub page
keeps its drawing (`local-web-network.js`), with its dots.

- **The nodes as a list.** A row per node the hub lists, and with the
  token per node the launcher knows: a status dot in the hub page's
  colours (dashed for a described node that does not run, faded for one
  that runs but is no longer described), the port, the name, the
  profile and the status. The hub comes first, then the nodes by port.
  Choosing a row shows the same card as before, with the same actions.
  The browser node is no longer listed: its card had no actions, and it
  has its lifeline in the diagram.
- **Find nodes** marks the rows it matches and fades the others, as it
  lit the drawing's nodes.
- **One view.** The list sits above the sequence diagram, which is always
  shown, with its toggles and Clear; the switch and `wps.networkView` are
  gone. The diagram asks the home node for the traffic itself, every half
  second while the tab is shown, with the same rule for the first answer
  (the last half minute only); `local-web-network.js` no longer loads in
  the Studio. Its outer lifelines are three quarters of the width apart,
  centred, rather than each lifeline in the middle of an equal share,
  which left two nodes only half the width apart; with five or more
  lifelines the equal shares are wider and still apply. An arrow's label
  is what the message carries, as the node reported it
  (`spawned(pid@:3098)`, `pid@:3098 ! pong`, `output("Ping finished.")`),
  shortened with an ellipsis to the arrow's length; the tooltip keeps all
  of it. A message with nothing to say is labelled with its kind.
- **What an arrow is.** The line's style says what the message is, by
  its kind, not by which side sends it, which was the `req`/`rep` the
  nodes report (whether it travels from the side that opened the
  connection or back over it). That made output and `down` look like
  replies, and a browser's `browser_io_reply` look like a request. Now a
  request that starts something (`spawn`, `send`, `rpc`, `exit`,
  `browser_io_request`, `transport_hello`, ...) is violet and solid, a
  reply to an earlier one (`spawned`, `answer`, `success`, `failure`,
  `browser_io_reply`, `transport_welcome`, `responded`, ...) green and
  dashed, and a notice that answers nothing (`down`, `output`, `halted`)
  blue and dotted; an unknown kind is a request. Colour and line say the
  same, so the diagram reads without colour, as UML's solid call and
  dashed return do; a key below the diagram names the three. The hub
  page's dots keep the reported direction. Output reaches a browser node
  as a `browser_io_request`, which its `browser_io_reply` acknowledges,
  so there it is a request.
- **Even rows.** Every arrow has a row of the same height, 29 pixels. A
  pause of more than 200 ms no longer takes a row of its own, which had
  spread the arrows unevenly: its dotted line runs midway between the
  arrow before it and the next arrow's label, and its length stands in
  the margin left of the lifelines.
- **Every message its own arrow, in the order it happened.** A run of
  the same message within 60 ms was one arrow with a count, "×2". In a
  ping-pong without pauses that joined two rounds' pings, because the
  pong between them had come out after them: times were whole
  milliseconds, so within one the order was that in which the nodes'
  reports reached the home node. Now each node notes the time in
  milliseconds to the microsecond (`local_web_traffic.pl`; the launcher
  takes any number), and the diagram merges nothing. The nodes of a
  local web share one clock, and a message is noted before it is sent
  and its reply after it arrived, so the times order cause before
  effect. Three runs of a ping-pong without pauses between alpha and
  beta drew ping and pong in turn throughout.

**Tests.** The Chrome test checks the list's rows, the cards and their
actions through the rows, the marks of Find nodes, an `rpc/2` from the
terminal to alpha that asks gamma in place of the lab's step, and the
lifeline of the browser node in alpha's own Studio in place of its
drawing.

### 11.11 Lifelines chosen, hidden and moved

Built 13 December 2026, after a look at Erlang's sequence-chart tool, et
(the Event Tracer; §13.7), whose viewer lets the reader choose, exclude
and move its lifelines ("actors").

- **Choosing.** A lifeline's heading is a button. Clicking it chooses the
  lifeline: its heading is tinted and its line drawn solid, and while any
  lifelines are chosen only the messages to or from a chosen one are
  drawn, with "Only messages to or from …" at the end of the key. A
  chosen lifeline keeps its place when nothing is left on it, so that it
  can be unchosen. et's left click does the same.
- **Hiding.** A heading's × (shown on hover or focus) hides the lifeline
  and every message to or from it; et's right click does this. The key's
  line lists the hidden lifelines as buttons that show each again.
- **Moving.** Dragging a heading moves its lifeline; a bar shows where it
  will go. From the keyboard, Alt+Left and Alt+Right move the focused
  heading, and Delete hides it. A lifeline that appears later goes after
  those the reader has placed.
- **Show all lifelines**, on the key's line, undoes all three.

The choices last as long as the page and are not stored, since a web's
ports change from one start to the next; the choice of the Handshake and
I/O groups is still stored. et's "UNKNOWN" lifeline for actors beyond a
maximum, its detail-level slider and its colouring by who is involved
were left out: the groups and the arrows' kinds already do that work.

**Tests.** The Chrome test chooses alpha and checks that only alpha's
messages are left, hides gamma with its × and shows it again from the
key's line, drags gamma's heading to the left edge (which must not choose
it), moves it with Alt+Right, and puts all back with Show all lifelines.

### 11.12 A lifeline per actor

Built 14 December 2026, on the node events of NODE_EVENTS_PROPOSAL.md:
swi-prolog-node publishes what its actors do as `web_prolog(Event)` with
library(broadcast), while a listener exists. Stage 1 is in
swi-prolog-node 816b985, pinned here with swi-wasm-node d27c3eb, which
only records the new native revision for its schema. On nodes of an
older swi-prolog-node the Actors mode says it has nothing to draw.

- **The reporter.** `Deployment/local_web_traffic.pl` listens for the
  events where `actors:node_event/1` exists, and reports each with
  `layer: actor` and `fromActor` and `toActor` as `Id@Origin`:
  - `spawn` (with the actor's `name`), `send`, `exit`, `down` (a
    monitor's notice), `exited` (the actor stopped, with its reason),
    `registered` and `undelivered`;
  - each is reported once, by the node where it happens; a send is the
    sender's, so a message between nodes is reported by its sender's
    node;
  - a message to `Name@Node` goes to that node's lifeline, since the
    sender's node does not know the pid;
  - the node's own reports gain `fromActor` or `toActor` when made in an
    actor's thread.
  The launcher accepts and keeps the new fields (`what`, `layer`,
  `fromActor`, `toActor`, `name`: strings of at most 200 characters).
- **The switch.** "Lifelines: Nodes | Actors" in the Network tab's
  toolbar, stored in `wps.networkSeqMode`. Nodes is the diagram as
  before; actor events are left out of it.
- **Actors.** A lifeline per actor, after its node's own lifeline, in
  the order the actors appear:
  - named by its registered name, else `toplevel` for a toplevel (whose
    goal is its protocol, `ptcp/3`), else its goal's functor, with its
    node below;
  - drawn from the arrow that spawns it to a cross where it stopped,
    labelled with the reason (`true`, `stop`, `kill`, …);
  - messages, exit signals and down notices go between actors, on one
    node or across nodes; a message to an actor that has stopped is
    followed by `undelivered` on the sender's lifeline;
  - what a node reports and its actors' events say too (`send`, `exit`,
    `down`) is drawn once, as the actor's, where the sender's node
    reports its actors; what no actor says (a browser page's calls, an
    rpc, the handshake) stays on the node's or the page's lifeline;
  - a remote spawn goes from the actor to the node asked, which spawns
    the actor, and the node's reply goes back to the actor that asked.
- **Folding.** Above the actors, each node's name spans its lifelines.
  Clicking it folds them into the node's lifeline, and again unfolds
  them; it is a button with `aria-expanded`, and keeps the focus.
  What a folded node's actors do among themselves is not drawn. The
  hub's actors (its registry, its probes, the toplevels that answer the
  pages' queries) start folded; a click unfolds them. Choosing, hiding
  and moving (§11.11) work on actors' lifelines too.
- **Quiet actors.** An actor that only starts and ends, sending and
  getting nothing and spawning no actor that does, is left out with its
  spawn and its end. A node's own protocol messages, named with a `$`
  (`'$call'` to a toplevel), do not count as talk. "Show N quiet actors"
  on the key's line draws them, and "Hide" leaves them out again.
  Without this, the first ping-pong in a node's Studio drew about thirty
  lifelines, most of them the hub's, and ping and pong at the edge.
- **Not the hub's actors.** The home node's reporter does not listen
  for actor events at all. The hub is a RELATION node where no page can
  spawn an actor; its actors are its own work, a toplevel for each of a
  Studio's queries about the nodes and a probe for each node, about
  three events a second with nothing else going on. That is discovery,
  not traffic, and filled the home node's store of 2000 events in about
  ten minutes, pushing out the traffic itself.
- **Terminal I/O starts at the actor.** An actor's output to a page,
  and its prompts, are relayed in the page's connection, not in the
  actor's thread, so they used to start at the node's lifeline. The
  relayed message names the actor that wrote (the `pid` of the output's
  event, the pid of `'$input_prompt'`), and the reporter gives it as
  `fromActor`; it remembers each output request's id, so the page's
  `browser_io_reply` goes back to that actor as `toActor`, and the
  page's `toplevel_respond` names it by its pid. An actor that only
  writes to a page is therefore not quiet. Output that a remote
  toplevel forwards from node to node still starts at the node: the
  receiving node does not know which of its actors it is for.
- **A long run.** The diagram keeps the latest 500 events. What an
  event it no longer keeps said of the actors (their names, which nodes
  report them, who spawned whom, who talked) is kept, so an actor keeps
  its name through a long run; above the first arrow the diagram says
  how many earlier events it no longer keeps. 12
  dining_philosophers.pl, about a thousand events, showed both: all its
  lifelines had become "pid …", and nothing said the diagram began
  midway. Checked against that run: every send the program makes was
  reported once, with the right ends (100 of each of a philosopher's six
  messages per cycle, 199 availability questions and as many answers),
  and the arrows drawn are the sends among the kept events, in order.
- **Actors of one name.** An actor's heading is its registered name,
  else its goal's functor. Actors of one name on a node are told apart:
  by the goal's first argument when it is a short atom, string or
  number and differs among them (philosopher(Kant), philosopher(Marx)),
  else by spawn order (toplevel 1, toplevel 2). An actor whose name no
  other actor there has keeps it as it is (ping, not ping(3)). Both
  reporters send the first argument as `arg` with the spawn, and the hub
  keeps it. In a narrow heading the name is shortened first, to nothing
  if need be, and only then what tells the actor apart. The heading's
  tooltip names the goal the actor runs.
- **Hidden** counts only what the reader hid (a group, a lifeline, or
  lifelines not chosen). What a folded node or a quiet actor keeps is not
  hidden; with nothing else, the diagram says "No messages between
  actors yet."

**Tests.** `tests/local_web_launcher_tests.pl` checks the reporter's
reports for each event with synthetic events, and the launcher's
fields. The events in `tests/fixtures/local_web_actor_events.json` are
what two nodes on the stage-1 branch reported, through this reporter,
for a toplevel that spawns an actor on another node and pings it, sends
to a registered actor, stops one with an exit signal and then sends to
it. `tests/wasm/local_web_sequence_actors.cjs` draws them in Chrome and
checks the two modes, the names, the lifelines' ends, the single
drawing of each message, the remote spawn, folding, and the message for
nodes that report no actors, and, in a second diagram, a node folded
first and a quiet actor shown on request. The Chrome test of the local
web checks the switch: in Actors mode the actors that talked get
lifelines, and showing the quiet actors adds the one spawned on gamma,
which only printed. Checked by hand in headless Chrome on a test web:
opening 06 ping-pong.pl in alpha's Studio and running `ping_pong.`
draws alpha, its toplevel, pong and ping, with one quiet actor (the
toplevel the Studio replaced when the example loaded).

**The browser node's own actors.** Built 14 December 2026. The browser
node runs its actors as Web Workers managed in JavaScript, not with
swi-prolog-node's `actors.pl`, so it published nothing, and a ping-pong in
the browser node drew nothing in Actors mode. Now swi-wasm-node reports
them (NODE_EVENTS_PROPOSAL.md §9), and the Studio draws them itself:

- **In the runtime.** `SwiWasmNode.listenActorEvents(listener)` returns a
  function that stops it. While a listener exists, the coordinator reports
  `spawned`, `sent`, `undelivered`, `exit_sent`, `down`, `registered` and
  `unregistered`, the native vocabulary, as JavaScript objects with the
  native argument names and a `time`; with none, each emission point costs
  one length test. Pids are as Prolog sees them, `Id@localhost` for the
  page's, `Id@'URL'` for a node's.
- **In the Studio.** `web/vendor/studio/js/local-web-actor-events.js`
  maps each event as `Deployment/local_web_traffic.pl` maps the native
  ones, and the Network tab adds it to its diagram with `add()`, while the
  Studio runs on the browser node: no round trip through the hub. The
  browser node is the endpoint `browser:<page origin>`, as the nodes
  report a page, its actors `Id@browser:<page origin>`, and a label's pid
  `pid@browser`, as the nodes shorten it. So the diagram's rules apply
  unchanged: an actor is named by its goal's functor (`toplevel` for the
  page's toplevel, whose goal is `ptcp/3`), its lifeline comes under the
  browser node's heading, which folds it, and an actor that only starts
  and ends is quiet. Once the page reports its actors, what the nodes
  report of its sends and exits (a page's remote send) is drawn once, as
  the actor's.
- **In the diagram.** The browser node's heading spans its actors and
  folds them, as a node's does; it had none, since a page had no actors.
  A folded node keeps its lifeline while its actors did anything, though
  all of it among themselves: folding the browser node's ping-pong left no
  lifeline, and so no heading to unfold it with. And switching to a mode
  with no lifelines now clears the other mode's headings, which stayed.
- **Not drawn yet.** A message from a node's actor to one of the page's:
  the node cannot name the page's actor, and the page leaves a message
  that arrives from a node to the node that sent it. A send to self, which
  a Worker delivers without the coordinator, is not reported.

**Tests.** swi-wasm-node's `tests/wasm/swi_wasm_actor_events.js` runs each
event with real Workers. Here, `tests/wasm/local_web_actor_events.cjs`
(tier WASM) checks the mapping, and `tests/wasm/local_web_browser_actors.cjs`
runs `ping_pong.` (examples/actors/06) in the home node's Studio in headless
Chrome and checks the lifelines of the toplevel, pong and ping under the
browser node, the spawns, the seven messages between ping and pong, both
ends, and that the Nodes mode draws none of it.

## 12. Decisions and open questions

Decided in slice 1 (section 11.1):

1. **The home node's port** is 3060. The launched nodes' range, 3061 to
   3099, is still a proposal.
2. **The hub's narrow public surface is kept**: the home node runs the
   RELATION profile, as n0 does.
3. **The network view lives on the hub page** for now. A side tab in the
   Studio is still possible.

To decide before slices 2 and 3:

4. **Decided in slice 3: the description is the source of truth** (section 11.3).
   The question was: is the description the source of truth (section 4), with the panel
   only editing it, or does the panel start nodes directly and the
   description record them?
5. **Decided in slice 3: the local web is brought back from the description** (section 11.3).
   The question was: does the local web survive a restart, brought back from the
   description, or empty each time?
6. **What the admin panel offers first** (section 6), and whether limits
   and location wait. Slice 2 offers name, port, profile, description and
   shared database; auth, limits and location wait (section 11.2).
7. **Decided in slice 4: the browser node is in the network while a Studio
   of it is open, or it has talked in the last two minutes** (section 11.4).
   The question was: is the browser node in the network from the start
   (thread 2), or only once traffic is drawn?

Decided after slice 7 (13 December 2026):

10. **A node is addressed by its port, not by a name.** Thread 5 proposed
    `alpha.localhost:3060`, through a reverse proxy in the home node. The
    port is enough:
    - An origin is scheme, host and port, so each node is already a
      separate origin, and the cross-origin and WebSocket origin rules
      already apply between nodes as between real sites (hence the CORS
      headers and `WP_WS_ALLOWED_ORIGINS` of slices 1 to 4).
    - The hub already names each node: `node_url(alpha, Url)` finds its
      address, and the Studio's Insert address and Find nodes write it.
    - The description fixes each node's port, so the address is stable
      across restarts.
    - A proxy would put every call and WebSocket through the home node: an
      extra hop, a single point of failure, and two addresses per node for
      the traffic reporting and the CORS rules to know.

    What names would have given is a cookie jar per node: cookies are
    scoped by host, not by port, so the nodes on `localhost` share one.
    Each node signs its anonymous visitor cookie, `wp_visitor`, with its
    own secret and port, so it rejects the cookie another node set and
    issues a new one in its place. Tried with alpha and beta: a call to
    beta between alpha's first and next answers replaced alpha's cookie,
    and alpha issued yet another, but its next answer was still right,
    since a node never resumes another visitor's query and computes the
    next answers again instead. So the shared jar costs recomputation and
    an anonymous identity that keeps changing, not wrong answers. If it
    matters later, the fix is upstream in swi-prolog-node
    (`node_http_identity.pl`): a cookie name that includes the port on
    plain http. Resolving `alpha.localhost` was no obstacle either: on
    macOS it reaches loopback from SWI-Prolog's `http_open`, curl and
    Python as well as from browsers.

Language decisions raised by section 13, for the spec or `DEVIATIONS.md`
rather than this plan:

8. **Two generations of a shared database** (§13.4), as an alternative to
   restarting a node to change its database.
9. **Node monitoring, groups across nodes and multicall** (§13.1–13.3):
   whether they become built-ins of the language, or stay services a hub
   or node offers.

---

## 13. Features from Erlang/OTP

Recorded 12 December 2026. The Erlang facts are from general knowledge
of Erlang/OTP and Elixir, not checked against their documentation; check
them before building on them.

Web Prolog already has many of Erlang's features: `spawn` with link and
monitor options, `monitor/2`, `exit/2`, `register/2` and `whereis/2`,
`Name@Node` services (Erlang's `{Name, Node}`), generic servers with
`server_upgrade/2` (a small `code_change`), supervisors, statecharts (the
counterpart of `gen_statem`), output sent back to whoever started an actor
(group leaders), and the Studio's terminal on a remote node (`erl -remsh`).
The features below go beyond those. Each says what Erlang does, what it
would be on the Prolog Web, locally and globally, and whether it is a
language decision.

### 13.1 Monitoring a node

**Erlang.** `monitor_node/2` sends `{nodedown, Node}`, and
`net_kernel:monitor_nodes(true)` reports every node that joins or leaves.

**Prolog Web.** The hub already knows when a node is up or down, so it
can publish those changes as messages: a node, the Studio or a supervisor
subscribes and reacts when another node goes down. Locally, this is the
data the network view needs (§5) and the launcher-observed status of §3.4.
Globally: "tell me when N2 goes down", subscribed through a hub.

Small, and first among these. As a hub service it is not a language
decision; as a built-in such as `monitor_node/2` it is (decision 9).

### 13.2 Calling many nodes at once

**Erlang.** `rpc:multicall/4` and `erpc:multicall` call one function on a
list of nodes and collect the answers.

**Prolog Web.** With discovery as a query, this gives **federated
queries**: a question answered by every node that claims the predicate.

```prolog
?- findall(N, (node_provides(N, human/1), node_status(N, up)), Nodes),
   multicall(Nodes, human(X), Answers).
```

`rpc/3`, `parallel/1` and the hub's register exist; what is new is the
combination, and what the answer says about nodes that time out or
refuse. It works the same locally and globally, and it needs `provides`
from the hub plan's slice 2.

### 13.3 Groups of actors across nodes

**Erlang.** `pg` (OTP 23, replacing `pg2`) lets processes on any node
join named groups, and `pg:get_members/1` returns them all: the basis of
scatter-gather and pub/sub across a cluster.

**Prolog Web.** Named groups of actors on several nodes; the pub/sub
example service does this on one node. Locally, the home node holds the
groups. Globally, a group needs a scope, such as one hub's groups, and a
rule for who may join, which Erlang does not need because it trusts every
node.

### 13.4 Two generations of code, for changing a node's database

**Erlang.** Two versions of a module can be loaded at once. A running
process keeps the old one until it makes a fully qualified call, which
moves it to the new version; `gen_server`'s `code_change` converts its
state, and release upgrades (appup and relup) do this for a whole node.

**Prolog Web.** This is the "generation scheme" in item 4 of the editor
plan's shared database potential additions, with decades of production
use behind it. A node holds two generations of its shared database: new
actors start with the new one, running actors keep theirs until they end
or are upgraded as `server_upgrade/2` upgrades a server, and the old
generation goes when no actor uses it. It is the alternative to §7's
"restart the node". **A language decision** (decision 8): Erlang is a
precedent for the semantics, not a reason to skip the spec.

### 13.5 Applications, releases and a boot server

**Erlang.** An *application* bundles code, configuration, a supervision
tree started at boot, and its dependencies; a *release* is the set of
applications that make one node; `erl_boot_server` lets a node load its
code from another node.

**Prolog Web.** A launched node is more than a shared database. Its
description (§4) can grow into an application: a shared database, a
supervision tree started at boot (a counter and a pub/sub service, say),
settings, and the services of other nodes it needs. The home node is the
boot server, and nodes load their database from it with `src_uri/1`,
which exists. Globally, a node's `/node_info` could describe its
application, which is what discovery would like to read.

### 13.6 Failover and takeover

**Erlang.** A *distributed application* runs on one node of a list. When
that node goes down it starts on the next (failover), and it moves back
when the preferred node returns (takeover).

**Prolog Web.** A named service that outlives its node, built from node
monitoring (13.1) and supervisors. Locally, a lab: stop alpha, watch
`counter@alpha` move to beta, start alpha and watch it move back.
Globally, only between nodes with the same owner, because moving a name is
a question of trust.

### 13.7 Following messages across nodes

**Erlang.** `seq_trace` puts a label on a message; every message sent
because of it, on any node, carries the label and is reported to one
tracer, which gives the causal chain. `sys:get_state`, `sys:trace` and
`sys:suspend` inspect a running server, and `dbg` traces sends and
receives.

**Prolog Web.** `seq_trace` is the traffic thread (§10, thread 3): label
a query in the Studio and draw what it causes, on every node, as a
sequence diagram. `sys`-style inspection fits the Studio too: a server's
state, or a server followed as the diagram follows a chart. Globally, you
may follow only your own actors, and a node decides whether it passes
labels on.

**Checked on 13 December 2026** against et 1.7 and `seq_trace` in
Erlang/OTP 26.2.5 (their manuals and source):

- et is a collector, which keeps the events, and viewers, which poll it,
  each through a named filter that may drop or rewrite events: the same
  events seen in several ways, such as Megaco messages as wire text and
  as terms. An event has a short `label` for the arrow and its full
  `contents` for a window opened by clicking it, and a detail level from
  1 to 100 for a slider. Its viewer orders events by the time the trace
  was made or the time it was parsed, and can save and load a trace.
  §11.11 takes its choosing, hiding and moving of lifelines.
- `seq_trace` passes its token with messages, spawns and exit signals.
  Each event has a serial `{Previous, Current}` from a per-process trace
  clock, which orders events by cause without wall clocks. Each node's
  system tracer sees only its own events, to be merged afterwards.
- For the Prolog Web: the traffic's times order cause before effect only
  because a local web's nodes share one clock (§11.10). Nodes on separate
  machines (the distribution agenda) need such a serial carried in the
  node-to-node protocol, which is a protocol decision, made upstream.
  The same carried label would let the Studio follow one query. A full
  message behind each arrow, a saved trace to replay in a tutorial, and
  other views of the same events (an actor's lifeline instead of a
  node's, the wire message beside the term) need no protocol change.
- One lifeline per actor needs the node to report actors, including
  messages between actors on one node, which the wrappers of
  local_web_traffic.pl cannot see. docs/NODE_EVENTS_PROPOSAL.md proposes
  that swi-prolog-node publish such events with library(broadcast).

### 13.8 Distribution as a documented protocol

**Erlang.** The distribution protocol is documented, and programs in
other languages speak it and look like Erlang nodes: C nodes through
`erl_interface`, Java nodes through JInterface, and Elixir. The handshake
exchanges capability flags rather than one version number. *Hidden
nodes* connect without joining the mesh, and TLS and other carriers can
be used.

**Prolog Web.** The shape of the
[distribution agenda](DISTRIBUTION_AGENDA.md). Trealla, GNU Prolog and
ECLiPSe nodes are the "C nodes"; wire protocol 2 could negotiate
capabilities when a connection opens, not only by profile; hidden nodes
are the observers (the hub's probes, the Studio, monitoring) that connect
without being part of the web.

### 13.9 Beyond a full mesh

**Erlang.** Standard distribution is a full mesh, which stops scaling at
a few hundred nodes. Partisan uses partial-view overlays such as
HyParView and gossip, Riak Core uses consistent hashing, and
Phoenix.Presence tracks who is online across nodes with CRDTs and no
central server.

**Prolog Web.** The hub plan's slice 4, federation between hubs: hubs
gossip their registers, presence ("who is up") is a CRDT so hubs agree
without a master, and no hub is the only root. Global only.

### 13.10 A precedent for the launcher: Livebook

Elixir's Livebook can run a notebook on a node it starts, or attach it to
a node that is running: the launcher of §3 and "connect the terminal to
this node" of §5, in a tool people use. Worth studying before the admin
panel is designed.

### 13.11 Testing concurrency

**Erlang.** QuickCheck and PropEr have state-machine testing, with PULSE
for concurrency, and Concuerror explores how processes interleave.

**Prolog Web.** Cross-node conformance (item 2 of the distribution
agenda) as state-machine property tests run against every kind of node,
with the model written as a statechart.

### 13.12 What does not carry over

- **The trust model.** Shared cookies, any node running any code (`rpc`
  to `os:cmd`), and transitive full-mesh connections are wrong for an
  open web. Every feature above needs a scope and a permission that
  Erlang never needed.
- **NIFs and ports as Erlang uses them.** They bring native code into a
  node, which is not for nodes open to strangers. Web Prolog's way is
  services such as JEV and the model service, reached as actors.
- **Shared mutable tables (ETS).** They would change Web Prolog's model,
  in which a node's shared database is fixed for its lifetime and state is
  held in actors. Mnesia's replicated read-only tables fit better, and the
  hub's generation-buffered replica already works that way.

### 13.13 What to take first

- **For the local web:** node monitoring (13.1) and failover (13.6), which
  make the network view and its labs come alive, and applications (13.5),
  where the `local_node/2` description grows.
- **Local and global:** federated queries (13.2) and following messages
  (13.7), which show Web Prolog's own strengths best.
- **Language decisions:** two generations of a database (13.4) for
  changing a node's database, and Erlang's protocol (13.8) as a model for
  wire protocol 2.
