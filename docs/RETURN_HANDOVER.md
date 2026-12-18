# Handover for the return: where everything stands, 14 December 2026

Written on 14 December 2026, late evening, before about a month away. It
covers:
- the live nodes;
- the three repositories;
- the work in progress and what is open;
- how to pick it up again.

[`HANDOVER.md`](../HANDOVER.md) remains the operations log, with one dated
entry per release. This document is the overview to read first.

**Contents**

1. [Before you leave](#1-before-you-leave)
2. [The first hour back](#2-the-first-hour-back)
3. [The live system](#3-the-live-system)
4. [The repositories](#4-the-repositories)
5. [Uncommitted work in this checkout](#5-uncommitted-work-in-this-checkout)
6. [What happened in the last three weeks](#6-what-happened-in-the-last-three-weeks)
7. [Open work, by area](#7-open-work-by-area)
8. [How to work here](#8-how-to-work-here)
9. [Rules that hold](#9-rules-that-hold)
10. [Where things are kept](#10-where-things-are-kept)
11. [Sessions in the Claude app](#11-sessions-in-the-claude-app)
12. [A suggested order on return](#12-a-suggested-order-on-return)

---

## 1. Before you leave

The public nodes N0–N7 all run in Docker Desktop on this Mac, behind Caddy.
**If the Mac sleeps, restarts and waits at login, or Docker Desktop quits,
every node is offline until you are back.** As things stand on 14 December:

| Setting | Now | What it means |
|---|---|---|
| System sleep (`pmset sleep`) | 1 minute | The Mac sleeps after a minute idle. Only running apps (Claude, ChatGPT, powerd, bluetoothd) prevent it now. If they quit, it sleeps. |
| Restart after power failure (`autorestart`) | off | After a power cut the Mac stays off. |
| Docker Desktop at login (`AutoStart`) | on | Docker comes back after a reboot, once someone has logged in. |
| Containers' restart policy | `unless-stopped` for every public service | They come back when Docker starts. N7's per-user shells (`trinity-n7-…`) have none, which is intended. |

These are your decisions, and they need your password. To keep the nodes up,
you could run:

```bash
sudo pmset -a sleep 0
```

```bash
sudo pmset -a autorestart 1
```

Also consider:
- **macOS automatic updates** can restart the Mac. Turn them off for the
  month, or allow restarts only with a login that does not need you.
- **Docker Desktop's "Update version"** button restarts the engine, and with
  it every node. Leave it until you are back.
- **Quitting Docker Desktop** stops every node. It happened once on
  14 December, at 20:40 UTC: a normal quit, "Quitting whole Docker Desktop" in
  its log. The nodes were down for 3½ minutes until it was started again.

**Nothing else needs doing before you leave.** All three repositories'
`main` branches are pushed. Two sets of changes are not committed; both are
described in [section 5](#5-uncommitted-work-in-this-checkout).

## 2. The first hour back

**1. Are the nodes up?**

```bash
for n in n0 n1 n2 n3 n4 n5 n6; do printf "%s %s\n" $n "$(curl -s -o /dev/null -m 10 -w '%{http_code}' https://$n.elfenbenstornet.se/node_info)"; done; printf "n7 %s\n" "$(curl -s -o /dev/null -m 10 -w '%{http_code}' https://n7.elfenbenstornet.se/demonstrator)"
```

Every line should say 200. Then:

```bash
docker ps --format '{{.Names}}\t{{.Status}}' | sort
```

**2. Which images run?** This should list all six SWI services as
`candidate`:

```bash
cd ~/trinity-demonstrator/.trinity/sandbox-release-20261214/swi && python3 deploy_swi.py --check
```

**3. Are the repositories as left?**

```bash
cd ~/trinity-demonstrator && git status -sb && git log --oneline -3
```

`claude-lw` should be at the commit that added this document, one ahead
of `main` at `34469b2`. `origin/main` should still be `34469b2`. If they are,
nothing was committed or pushed in the meantime.

**4. Is there a newer SWI-Prolog?** See [section 7.6](#76-toolchain). If
11.1.2 or later is out, that is the first piece of real work.

**5. Read sections 5 and 7.** Then choose from
[section 12](#12-a-suggested-order-on-return).

## 3. The live system

### 3.1 What runs where

| Node | Address | Profile | Runs | Image |
|---|---|---|---|---|
| N0 | n0.elfenbenstornet.se | RELATION: the Discovery Hub | swi-prolog-node `816b985` | `4fa50392b614` |
| N1 | n1.elfenbenstornet.se | ISOBASE | swi-prolog-node `816b985` | `f35a23504e48` |
| N2 | n2.elfenbenstornet.se | ISOTOPE | swi-prolog-node `816b985` | `b5328398e710` |
| N3 | n3.elfenbenstornet.se | ACTOR | swi-prolog-node `816b985` | `f35a23504e48` |
| N4 | n4.elfenbenstornet.se | ACTOR | swi-prolog-node `816b985` | `f35a23504e48` |
| admin | loopback only, 127.0.0.1:3054 | ACTOR, the admin node | swi-prolog-node `816b985` | `f974f6abb0e3` |
| N5 | n5.elfenbenstornet.se | Trealla | unchanged since 25 November | — |
| N6 | n6.elfenbenstornet.se | GNU Prolog adapter | unchanged since 25 November | — |
| N7 | n7.elfenbenstornet.se | ECLiPSe adapter, with per-user shells | unchanged since 25 November | — |

- **The SWI images (N0–N4, admin)** carry demonstrator `cf6fd4a` and browser
  package `a8e010c`, on SWI-Prolog 11.0.0.
- **Loopback ports:** 127.0.0.1:3051 is N1, 3052 N2, 3053 N3, 3054 admin and
  3055 N4. **These are the production containers.** Anything sent there
  reaches the live nodes.

### 3.2 What Caddy serves

**Caddy serves static pages for N0–N6 from its own edge root**: the
demonstrator page and most tutorials, as of the 5 December edge release.
- **A node image change doesn't change these pages.**
- **The exceptions are proxied to the node:**
  - N0's `/discovery-hub`, so N0 shows `main`'s hub page, with the globe;
  - N5's ISOTOPE tutorial, which goes to N3.

**Studio is not on the public nodes yet.** Neither are the Local Prolog Web
pages. That is Studio's phase 7 ([section 7.2](#72-web-prolog-studio)).

### 3.3 The last release: the sandbox fix, 14 December

**The fix:** a public goal can no longer leave a goal behind for the node to
run later, outside the sandbox, in either sandbox mode. Blacklist mode also
refuses `create_prolog_flag/3`.
- **Commit:** swi-prolog-node `52999ae`.
- **Also carried, by your choice:** the down-reason changes and node events
  stage 1.
- **How it went:** rehearsed on isolated clones, switched one service at a
  time, verified, then pushed.

| | Where |
|---|---|
| Record | [`docs/verification/sandbox-deferred-2026-12-14/REPORT.md`](verification/sandbox-deferred-2026-12-14/REPORT.md) and `release.json` |
| Operations entry | the top of [`HANDOVER.md`](../HANDOVER.md) |
| Rollback, one service at a time | `deploy_swi.py --rollback <service>` in `.trinity/sandbox-release-20261214/swi/`. The services are `wp_n1`, `wp_n2`, `wp_n3`, `wp_n4`, `wp_admin` and `n0`. It restores the 5 December images. |
| Private checklist | `tmp/sandbox-report-20261214/DEPLOY_CHECKLIST.md` |

### 3.4 Things noticed on the live system

- **N2 restarted on 14 December at 16:08 UTC.** That was before the release,
  on the same image, exit 0. Its logs were truncated, so the cause is
  unknown. If it happens again, look before the logs roll over:
  `docker inspect -f '{{.RestartCount}} {{.State.StartedAt}}' deployment-wp_n2-1`.
- **Docker Desktop was quit once**, at 20:40 UTC on 14 December. See
  [section 1](#1-before-you-leave).
- **A stopped container `deployment-n0-1`** (`12968393cfc4`, image
  `b728c88d`) is an old N0 kept from an earlier release. It is harmless, and
  it shows as a half-filled icon on the "deployment" group in Docker Desktop.

## 4. The repositories

All three `main` branches are pushed and equal to `origin/main` as of
14 December.

| Repository | `main` | What it is |
|---|---|---|
| `~/swi-prolog-node` | `816b985` (+ tag `release-sandbox-20261214`) | The native node. Upstream of everything here. |
| `~/swi-wasm-node` | `a8e010c` | The browser runtime and its tests. |
| `~/trinity-demonstrator` | `34469b2` | This repository: the demonstrator, Studio, the local web, examples, tutorials, records. |

**Pins in this repository:**
- `dependencies/swi-prolog-node.json`: `816b985`;
- `dependencies/swi-wasm-node.json`: `a8e010c`, manifest sha256
  `aa107d4d…`.

**The two pins move together.** The browser package records the native
revision its SXML schema came from, and `setup_swi.py` requires the two to
agree.

### 4.1 Checkouts and worktrees

**trinity-demonstrator**

| Path | Branch | State |
|---|---|---|
| `~/trinity-demonstrator` | `claude-lw` at `34469b2` (= `main`) | Uncommitted work: see [section 5](#5-uncommitted-work-in-this-checkout). |
| `~/trinity-demonstrator-wt-browser-actors` | `browser-actor-lifelines` | Merged into `main`. Can be removed. |
| `.claude/worktrees/cool-gates-db3e8b` | `claude/cool-gates-db3e8b` at `0065504` | Merged. Can be removed. |
| `.claude/worktrees/festive-lalande-fd8bbb` | `claude/festive-lalande-fd8bbb` at `0065504` | Merged. Can be removed. |
| `~/.codex/worktrees/n7-shell-preview/…` | `codex/n7-shell-preview` | November work from Codex; 63 commits not on `main` (records of the N7 shell release). |
| `~/.codex/worktrees/runtime-pin-qualification/…` | `codex/terminal-stdout-deployment-record` | November; 8 commits not on `main` (records). |

**swi-prolog-node.** Leave the main checkout alone; work in worktrees.

| Path | Branch | State |
|---|---|---|
| `~/swi-prolog-node` (main checkout) | `claude/project-thread-fxf4hh` | The "bar simulation" from 6 December: 5 local commits, not on `main`. Also an untracked `RELEASE-BRIEF-2026-12-05.md`. |
| `~/swi-prolog-node-wt-main` | `main` at `816b985` | The worktree used for main. |
| `~/swi-prolog-node-wt-node-events` | `feature/node-events-stage1` | Merged. |
| `~/swi-prolog-node-wt-sandbox-broadcast` | `fix/sandbox-broadcast-listeners` | Merged. |
| `~/swi-prolog-node-wt-flush-race` | `fix/toplevel-monitor-flush-race` | Merged by cherry-pick (`816b985`). |
| `~/swi-prolog-node-wt-kill-reason` | `monitor-reasons-portal-test` | Merged. |
| `~/swi-prolog-node-wt-portal-test` | `fix/portal-test-examples-js` | Merged. |

**swi-wasm-node**

| Path | Branch | State |
|---|---|---|
| `~/swi-wasm-node` (main checkout) | `remote-spawn-monitor` at `4de94ef` | Merged into `main`. |
| `~/swi-wasm-node-wt-actor-events` | `browser-actor-events` at `a8e010c` (= `main`) | Merged. |
| `~/swi-wasm-node-wt-sync-816b985` | `sync-native-816b985` at `d27c3eb` | Merged. |

### 4.2 Branches with work that is not on `main`

| Repository | Branch | Commits | Pushed | What |
|---|---|---|---|---|
| swi-prolog-node | `discovery-opt-in` | 1 (`f225d20`, 1 Dec) | yes | **The node side of the Discovery Hub's slice 3:** a node reports `discovery_hubs` and `location` in `/node_info`. Not merged, so the live nodes don't opt in. Decide whether to merge it ([section 7.4](#74-discovery-hub)). |
| swi-prolog-node | `claude/project-thread-fxf4hh` | 5 | no | The bar simulation, a side project. |
| swi-prolog-node | `codex/*` (several) | various | mostly | November work, superseded by later releases. |
| trinity-demonstrator | `isotope-timeout-keeps-running` | 2 | yes | The 5 December page fix, released through another branch. Superseded. |
| trinity-demonstrator | `codex/*` (several) | various | no | November records from Codex sessions. |
| swi-wasm-node | `codex/*` (several) | 1–5 each | yes | November provenance syncs, superseded. |

**Stashes from the 10 November cleanup** exist in all three repositories.
Nothing since depends on them.

## 5. Uncommitted work in this checkout

`~/trinity-demonstrator` holds two sets of uncommitted changes. Neither is
committed, and they come from two sessions.

### 5.1 The usability audit and its changes (another session)

**The audit.** A separate session,
[Web Prolog studio usability audit](claude://claude.ai/epitaxy/local_da6996f3-aea3-4ecb-bca2-a3b856466cf7),
audited Studio on 14 December and wrote:
- `docs/usability-audit-2026-12-14/REPORT.md`, about 45 KB;
- its screenshots, in `img/`.

**The report's three main points:**
- **Space and layout:** the side tab strip overflows, and the default Split
  view leaves a diagram too small to read.
- **Running a chart is spread over three places:** Run only in the diagram,
  events typed as Prolog, chart state only in tooltips.
- **Onboarding is broad rather than task-shaped.**

Its section 9 is a plan in three phases: quick wins, workflow, structural.

**The changes.** After the report, that session also changed Studio:
- about 425 lines over 19 files;
- `web/studio.html`, the Studio components, `wp-studio.css`, three
  `wp-client` modules and five tests.

These follow the report's quick wins. For example:
- **Open** opens a document at once, and examples are opened only from the
  Examples panel;
- **Split** switches at once, and a second click offers the arrangements;
- the node menu no longer opens the Network tab;
- the welcome is marked seen after the tour.

**Their state is unknown.** The session is idle, and it was last active at
23:09 local time. Neither its tests nor its changes have been checked from
here.

**On return,** open that session or read `git diff` first. Then:
1. Decide whether to keep the changes.
2. Run the Studio tests (see [section 8.3](#83-tests)).
3. Commit, or discard.

### 5.2 The Studio guide (this session)

[`docs/STUDIO_GUIDE.md`](STUDIO_GUIDE.md) is a text tour of Studio, about
3,000 words, written against `34469b2`.
- **Some of it is now out of date:** if the audit's changes are kept, they
  change what it says about the Open menu and the Split view.
- **Update it after deciding on 5.1,** then commit it.

### 5.3 Other untracked files

- **`tmp/hostup-20261204/`:** old, never committed. Because it is untracked,
  static builds need `--allow-dirty`.
- **`tmp/sandbox-report-20261214/`:** private and git-excluded.

## 6. What happened in the last three weeks

In brief; the details are in the plans and in `HANDOVER.md`.

**24–25 November: cross-node work on N5, N6 and N7.**
- Third-party sends work across N3, N4, N5 and N7.
- The day's boundary bugs led to the distribution agenda
  ([`DISTRIBUTION_AGENDA.md`](DISTRIBUTION_AGENDA.md)), still the top
  priority.

**1 December: the Discovery Hub on N0**, with the globe. Its slice 3 (open
self-registration by node opt-in) is built on the hub side.

**5 December: three SWI releases on N0–N4:**
- a sandbox security release;
- the lineage race and prompt reference fixes;
- the ISOTOPE timeout fix.

Plus an edge release of the pages on N0–N6.

**7–14 December: Web Prolog Studio**, at `/studio`
([`EDITOR_UI_PLAN.md`](EDITOR_UI_PLAN.md)):
- phases 0–6 built;
- the SXML mode merged in from SXML Studio;
- the Runner and the guided tour.

**12–14 December: the Local Prolog Web**
([`LOCAL_WEB_PLAN.md`](LOCAL_WEB_PLAN.md)):
- a home node on port 3060 that is Studio, hub and launcher;
- slices 1–9, then the Studio's network drawing removed in favour of a
  sequence diagram;
- lifelines that can be chosen, hidden and moved;
- one lifeline per actor (§11.12).

**14 December: node events stage 1**
([`NODE_EVENTS_PROPOSAL.md`](NODE_EVENTS_PROPOSAL.md)).
- **Upstream:** actors publish what they do as `web_prolog(Event)`
  broadcasts, while a listener exists.
- **The browser node:** it reports the same events from swi-wasm-node.

**14 December: a security hole found and fixed** in the SWI node's sandbox,
in both modes. It was deployed to N0–N4 and admin before anything was
pushed.

**14 December, last: two Studio fixes:**
- charts whose datamodel or onentry is traced before the first
  configuration are followed (examples 04, 09 and 10);
- datamodel notes show a running chart's live facts.

Plus native statechart inspection put on the agenda.

## 7. Open work, by area

Each item says where its plan or record is.

### 7.1 Security

1. **Audit N5, N6 and N7 for the same kind of goal.** Trealla, GNU Prolog
   and ECLiPSe each have their own sandbox; none runs swi-prolog-node.
   - **What to look for:** whether a public goal can leave a goal for the
     node to run later, outside the sandbox: listeners, hooks, at-exit
     goals, engines.
   - **How:** test only on local copies, never against the live nodes.
   - **Why it matters now:** the SWI fix is described in public, in
     swi-prolog-node's DEVIATIONS rows. Someone could try the same idea on
     the other nodes.
   - **Where:** `tmp/sandbox-report-20261214/DEPLOY_CHECKLIST.md` §6; the
     memory note on the sandbox.
2. **SWI-Prolog's own library fix for whitelist mode** (swipl-devel
   `f034058`) comes with a release after 11.0.0. The node's fix doesn't
   depend on it. It arrives with the toolchain update in 7.6.
3. **Keep the details private.** Don't put probe goals or exploit recipes
   in anything pushed. Don't contact SWI-Prolog's maintainers or post about
   it publicly without deciding to.

### 7.2 Web Prolog Studio

Plan: [`EDITOR_UI_PLAN.md`](EDITOR_UI_PLAN.md). Guide:
[`STUDIO_GUIDE.md`](STUDIO_GUIDE.md). Audit:
[`usability-audit-2026-12-14/REPORT.md`](usability-audit-2026-12-14/REPORT.md).

1. **Decide on the audit's changes** ([section 5.1](#51-the-usability-audit-and-its-changes-another-session)),
   and then on its phase 2 and 3 proposals. Phase 2 includes chart status
   in view and Run in Source view; phase 3 includes stepping and time
   travel.
2. **Phase 7: serve Studio on the public nodes.** The choice:
   - **(a)** a `studio` route in swi-prolog-node's `node.pl`, which is a
     native release: commit, pins and images;
   - **(b)** `/studio` from Caddy's edge root, beside `/demonstrator`, with
     `web/vendor/studio/` and `web/vendor/wp-client/`, which is an edge
     release with no node restart.

   Either way, one node first (N3), then N1–N4.
3. **Agree the v1 scope.** The phase 1 checklist has proposed marks still
   awaiting your agreement. The plan's other open decisions are listed under
   "Open decisions": the split with the distribution work, which nodes go
   first, interaction reporting, and a shared style package.
4. **The tutorials** are left out of the Examples panel. They need to sit
   beside the terminal, as in the demonstrator, before their buttons work.
5. **Native statechart inspection** (agenda item in the plan's "Later"
   section, 14 December).
   - **The gap:** only the browser node reports datamodel snapshots and
     fired transitions.
   - **The proposal:** send the same inspection traces from the native
     runtime upstream, through the chart's own trace channel, behind a
     client option.
   - **Broadcast:** it is an open question in the node events proposal, for
     node-side observers only.
6. **Phase 8: N5, N6 and N7**, each with its own server and route. N7's
   owner shell needs a decision of its own.

### 7.3 Local Prolog Web and node events

Plans: [`LOCAL_WEB_PLAN.md`](LOCAL_WEB_PLAN.md) and
[`NODE_EVENTS_PROPOSAL.md`](NODE_EVENTS_PROPOSAL.md).

1. **Node events stage 2:** the transport events, so that
   `Deployment/local_web_traffic.pl` can drop its `prolog_wrap` wrappers of
   private node predicates. **Stage 3:** `received`.
2. **Noise in Actors mode.** On a hub, the sequence diagram is flooded with
   the hub's own actors: registry boot, probes, `$call` queries. It needs a
   filter.
3. **`node_session.pl`'s `hook_stop`** has the same global-pid down-reason
   lookup that was fixed elsewhere. It is still unfixed.
4. **Cookies per port.** Local nodes on `localhost` share one cookie jar,
   so their anonymous visitor cookies replace each other. That costs
   recomputation, not wrong answers. The fix would be upstream: a cookie
   name with the port (plan §12, decision 10).
5. **Open decisions,** plan §12:
   - 6: what the admin panel offers next;
   - 8: two generations of a shared database;
   - 9: node monitoring, groups and multicall as built-ins or services.

   §13.13 says which Erlang features to take first.
6. **The SWI thread GC crash** can abort a home node
   ([section 7.6](#76-toolchain)). It is a known SWI-Prolog bug, not
   local-web code.

### 7.4 Discovery Hub

Plan: [`DISCOVERY_HUB_PLAN.md`](DISCOVERY_HUB_PLAN.md).

- **Slice 3 is built on the hub side,** with nomination, admission, the
  `registered` tier and eviction.
- **The node side is not on `main`:** swi-prolog-node branch
  `discovery-opt-in`, `f225d20`. Merging it is a native release, and
  `Deployment/start_node.pl` already reads `WP_DISCOVERY_HUBS` and the
  location settings.
- **Decide** whether the public nodes should opt in to N0.

### 7.5 Distribution: the top priority

Plan: [`DISTRIBUTION_AGENDA.md`](DISTRIBUTION_AGENDA.md).

**Not started since 24 November;** the Studio and the local web came first.
The agenda, in order:
1. a node-to-node specification, wire protocol 2 draft;
2. cross-node conformance on separate hosts;
3. peer identity and trust for the open internet;
4. implementation work per node;
5. deployment on separate machines.

**The Local Prolog Web was meant partly as a local rehearsal** for this.
Node events and the sequence diagram make cross-node traffic visible, which
should help with item 2.

### 7.6 Toolchain

- **SWI-Prolog 11.0.0 everywhere:** locally (`/usr/local/bin/swipl`), in
  CI, in the images and in `setup_swi`.
- **11.0.0 has a known crash,** `free_thread_info` in its GC thread when a
  detached thread is cleaned up twice. It is fixed in swipl-devel
  `63bc10258d`, and the next release with it is 11.1.2.
- **Your decision:** live with the crash until then, and track development
  releases afterwards.
- **When 11.1.2 or later is out:**
  1. install it;
  2. qualify swi-prolog-node on it (`./tools/test.sh` with an explicit
     `SWIPL`);
  3. move the 11.0.0 pins: native first, then here (README, CI, containers);
  4. rebuild the images.

  That also brings the library fix in 7.1.
- **Node 22** is under nvm only; the default `node` is 18. Prepend
  `~/.nvm/versions/node/v22.23.4/bin` to `PATH` for the WASM tier and the
  browser tests.

### 7.7 Housekeeping

- Remove the merged worktrees and branches listed in
  [section 4](#4-the-repositories).
- Decide what to do with the bar simulation branch and the November `codex/*`
  branches.
- `tmp/hostup-20261204/`: commit, move or delete.
- The flaky T4 test `ws_actor_toplevel_monitor_notification_visible_to_flush`
  was a test race. It is fixed in `816b985`; watch that it stays quiet.

## 8. How to work here

### 8.1 Setting up

```bash
cd ~/trinity-demonstrator && python3 tools/setup_swi.py
```

`setup_swi.py` fetches and checks the pinned native node and browser
package; see README.md.
- **The durable native checkout** is `.trinity/native`. The default state,
  `.trinity/native-swi.json`, points there.
- **To try other pins,** use a state file in a scratch folder and
  `WP_NATIVE_STATE`; never point the default state into a scratch folder.

### 8.2 The home node of the Local Prolog Web

```bash
cd ~/trinity-demonstrator && swipl Deployment/start_local_web.pl
```

Then open:
- `http://localhost:3060/studio`, Studio on the home node;
- `http://localhost:3060/discovery-hub`, the hub page.

The first start opens the admin link itself. A folder with no
`local_web.pl` gets two ACTOR nodes, alpha and beta. Launched nodes use
3061–3099.

### 8.3 Tests

**The whole suite:**

```bash
cd ~/trinity-demonstrator && PATH=~/.nvm/versions/node/v22.23.4/bin:$PATH ./tools/test.sh
```

It takes about five minutes.

**Studio in Chrome,** on the browser node only:

```bash
cd ~/trinity-demonstrator && STUDIO_NODES=browser NODE_PATH=~/eclipse-node/node_modules ~/.nvm/versions/node/v22.23.4/bin/node tests/wasm/studio_terminal_browser.cjs
```

Without `STUDIO_NODES` it also runs against `localhost:3053`, `3052` and
`3051`, and **those are the live N3, N2 and N1.** The queries are
ordinary, but they reach production.

**Other browser tests:**
- `tests/wasm/studio_diagram.cjs`, the diagram;
- `tests/wasm/local_web_browser.cjs`, the local web, on test ports
  3096–3099.

**swi-prolog-node:** run its tests in a worktree, with an explicit `SWIPL`:

```bash
cd ~/swi-prolog-node-wt-main && SWIPL=/usr/local/bin/swipl ./tools/test.sh
```

### 8.4 Serving Studio against a node, for development

```bash
node tools/serve-studio.cjs http://localhost:3061 3062
```

This serves this checkout's `web/` on the same origin as a running node,
here a local-web node, and passes everything else through. Point it at a
local node, not at 3051–3055.

### 8.5 Releasing

`HANDOVER.md` §9–10 and the last three release records give the pattern:
1. **Capture the predecessor:** images, models, configuration and a probe
   baseline.
2. **Build overlay images** from the predecessor images, with the new
   sources.
3. **Rehearse** each service on an isolated clone: its own network, fresh
   volumes, a loopback port. Include an injected failure, so that the
   automatic rollback is tested.
4. **Switch live** one service at a time, with your yes for each.
5. **Record:** a verification report and a `HANDOVER.md` entry.
6. **Push**, in the order swi-prolog-node → swi-wasm-node → this repository.

The operator for the last release is
`.trinity/sandbox-release-20261214/swi/deploy_swi.py`, derived from the
5 December one. Copy it for the next SWI release.

## 9. Rules that hold

From `CLAUDE.md`, swi-prolog-node's `CLAUDE.md` and decisions along the
way:

**Where work belongs**
- **Implementation fixes and runtime tests belong upstream:** native in
  swi-prolog-node, browser runtime in swi-wasm-node. This repository owns
  the pages, the examples, the tutorials, the adapters and the consumer
  tests.
- **No second native implementation or SXML schema here.** Runtime paths
  are tracked relative symlinks into the pinned browser package; never
  replace them with copies.
- **Preserve Web Prolog's semantics.** Record any intentional observable
  change in `DEVIATIONS.md`, upstream.
- **Don't edit the stylesheets copied from SXML Studio,** listed in
  `web/vendor/studio/css/PROVENANCE.json`. `wp-studio.css` is Studio's own.
- **`~/trinity_homepage`,** home of SXML Studio, is read-only from here.

**Repositories**
- **Work in worktrees** for swi-prolog-node; leave its main checkout alone.
- **Commit and push only when you ask.** Push the three repositories in
  order, together when pins change.

**The live nodes**
- **Each live switch needs your explicit yes.**
- **Don't send security probes to the live nodes,** including 3051–3055.

**Secrets**
- **Treat the admin token as a secret.** Keep Compose models and container
  environment dumps private: `*.private.*`, mode 600, never in Git.

## 10. Where things are kept

| What | Where |
|---|---|
| Operations log, one entry per release | [`HANDOVER.md`](../HANDOVER.md) |
| Verification reports | `docs/verification/<release>/` |
| Release operators, journals and images (private) | `.trinity/<release>/`, for example `.trinity/sandbox-release-20261214/` and `.trinity/isotope-timeout-release-20261205/` |
| The private deployment checklist of 14 December | `tmp/sandbox-report-20261214/DEPLOY_CHECKLIST.md` |
| Plans | `docs/DISTRIBUTION_AGENDA.md`, `EDITOR_UI_PLAN.md`, `LOCAL_WEB_PLAN.md`, `NODE_EVENTS_PROPOSAL.md`, `DISCOVERY_HUB_PLAN.md`, `THIRD_PARTY_SEND_PLAN.md`, `WP_NET_ADDRESS_PLAN.md`, `LAYERED_REAL_NODE_PLAN.md` (history) |
| Claude's memory notes on this project | `~/.claude/projects/-Users-lager-trinity-demonstrator/memory/`. A new session reads them, and can be asked to read this document. |
| SXML Studio, the original | `~/trinity_homepage/sxml-studio`, served at https://trinity.elfenbenstornet.se/sxml-studio/ |
| N7's own repository | `~/eclipse-node`. Its `node_modules` also provides Playwright for the browser tests. |

## 11. Sessions in the Claude app

| Session | State on 14 December |
|---|---|
| [Web Prolog studio usability audit](claude://claude.ai/epitaxy/local_da6996f3-aea3-4ecb-bca2-a3b856466cf7) | Idle. Left the report and the uncommitted Studio changes of section 5.1. |
| [Actor events for the browser node (SWI-WASM)](claude://claude.ai/epitaxy/local_03e5e2d4-6362-4475-95b5-74b6137aad57) | Done; merged and released. Can be archived. |
| [Fix the kill reason for browser monitors in swi-prolog-node](claude://claude.ai/epitaxy/local_84b2c836-d625-4b78-a63c-c3920fd4d535) | Done; merged. Can be archived, with its worktree. |
| [Repair T4's portal test after the examples moved](claude://claude.ai/epitaxy/local_3b666e71-9ec7-4bbe-a8e6-cb67c3df5e7a) | Done; merged. Can be archived, with its worktree. |

The session that wrote this document ran the 14 December release and the
Studio work since 7 December.

## 12. A suggested order on return

1. **Check the nodes, the images and the repositories** (section 2).
2. **Settle the uncommitted work** (section 5): the audit's changes, then the
   guide.
3. **SWI-Prolog 11.1.2,** if it is out (section 7.6).
4. **The N5–N7 sandbox audit** (section 7.1), before the SWI fix's
   description has been public much longer.
5. **Studio's phase 7,** so that the public nodes get Studio (section 7.2).
   It needs the decision between a node route and the Caddy edge root.
6. **The distribution agenda** (section 7.5), the standing top priority.
   Studio and the local web are the tools for it now.
