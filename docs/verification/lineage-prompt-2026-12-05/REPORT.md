# Lineage race and prompt reference fixes — live verification, 5 December 2026

**Deployed and verified.** N0–N4 and the local admin node run native
swi-prolog-node `f688932`. Caddy serves N0–N6 a demonstrator page that
echoes the prompt reference. Every service was switched on its own and passed
its gates. The first N4 switch failed one check and rolled back automatically;
the second passed (see below). N5, N6 and N7 kept their containers, and N7
kept its own shell.

## What the release fixes

| Fix | Symptom | Cause |
|---|---|---|
| swi-prolog-node `f688932` "Keep a connection's lineage while a command still uses it" | On N3/N4, "Not authorized to access session" when a page halted a toplevel and spawned the next one: example loads and the first call afterwards failed now and then. | When the halted actor exited, `forget_actor` called `reclaim_unused_lineage/1`. That retired the connection's lineage while a later command on the same connection was still running in it. The new toplevel's owner row then landed in a retired lineage, and the next command no longer owned it. Commands now claim their lineage (`lineage_in_use/2`) for as long as they run, and retirement skips a claimed lineage. |
| trinity-demonstrator `f5c6f9a` "Echo the prompt reference when answering a prompt" | Every `read/1` prompt answered from the terminal was refused: "Expected the reference from the current prompt" (SWI, N2–N4) or "Invalid or missing prompt reference" (Trealla, N5). Example 03 (expert system) and the prompt labs of both tutorials failed. | Since `bc297a3` the nodes require `prompt_ref` in `toplevel_respond`, and the page never sent it. The page now keeps the prompt's `prompt_ref` and returns it on both transports. If a reply is still refused with `invalid_prompt_ref`, the page keeps the prompt open. |

Both fixes are pre-existing bugs found by the 5 December sweep of every
example and tutorial on all nodes. Neither came from the security release
the same day.

## Sources

| Repository | Revision | Notes |
|---|---|---|
| swi-prolog-node | `f6889327b99a55cf44f3ace08a131bdef28af4e3` | branch `lineage-reclaim-race`, on `main` `c71a1b2` |
| swi-wasm-node | `4a88fa9ecd589ec58163978b9e228e1ce5a2351f` | branch `lineage-reclaim-race`: schema provenance sync only |
| trinity-demonstrator | `a7c6edf` | branch `prompt-ref-forwarding`: `main` `6187021`, then `f5c6f9a` and the two pins |
| SWI-Prolog | 11.0.0 | The engine tree in every candidate is byte-identical to its base image's. |

Browser package manifest sha256: `0050dfb0e961d883fd21d9ad5007e4a510ab80428eaeb5b419f50a2f94d6f4ca`.

## Qualification

| Suite | Result |
|---|---|
| Native, SWI 11.0.0, `f688932` | All tiers pass. T4_NATIVE 1135 → 1136: `lineage_survives_retirement_during_a_command` (spawn in one command, kill it in a second and wait until its owner row is gone, spawn again, and check that a third command still owns the new actor). LINT 631 edges. |
| Demonstrator consumer (`a7c6edf`) | `setup_swi.py` passes. LINT, DEMONSTRATOR 5, DISCOVERY 7 + 78 + browser round trips, SERVICE_TEXT 16, LINDA 5, MODEL 11, MODEL_SXML 6 and JEV 18 all pass. |
| Fix gate (`fix_gate.cjs`) | `prompt`: load example 03 in a real browser and answer every prompt from the terminal. `race`: on one WebSocket, 20 rounds of halt, spawn, wait as the page does, call. |

## Candidate images

| Unit | Base (predecessor) | Candidate |
|---|---|---|
| N1, N3, N4 | `fddb7b88` | `4ae123e6169c90b13c08c27e55b371e7d217e8ea1447504b02380808264dbb47` |
| N2 | `bcd7b9f7` | `4cffa1b76b49ec388889c9f0bf6701d2ef367fac2a596db446e02e70f6773f21` |
| admin | `fbfa7e62` | `ac24a35e226b2fc6fa630163f57e8a0e65579f3797160858222a924054ad7a31` |
| N0 | `97f08a7a` | `04f8d801b8fda92de263516a51c8e2795b57f99ee648f7fd327e2a1ea720cd26` |

## Rehearsal (15:59–16:08 UTC)

The rehearsal used the same procedure as the security release:
1. Start each service as an isolated clone, on the predecessor image, with fresh writable volumes and a loopback port.
2. Record the gates on the predecessor.
3. Switch fully to the candidate and back.
4. Switch again with an injected failing gate, which must roll back automatically with the volume marker intact.

All six services passed.

| Service | Fix gate on predecessor | Fix gate on candidate |
|---|---|---|
| N4 | prompt fails; race 2 of 20 refused | prompt and race pass (0 of 20) |
| N3 | prompt fails; race 4 of 20 refused | prompt and race pass (0 of 20) |
| N2 | prompt fails | prompt passes |

