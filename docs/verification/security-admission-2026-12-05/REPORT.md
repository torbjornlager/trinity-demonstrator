# SWI sandbox security release — live verification, 5 December 2026

**Deployed and verified.** N0–N4 and the local admin node run native
swi-prolog-node `c71a1b2`, which closes two sandbox holes in public sessions.
Every node was switched on its own and passed all of its gates. No rollback was
needed. N5, N6, N7 and Caddy were not touched.

## What the release fixes

| Commit | Fix |
|---|---|
| `de3951c` | Output calls reject format strings and write options that run goals: `~W` with `portray_goal(G)`, `attributes(portray)` and other non-hook-free write options, wherever they reach `write_term` (`format/1,2,3`, `write_term/2`, `print_message/2`). Blacklist mode rejects `format_predicate/2`. |
| `133fc06` | Code that arrives in a message is checked by the actor that runs it. Public toplevels check every `'$call'` goal, and only then translate `read/1` into the prompt protocol. Public servers check `'$upgrade'` source. Blacklist-mode `src_text` validation loads the guarded text under the public profile. |

Before the release, a public session could run arbitrary goals through either
hole. The details are in swi-prolog-node `DEVIATIONS.md` (rows dated 4 and
5 December).

## Sources

| Repository | Revision | Notes |
|---|---|---|
| swi-prolog-node | `c71a1b2b1370152cbf327f256fdc9c98a74eaefc` | branch `security-admission-discovery-20261205`: `de3951c`, `133fc06` (branch `security-admission-20261205`), then `f225d20` (discovery opt-in) cherry-picked on top. Only conflict: the `DEVIATIONS.md` table. |
| swi-wasm-node | `ed2b0834dd9a26b227dfbc1074d795a7bf0be081` | branch `security-admission-20261205`: schema provenance sync only; the schema bytes are unchanged (`968c0cc1…`). |
| trinity-demonstrator | `37cb7170ab223e6661eaedd1b311a0830c1b6dcb` | branch `security-admission-20261205`: `main` plus the two pins. |
| SWI-Prolog | 11.0.0 | The engine tree in every candidate is byte-identical to its base image's. |

Browser package manifest sha256: `21b28d00d846726ddd5e7f21062f790fc2ef0a53f2921107b1f1d214a3825529`.

## Deviations from the brief (`RELEASE-BRIEF-2026-12-05`)

1. **Native pin `c71a1b2`, not `133fc06`.** Live N0 already ran `f225d20`
   (discovery opt-in), and demonstrator `main` pins it, because its
   `start_node.pl` wiring needs it. Pinning `133fc06` alone would have taken the
   opt-in away from N0. The author chose to combine the two. No live service sets
   `WP_DISCOVERY_HUBS` or `WP_LOCATION`, so no node reports the opt-in fields.
2. **swi-wasm-node needed a new commit after all.** `tools/pinned_browser.py`
   refuses a browser package whose schema provenance revision differs from the
   native pin. `ed2b083` records `c71a1b2`.
3. **Demonstrator base is `main`, not the live `c5ebc76`.** This is the
   author's choice: the discovery-hub self-registration and the Globe were
   already public. The live N0 app tree and the N0 candidate's are identical
   apart from the two pin files.
4. **N0's actual predecessor was `15616bc8`, not the recorded `b728c88d`.**
   N0 was rebuilt on 3 December with
   `docker compose -f Deployment/compose.hub-attach.yaml up --build` from the
   working tree. That image has no provenance labels and copied in
   `.claude/`, `tmp/`, `output/` and the git-ignored `Deployment/compose.live.json`
   (root-only, mode 600 in the container). The recreate also dropped N0's
   `pids_limit`. The N0 candidate is built on the git-based `b728c88d` and
   restores `pids_limit: 512`. That is the release's only configuration change.
5. **Push timing.** The images are built from local bundles. The four branches
   were pushed right before the first live switch.
6. **The full §8.7 deployed audit harness was not run.** The 22 November-style
   site checks stood in for it (see below).

## Qualification

| Suite | Result |
|---|---|
| Native, SWI 11.0.0, `67f0b17` → `133fc06` | All tiers pass on both commits. Differences: T1_NATIVE 72 → 75, T4_NATIVE 1104 → 1127 (+14 `format_guard`, +9 `message_admission`). LINT 621 → 631 edges. |
| Native, SWI 11.0.0, `f225d20` → `c71a1b2` | All tiers pass on both commits. The same 26 tests are added (T4_NATIVE 1112 → 1135). Compared with `133fc06`, `c71a1b2` adds exactly the 8 discovery tests. |
| Demonstrator consumer (`37cb717`) | `setup_swi.py` passes. LINT, DEMONSTRATOR 5, DISCOVERY 7 + 78 + browser round trips, SERVICE_TEXT 16, LINDA 5, MODEL 11, MODEL_SXML 6 and JEV 18 all pass. |
| Image build | In-image `setup_swi.py`, `--validate`, `check_origins` and the clean-tree checks pass. `/app` is at `37cb717` and `/opt/swi-prolog-node` at `c71a1b2`. |

