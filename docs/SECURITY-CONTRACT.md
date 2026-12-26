# Trinity security and deployment contract

Proposed baseline for private deployments of Trinity 1.x. Applies equally
to Portable Web Prolog and Native SWI-Prolog. This document does not
extend the [1.0 approval](verification/trinity-1.0/f1/README.md).

## Deployment decisions

| Environment | Permitted scope |
| --- | --- |
| Local demonstration | One trusted workstation, trusted programs and users. Keep the launcher and its private Admin link on that machine. |
| Managed ISOBASE, ISOTOPE or ACTOR | Private access for identified users under operator control. Use the managed launcher and record the selected profile. |
| Public execution, unrelated tenants, relation profile | Outside this contract. Require a separate design and approval before deployment. |

An operator owns configuration and access decisions. A release reviewer
records the build, effective configuration without secrets, evidence for
each requirement and any exceptions. An unverified requirement remains
open. Do not expand a deployment on the strength of an open requirement.

## Selecting a language policy

Set `WP_LANGUAGES` at startup. Restart the node and reload Studio after
a change. Admin shows the effective languages beside the sandbox setting.
The display is read-only. Check the launcher configuration before startup
with `WP_CHECK=1 swipl -q -f none -s Deployment/start_node.pl`.

| Value | Available languages | Reader when omitted |
| --- | --- | --- |
| `portable` | Portable Web Prolog | Portable |
| `swi` | Native SWI-Prolog | Native |
| `both` | Portable and Native | Portable |

The managed launcher defaults to `portable`. The local launcher defaults
to `both` and passes its setting to the nodes it starts. Direct users of
`node/2` can set `languages(portable)`, `languages(swi)` or `languages(both)`.
Direct calls retain the existing dual-language default. Browser-local
execution retains both readers. Each server applies its own policy.

The node advertises `studio_languages` through `/node_info` and Admin
configuration. HTTP requests and WebSocket handshakes select from this
list. An explicit unavailable language is rejected. This governs the
application reader, not the set of permitted predicates or privileges.
The release 1.0 archives predate this setting.

## Requirements

1. **Language and authority.** Changing language may change parsing,
   term representation and library semantics. It must preserve execution
   location, principal, capabilities, sandbox policy, quotas and session
   ownership. A language change may restart a session. The replacement
   must obtain its authority from the destination node. Portable mode
   supplies no isolation guarantee. Studio preferences govern the UI only.
2. **Admission and administration.** Use `Deployment/start_node.pl` with
   `WP_AUTH=private` and an explicit approved `WP_PROFILE`. Start with empty
   authenticated grants. Grant only required capabilities. Keep operator
   and internal transport rights separate from user rights. Authorize
   administrative operations on the server independently of console
   visibility. Keep administration local.
3. **Sessions and peers.** Enforce ownership for stateful operations and
   explicit permission for shared data. Apply destination policy to remote
   calls, actor traffic and browser clients. Keep peers on a trusted network
   with explicit permissions. Document shared databases and source providers.
4. **Transport.** For remote users, terminate TLS at a trusted proxy, restrict
   direct backend access and replace incoming identity and capability
   headers with trusted values. Restrict allowed origins. Authenticate
   separately from origin checks.
5. **Resource control.** Record effective request, source, time, inference,
   concurrency, rate, actor, memory and log limits. Set independent host
   budgets. Verify recovery after a limit is reached. The
   [F1 values](verification/trinity-1.0/f1/README.md) are historical settings,
   not capacity guarantees.
6. **Browser execution.** Treat Worker and main-thread selection as execution
   preferences. Neither grants server privileges. Keep local browser execution
   distinct from requests made to a node. Apply the same remote admission
   rules in both cases.

## Acceptance record

For each approved profile record the native, WASM and Studio revisions,
packaged artifact digest and operator sign-off. Compare both language
modes under identical configuration and principals. Record language
semantics separately from authorization decisions, ownership, effective
limits and recovery. Include browser and remote sessions where supported.
Mark genuinely inapplicable operations by profile. Retain sanitized results
and review again after changes to execution, policy or deployment.

A deployment that requires Portable only needs an enforceable server
policy and evidence for it. Changing the Studio default alone cannot
satisfy that requirement. This contract does not require single-language
deployments.

## Initial implementation review

Reviewed the working trees based on Studio `84558df` (including local
preference changes), swi-prolog-node `7d41c01` and swi-wasm-node `40fde19`.
This is a source review of selected control paths and existing evidence.
It is neither a packaged build attestation nor a deployment approval.

