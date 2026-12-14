# Sandbox release — live verification, 14 December 2026

**Deployed and verified.** N0–N4 and the local admin node run native
swi-prolog-node `816b985`, demonstrator `cf6fd4a` and browser `a8e010c`, on
SWI-Prolog 11.0.0. Every service was switched on its own and passed all its
gates. No rollback was needed. Caddy, N5, N6 and N7 kept their containers.

## What the release fixes

| Commit | Before | After |
|---|---|---|
| swi-prolog-node `52999ae` "Refuse goals that keep a goal to run later, in both sandbox modes" | A public goal could leave behind a goal for the node to run later, in another thread or outside the public goal guard. That goal was then not checked by the sandbox. This held in both sandbox modes. In blacklist mode a public goal could also change an existing Prolog flag through `create_prolog_flag/3`. | Such goals are refused in both modes with `permission_error(call, sandboxed, Goal)`, also when they are built at run time or called through `call/N`. `create_prolog_flag/3` is refused in blacklist mode, as `set_prolog_flag/2` already was. Two DEVIATIONS rows dated 14 December. |

The release also carries the other commits on swi-prolog-node `main` since the
5 December release, by the owner's choice:

- `518e18b` and `96a2b77`: down reasons for hooks and browser monitors;
- `3c7b02b`: a tutorial table test;
- `51568bd`: node events stage 1, the `web_prolog(Event)` broadcasts, emitted
  only while a listener exists. Public code can neither listen nor broadcast;
  see the first row.
- `816b985`: a test fix.

The browser package `a8e010c` and the demonstrator `cf6fd4a` are the pinned
`main` of each. The demonstrator in the images serves `/discovery-hub` on N0.
That page now has a local Prolog Web view, used only by a hub that admits
loopback addresses; N0 answers `hub_scope(public)` and shows the globe.

## Sources

| Repository | Revision |
|---|---|
| swi-prolog-node | `816b985a956f5137b7f3e60121743532bf6a1a36` (tag `release-sandbox-20261214`) |
| swi-wasm-node | `a8e010c737891bbd1d9effc6a31a557af1b8156e` |
| trinity-demonstrator | `cf6fd4a5d46c8baf90ff541eb429ef18d747280f` |
| SWI-Prolog | 11.0.0 |

Browser package manifest sha256:
`aa107d4dd4fb90c7d5a25aa5a5ac88755310c67de7ee6d46720704cd2b5cc09c`.

The live demonstrator `fbf975b` could not be kept in the images: native test
`node_portal_and_example_routes_served` (from `3c7b02b`) needs
`web/vendor/wp-client/examples.js`, which came later. `main`'s start file prints
the same `WP_CHECK=1` configuration as `fbf975b`'s, by default and in
discovery-hub mode (one extra line there, `discovery_admit: public`).

## Qualification

| Suite | Result |
|---|---|
| Native, SWI 11.0.0, `816b985` | All tiers pass. The new units `deferred_goal_sandbox` (34 tests) and `flag_state_sandbox` (8) ran and passed. |
| Demonstrator `cf6fd4a` with these pins | `tools/test.sh` passes. |

## Candidate images

Each candidate is its predecessor image with the three sources replaced.

| Unit | Predecessor | Candidate |
|---|---|---|
| N1, N3, N4 | `df83e4839cad` | `f35a23504e4807faea5d694983e45988abc465490a9830a0b3241d71e528cc51` |
| N2 | `a6f2b88a6668` | `b5328398e710f5398164decc414e3f5c9a328a47bf3f5f2aed9736433afc82c5` |
| admin | `89bc294582ed` | `f974f6abb0e34f409d25bb7d05453197bb0df77d0e998ca0a0339d6b77aa28ce` |
| N0 | `6b0fdc3b7e74` | `4fa50392b614ab5bd1a9fda69d91367192f55e457df00cb27a3b56a79e070a9d` |

## Rehearsal (20:15–20:24 UTC)

Each service in an isolated clone: its own network, fresh writable volumes and
a loopback port. No request went to a live node.

- **Fix gate:** a set of 12 harmless goals of the refused kinds, each keeping
  only `true`, over `/call`, plus four WebSocket checks on N3 and N4 (a
  toplevel query, a spawned actor and a loaded directive).
  - Every candidate refused all of them.
  - The predecessors accepted 5 to 7 of the 12 (N0's relation profile
    refused them all). In one predecessor clone, one of these goals brought
    the node down until Docker restarted it.
- **Regression:**
  - the ordinary probes matched each predecessor clone's;
  - the 5 December checks passed (N3/N4 rejections, N3 `read/1` and safe
    `server_upgrade`, N2 ISOTOPE `read/1`);
  - the browser gates passed (ISOTOPE http on N2–N4, lineage race on N3/N4).
- **Node events' cost:** 2,000 actor round trips took 302–321 ms on the
  candidates against 307–344 ms on the predecessors.
- **Rollback:** an injected failure after the gates rolled every service back
  automatically, with its state marker intact.
- **N0:** the candidate's `/discovery-hub` showed the globe in headless Chrome.

## Live switch (20:26–20:32 UTC)

Order: N1, N4, N3, N2, admin, N0. Each switch took a live baseline from the
predecessor and then ran the rehearsal's gates against the public address.

| Service | Result |
|---|---|
| N1 | Verified. 12 of 12 refused. |
| N4 | Verified. 12 of 12 refused, 10 WebSocket checks, ping-pong 322 ms, browser gates. N4→N3 RPC matched. |
| N3 | Verified. 12 of 12 refused, 12 WebSocket checks, ping-pong 368 ms, browser gates. |
| N2 | Verified. 12 of 12 refused, ISOTOPE `read/1`, ISOTOPE http gate. |
| admin | Verified: health, `/node_info` and configuration. Admin is reachable on loopback only. There, afterwards, 12 of 12 were refused and the four WebSocket checks passed. |
| N0 | Verified. `hub_scope(public)`, and `/discovery-hub` shows the globe with 8 nodes up. |

Outside checks after each switch:
- every node's demonstrator, tutorials and examples index load;
- RPC between N1–N4 works;
- N3/N4 still advertise `counter`, `linda` and `pubsub_service`;
- an ISOTOPE session on N2 refuses the goal and stays usable;
- actors spawned from N3 on N4 with a monitor report the down reasons
  `true` and `stopped`.

## Rollback

`deploy_swi.py --rollback <service>` in the private operator
`.trinity/sandbox-release-20261214/swi/` restores that service's predecessor
image and model: `wp_n1`, `wp_n2`, `wp_n3`, `wp_n4`, `wp_admin` or `n0`.

## Open items

- Trealla (N5), GNU Prolog (N6) and ECLiPSe (N7) have not been checked for the
  same kind of goal. The owner left them out for now.
- The SWI-Prolog library fix for whitelist mode (`swipl-devel` `f034058`)
  arrives with a release after 11.0.0. The node fix does not depend on it.
- The ports 127.0.0.1:3051–3055 are the live containers. Tests that use them
  as "native test nodes" send ordinary queries to production.
- N2 restarted on 14 December at 16:08 UTC, before this release, on the same
  image (exit 0). Its logs are truncated, so the cause is unknown.