T0, T2 and T3, which could not run under 9.3.17, all ran and passed on 11.0.0.

## Candidate images

| Unit | Base (predecessor lineage) | Candidate |
|---|---|---|
| N1, N3, N4 | `8fc5c543` | `fddb7b88a7b09b68b6a4d0ac75259028ac78ff4e129bcb7c5364f8e8f4850dd5` |
| N2 | `bb85170b` | `bcd7b9f754a63b82f96c8210ad1d6b48ccf624026fa7b5bdb55b78bac6bcfd13` |
| admin | `e1f380af` | `fbfa7e62626446310f93f30315454331498610191d3bfba20b5ccc581d1d350b` |
| N0 | `b728c88d` | `97f08a7aa9c2702ce91a250546ca60ea74459fc84ee88edc5caaca1f60b1e111` |

## Rehearsal (12:51–12:54 UTC)

Each service ran in an isolated clone with its own network, fresh writable
volumes, read-only credential volumes and a loopback port. The sequence was:
predecessor, then a state marker in the writable volume, then the §7 checks on
the predecessor (recorded), then a full switch to the candidate, then back to
the predecessor. Finally, a second switch with an injected failing gate. That
switch had to roll back to the predecessor automatically, with the marker
intact. All six services passed.

| Service | §7 on predecessor | §7 on candidate |
|---|---|---|
| N4 | 1/5 | 5/5 |
| N3 | 3/7 | 7/7 |
| N2 | 1/1 (`read/1`) | 1/1 |

On the predecessor, the raw `'$call'` send, the local-actor send and the
`~W portray_goal` probe were not rejected. The `src_text` probe returns an error
on both. On the candidate, the error comes from the temporary validation module,
because validation itself now rejects the directive. The native
`computed_directive` test is what proves that path.

## Live switches (12:56–12:59 UTC), in order

| Service | Container | Gates |
|---|---|---|
| admin | `77238dd56b5b` | health, `/node_info`, configuration preserved |
| N4 | `63674daa1ab7` | probes match baseline; §7 5/5; site checks match |
| N3 | `1cc30a758285` | probes match; §7 7/7 (5 rejections, `read/1` prompt and answer, safe `server_upgrade`) |
| N1 | `c354c9b28ec3` | probes match; site checks match |
| N2 | `e3049bc8ae42` | probes match; ISOTOPE `read/1` prompt and answer over HTTP |
| N0 | `d691c1c38148` | probes match; site checks match; `pids_limit` 512; IP `172.18.0.7`; healthy |

Every switch checked that environment, command, entrypoint, user, mounts,
addresses and host settings were preserved. Caddy, N5, N5 admission, N6 and N7
kept their container IDs.

After the N0 switch, the hub directory lists all eight nodes as `up`, each with
its own implementation.

### `provides` after the restart

The site checks found shorter `provides` lists on N3 (no `(!)/2`, `self/1`,
`spawn/1`, `spawn/2`) and N2 (no `rpc/2`). `provides` lists what
`current_predicate/1` finds in the shared DB module, and imported predicates
appear there only after something has called them. The predecessors had been
up since 22 November. A fresh start of the predecessor N3 image shows the same
short list. All five predicates work live: they were called in an N3 toplevel,
and the N2 probe's `rpc` matched the baseline. The lazy listing is a
pre-existing behaviour and is not part of this release.

## Rollback

Private operator: `.trinity/security-release-20261205/swi/deploy_swi.py`
(sha256 `43187182…`). Run `--rollback <service>` to restore that service's
captured predecessor model and image, with its configuration check, and
`--check` to show the current selection. The rollback targets are the
predecessor images `e1f380af`, `8fc5c543`, `bb85170b` and `15616bc8`. Keep them
until the release is no longer a rollback candidate.

## Open items

- `15616bc8` (the N0 rollback target) contains `Deployment/compose.live.json`
  with service credentials. Rotating them is the owner's decision.
- Fast-forward swi-prolog-node `main` to `c71a1b2` and demonstrator `main` to
  this branch. `discovery-opt-in` no longer needs a rebase, because `c71a1b2`
  contains `f225d20`. Drop swi-prolog-node `stash@{0}`.
- Audit Trealla (N5) and the ECLiPSe adapter (N7) for the same two hole classes.
- `.trinity/live-swi-current.json` still names the 20 November selection. The
  container labels and this record name the current models.