| Requirement | Evidence observed | Remaining evidence |
| --- | --- | --- |
| 1. Language | Studio [terminalNode and changeLanguage](../web/studio.html) select the destination separately from language. Native HTTP `node.pl:with_request_node_context/2` uses the common identity wrapper. WebSocket `node_ws.pl:ws_language_main/7` forwards the same principal to the common session code. `actors.pl:local_actor_start_goal/5` retains the shared actor context builder. | Confirm effective policy equality for both modes per profile, including restarted sessions. |
| 2. Admission | [Managed launcher](../Deployment/start_node.pl) defaults to private authentication and empty default grants. It excludes admin and internal transport from blanket grants. Native `node_admin.pl` uses server-side principal checks. | Record actual grants and administrative separation for each installation. |
| 3. Ownership and peers | F1 records private principal, session and actor ownership tests. | Record paired results for both languages and destination-side permissions for the configured peer set. |
| 4. Transport | F1 documents proxy requirements and a loopback origin fixture. | Operator evidence for actual TLS termination, identity mapping, backend access and origins. |
| 5. Resources | Managed launcher passes sandbox, timeout, concurrency, rate and size options to node startup. F1 records quota and actor capacity recovery tests. | Compare effective limits and recovery in both languages and document host budgets. |
| 6. Browser | [Terminal adapter](../web/vendor/studio/js/components/terminal.js) passes mode and language separately. WASM `web/swi_wasm_actor_worker.js` selects the reader convention. [R6](verification/trinity-1.0/r6/recheck/README.md) records 335 assertions across ACTOR, Worker and main thread per language. | R6 establishes semantic agreement. Remote authorization needs separate paired evidence. |

Native source references are under `prolog/web_prolog/`. The following
local check passed from the native checkout. It checks reader selection
and cleanup on normal and exceptional exit only.

```sh
swipl -q -f none -s prolog/web_prolog/text_config.pl -g '
  request_language([], portable),
  text_double_quotes(chars),
  with_language(swi, text_double_quotes(string)),
  text_double_quotes(chars),
  catch(with_language(swi, throw(done)), done, true),
  text_double_quotes(chars),
  with_language(portable, text_double_quotes(chars))' -t halt
```

**Decision.** Retain both choices for trusted use. The working Studio
defaults to Portable. The published 1.0 Studio default was Native.
Neither default is an access control. The common context paths support
the intended separation. Full policy equivalence remains unverified.
Keep the existing deployment scope pending the evidence above.

## Paired offline policy checks

Run `sh tests/language_policy.sh` from the demonstrator checkout with
`swi-prolog-node` alongside it, or pass its path as the first argument.
The [runner](../tests/language_policy.sh) uses a clean environment and
temporary home. The [fixture](../tests/language_policy.pl) resolves managed
launcher options and registers an in-memory runtime in a separate process.
It starts no listener and uses synthetic principals.

**Result on SWI-Prolog 11.0.4, native 7d41c01.** All six pairs matched
(three profiles times two configurations). Each pair verified that the
reader actually changed from chars to string. Across 24 paired principal
decisions the effective capabilities and execution decisions matched.

| Principal | Effective capabilities | Execution |
| --- | --- | --- |
| Anonymous | public_read | No |
| Unknown identity | none | No |
| Registered reader | public_read | No |
| Registered author | public_read, execute | Yes |

The two configurations used blacklist and whitelist respectively.
Timeout changed from 10 to 4 seconds, concurrent calls from 3 to 2,
stack bytes from 268435456 to 67108864, inferences from 1000000000 to
500000 and actor ceiling from 10000 to 32. The fixture compares 15
settings, including 12 resource settings. It exercises the stack and
inference hooks and checks the actor ceiling with synthetic counts
immediately below and at the configured maximum.

This narrows requirements 1, 2 and 5. The fixture supplies launcher
values directly to runtime state. It does not exercise server startup
normalization, login, transport, sandbox execution, session ownership,
actual workload consumption, quota recovery or browser integration.
The remaining resource comparisons are configuration checks. Keep
end-to-end parity open.

## End-to-end evidence review

**Open.** The six offline pairs passed again. The release evidence below
covers separate properties. None of these records establishes paired
enforcement for a private distributed browser session.

| Record | What it establishes | Scope of the result |
| --- | --- | --- |
| [F1](verification/trinity-1.0/f1/README.md) | Principal access, ownership, quotas and capacity recovery in existing native tests | No paired language breakdown for these decisions |
| [R6 runner](verification/trinity-1.0/r6/recheck/run.sh) and [boundary data](verification/trinity-1.0/r6/recheck/boundaries.csv) | 335 comparison rows and seven boundary rows per language and runtime (42 boundary rows total) | The native ACTOR endpoint uses open authentication. Worker and main-thread observations concern language semantics. |
| [Studio distributed fixture](../tests/wasm/studio_distributed_actors.cjs) | Cross-node actor messaging and cleanup under peer authentication | Client authentication is open. Peer authentication and end-user authorization are separate. |
| [RC4](verification/trinity-1.0/rc4/README.md) and [RC5](verification/trinity-1.0/rc5/README.md) | Browser workflows and private profile checks are recorded separately | RC4 distributed results refer to a preliminary build. RC5 did not repeat the full distributed checks. |

