# Open Decisions

This document tracks project-wide decisions that have been deliberately
postponed. It records the current behaviour and the question to revisit; it
does not change the implementation or the documented semantics.

## Locality of `register/2`

**Status:** Postponed

Decide whether ordinary actor registration should continue to accept remote
pids or should require a live local actor.

Current behaviour:

- `register/2` accepts local and remote pids and does not check that the pid
  identifies a live actor.
- The manual describes the registered process as local.
- The distributed actor tutorial deliberately registers a remote actor under
  a name in the caller's local registry.
- Local actor termination removes the actor's registration, but remote actor
  termination does not currently remove an ordinary registration and can
  therefore leave a stale name.

Alternatives to consider:

1. Restrict `register/2` to live local actors, matching the manual and making
   its automatic-cleanup guarantee straightforward. Remote aliases would
   either be unsupported or provided through a separate facility.
2. Continue allowing remote pids, clarify that the registration rather than
   the actor is local, and remove ordinary registrations when remote actor
   termination is observed.

Until this is decided, preserve the current remote-capable behaviour under
the project's semantics-freeze rule.

## Main-thread view actor

**Status:** Postponed

Decide the protocol and lifecycle of a distinguished main-thread view actor
for browser nodes. Worker actors cannot access `window` or `document`; today
the JavaScript controller already mediates the terminal's output and input,
but there is no general actor-facing interface for application views.

Questions to resolve:

1. Which display commands and browser-event messages form the smallest stable
   protocol, and how applications negotiate extensions to it.
2. Whether the view has a reserved pid or a registered service name, and how
   that address is represented outside the browser node.
3. How ownership, teardown, navigation, and multiple simultaneous views are
   handled.

Until this is decided, keep DOM access as a host capability. Main-thread
SWI-WASM code may use it directly; Worker actors communicate only through the
existing terminal/controller facilities.

## Selective receive, source listings and Appendix E

**Deferred on 16 December 2026.** Finish the Trinity Studio UI first.
Revisit the native runtime and Appendix E together afterwards. Leave
SWI-WASM parity for a future runtime design review, since that runtime
may be reimplemented. These findings do not block Studio work.

### Native implementation and the manuscript

Compared the pasted Appendix E subsection “Selective receive” with
`swi-prolog-node` at `816b985`, the revision pinned by Studio.
Source references below are relative to `prolog/web_prolog/` at that revision.

- `actors.pl` lines 1832–2037 closely match the teaching algorithm.
  Deferred messages come first. New messages are recorded before guards run.
  Matching uses `subsumes_term/2` then unification. A failed guard or ordinary
  exception rejects a candidate. An interrupted guard leaves the message in
  place. Selection consumes the message before the body runs, and the body
  can have multiple solutions.
- Clarify the sentence about the cut. In the runtime, the enclosing
  if-then-else commits to the first accepted message and clause. The cut in
  `select_body/4` selects the module-qualified representation.
- The teaching code polls and sleeps for up to 10 ms. Native zero-time polling
  protects peek, dequeue and deferred insertion with `sig_atomic/1`. Default
  positive and indefinite waits use protected blocking receives in slices of
  at most 50 ms. Messages can wake the receiver immediately. The slice boundary
  gives pending signals a chance to run. A positive timeout becomes one
  deadline for the scan. It does not interrupt an executing guard.
- Native code also propagates modules, validates host options, supports
  `deadline/1` and releases resource charges through `hook_message_consumed/0`.
  Native `discard_deferred/1` calls the test directly. The teaching version
  copies the message and uses `once/1`. Review the intended test determinism.
- Decide how to describe negative timeouts and explicit `timeout(infinite)`.
  The teaching fragment rejects negatives and accepts the atom. The pinned
  native wait treats negatives as expired and the tested host rejects the
  atom. Omitting the timeout requests an indefinite wait.
- Consider retaining the teaching example with a short native implementation
  note and a cross-reference to actor control. Review the runnable companion
  before changing it.

### Why the transformation exists

`actors.pl` rethrows control exceptions that reach the guard handler.
Separately, `control_guard.pl` lines 85–86, 120–123, 432–444 and 503–555
protect against an application `catch/3` running recovery code first.
The generated `control_guard:'$receive'(Module, ...)` carries the actor's
private module and rewrites guards, bodies and timeout callbacks.

With `06 ping-pong.pl`, native `listing.` exposed the internal bridge and
actor module, while `clause(pong, Body).` returned public `receive/1` syntax.
Review `listing/0–1` in `isolation.pl` and the existing `restore_goal/3`
path. Preserve control protection. Decide separately whether to retain
original variable names. WASM listing also included unrelated system clauses.

### Evidence to retain for a possible WASM reimplementation

Local Studio comparison against `swi-wasm-node` at `ee77ff7`, using goals
from `trinity-conformance/cases/` and additional manual probes.

- Both passed all 29 `selective-receive-0.2` goals. In `receive-wait-options-0.1`,
  WASM differed on RW-002 and RW-003 (malformed deadlines). A negative timeout
  also accepted a queued message on WASM. The worker uses negative timeouts
  for unbounded waits.
- The 12 `receive-callback-context-0.1` goals succeeded on native. On WASM
  two succeeded unchanged and all 12 succeeded after adjusting the expected
  runtime property to `persistent(false)`. Keep this precondition separate
  from callback semantics.
- Pressing Abort while a nested receive was inside an application catch
  printed the recovery marker only on WASM. Both ultimately aborted. This
  occurred in guards, selected bodies and timeout callbacks. Both retained
  the candidate interrupted in the guard. Preserve these as regression cases.
- Separately investigate the native unbound-clause argument. The local
  profile checker recursed in `profile_check_receive_clauses_1/2` while WASM
  reported an instantiation error. Review the checker before repeating this
  probe on an isolated test node.