## Live switches, in order

| UTC | Service | Container | Gates |
|---|---|---|---|
| 16:35 | admin | `8a634fc672d8` | health, `/node_info`, configuration preserved |
| 16:36 | N4, first attempt | — | §7 5/5, race 0 of 20, **prompt failed**, automatic rollback to `fddb7b88` (16:37:20) |
| 17:40 | N4 | `c8cd94aae506` | probes match the baseline; §7 5/5; race 0 of 20 |
| 17:41 | N3 | `a4d85cc60a07` | probes match; §7 7/7; race 0 of 20 |
| 17:43 | N1 | `04670c622326` | probes match |
| 17:43 | N2 | `0737b783ade5` | probes match; ISOTOPE `read/1` prompt and answer over HTTP |
| 17:43 | N0 | `303b256b7287` | probes match |

Every switch checked that environment, command, entrypoint, user, mounts,
addresses and host settings were preserved, and that Caddy, N5, N5 admission,
N6 and N7 kept their container IDs.

### Why the first N4 switch failed

Production browsers don't get the page inside the node image. Caddy serves
`/demonstrator` and the tutorials for N0–N6 from the `deployment_edge_assets`
volume, so the new image's page was never served. The rehearsal clones have no
Caddy in front, which is why their prompt check passed. The live node fix itself
passed: race 0 of 20 on the new N4. The node switches resumed with a live gate
of race only. The prompt check moved to the edge release below.

## Edge release (17:44:51 UTC)

This followed the handover's UI-only procedure. The live pages are older than
`main`, so `f5c6f9a` was applied as a patch to each node's live page. No other
change reached those pages.

| Node | Old page | New page |
|---|---|---|
| N0–N4 | `10678726…` (`0886105`) | `f431f99165e8…` |
| N5 | `4ca15c3e…` (`15fd3b4`) | `2e7333e8d6a7…`, byte-identical to `a7c6edf:web/demonstrator.html` |
| N6 | `cbbe0eef…` (`0886105` + host line) | `b9f0b5771a97…`, same host line |
| N7 | own shell `1385cd06…` | unchanged |

- The new root `/srv/trinity/prompt-ref-20261205` is a `cp -a` of
  `timing-20261125`, which is `termout-20261123` with N5's newer page. Of its
  524 files, only the seven `demonstrator.html` files differ.
- In `/etc/caddy/Caddyfile`, exactly 8 `root` lines were repointed: N0–N4,
  N5, and both N6 lines. The file was validated in a throwaway container of the
  Caddy image, then in place, followed by a graceful reload. The Caddy
  container `56591dbdf62b` was not recreated.
- After the reload, N0–N7 serve the page sums listed above.

## Verification after both releases

| Check | Result |
|---|---|
| Prompt check on production N2, N3, N4, N5 (no page injected) | all pass: three prompts answered, `true.` |
| Site checks N0–N7 | `/node_info`, `/demonstrator` and `/examples_index` as before. The hub directory lists N0–N7. |
| Full UI sweep, every visible example and tutorial button | Compared row by row with the sweep before the release, nothing is worse. Rows that now pass: N2 2, N3 7, N4 7 and N5 2, among them example 03 and both prompt labs. The remaining errors are intended demonstrations (profile violations on N1/N2/N6, `sleep(a)`, `server_down(false)`), and they are the same on SWI, Trealla and ECLiPSe. |

The sweep's N0 rows are harness artifacts. N0's page hides the workspace, so it
offers neither examples nor tutorials; the sweep reached them only through the
page's internals.

## Rollback

- **Nodes:** `.trinity/lineage-prompt-release-20261205/swi/deploy_swi.py`
  (sha256 `ac213bd2…`).
  - `--check` shows the selection.
  - `--rollback <service>` restores that service's predecessor (`fbfa7e62`,
    `fddb7b88`, `bcd7b9f7`, `97f08a7a`) with its configuration check.
- **Pages:** restore `.trinity/prompt-ref-edge-20261205/private/Caddyfile.predecessor`
  (sha256 `ea02b367…`) and reload gracefully. The steps are in that directory's
  `RELEASE.md`. The two releases don't depend on each other: the page sends
  `prompt_ref` only when a prompt carries one.

## Open items

- **ISOTOPE over HTTP stays busy after a timeout.** This is pre-existing, and
  the sweep before the release shows the same.
  - The ISOTOPE tutorial's `repeat, fail` step returns `timeout` while the goal
    keeps running.
  - The page then treats the query as finished, so Abort sends nothing.
  - Every later call in that session times out, including the whole ISOTOPE API
    tutorial.
  - This is being investigated separately.
- The live N0–N4 and N6 pages are still `0886105` plus this patch, behind
  `main`'s page.
- From earlier records:
  - credentials in the N0 rollback image `15616bc8`;
  - the Trealla/ECLiPSe audit for the two sandbox hole classes;
  - the SXML statecharts and hidden examples 21–25, which the sweep doesn't
    cover.