Do not merge independent passes into a single parity result. Sign-off
requires paired records tied to the same build and effective policy,
distinguishing the browser's execution location from the node making
the authorization or accounting decision. No live deployment was
assessed in this review.

## Private end-to-end functional run

The [Chrome fixture](../../tests/wasm/private_language_smoke.cjs) passed
12 workflow cases on SWI-Prolog 11.0.4 with the local Studio preview
without Observer or the launcher integration. It starts four temporary
loopback nodes with private authentication and fresh fixture-only grants.
Run from the demonstrator with Chrome, Playwright and Studio assets installed.

```sh
SWI_NODE_ROOT=../swi-prolog-node SWI_WASM_ROOT=../swi-wasm-node \
  node tests/wasm/private_language_smoke.cjs
```

Set `STUDIO_WEB_ROOT` to select a separate Studio web tree. The fixture
uses direct native startup with a blacklist sandbox, timeout 10 seconds,
three concurrent calls, 32 actors and one million call inferences.
The client has execute permission. Peer transport uses separate grants.

| Workflow | Portable | Native |
| --- | --- | --- |
| ISOBASE stateless HTTP query | Pass | Pass |
| ISOTOPE session HTTP query | Pass | Pass |
| ACTOR Studio session A and remote reply from B | Pass | Pass |
| ACTOR Studio session B and remote reply from A | Pass | Pass |
| Browser-local WASM Worker | Pass | Pass |
| Browser-local WASM main thread | Pass | Pass |

A language-specific literal check ran on each originating engine. ACTOR
sessions also exercised remote spawn, reply, termination notification
and trace cleanup. No assertion was made about the remote child's
reader mode. WASM queries ran locally. They did not exercise remote
permissions. The paired results establish normal authorized operation
with matching configured limits. They do not establish denial, quota
enforcement, ownership isolation or recovery at the limits.

## Historical denial and limit results by language

**Finding.** The node suite exercised actual rejection and recovery.
Its recorded passes apply to the default request path. They do not
provide separate outcomes for a request selecting Native SWI-Prolog.

| Evidence | What passed | Language attribution |
| --- | --- | --- |
| [R2](verification/trinity-1.0/r2/README.md) and [F1](verification/trinity-1.0/f1/README.md) | Private HTTP and WebSocket admission, unknown principal rejection, session ownership, concurrent and per-window request limits, session and actor capacity recovery | Native server revision `991332c` predates request language selection in `74ceaf4`. Its default reader used character lists. |
| [RC2 recheck](verification/trinity-1.0/rc2/RECHECK.md) | Native suite passed again with language selection available. The ownership and profile checks also passed. | At `7d41c01` the relevant node tests use the default Portable path or call policy helpers directly. No paired Native request result is recorded. |
| [Profile fixture](verification/trinity-1.0/f1/profiles.py) | All three private profiles reported anonymous execution disabled | Metadata assertion on `principal_execution`. It does not submit a query in either language. |
| [R6 comparison](verification/trinity-1.0/r6/recheck/README.md) | Explicitly paired reader and runtime behavior | No paired private denial or exhaustion result. A normal receive timeout in the distributed suite is also distinct from enforcing an execution ceiling. |

At both revisions the relevant native cases are in
`tests/tiers/node/node_tests.pl`. The session capacity case checks
recovery after cleanup. The actor capacity case checks recovery after
termination. These results do not imply recovery for every limit.
The release reports give suite-level passes. Case coverage above is
attributed from the corresponding test source, not individual saved
execution traces. This review ran no new denial or limit tests.

## Language policy implementation checks

The [Studio and Admin suite](../../tests/wasm/studio_language_policy.cjs)
passed all nine combinations of ISOBASE, ISOTOPE and ACTOR with
`portable`, `swi` and `both`. Each used a temporary private loopback
node, a Studio user and a separate Admin identity. Chrome verified the
menu options, lock state, saved preference, reader semantics and Admin
summary. On ACTOR hosts it also checked the independent WASM menu.
These tests used the local Studio preview and native working tree.

```sh
SWI_NODE_ROOT=../swi-prolog-node SWI_WASM_ROOT=../swi-wasm-node \
  node tests/wasm/studio_language_policy.cjs
```

The native node unit tests covered omitted, explicit, disallowed and
invalid language selections. Launcher checks covered both defaults and
all three overrides. The existing private functional suite passed its
12 cases. This evidence concerns language selection only. It does not
close the open permission and resource enforcement comparison.
