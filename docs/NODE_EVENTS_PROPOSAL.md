# Proposal: node events by library(broadcast)

Draft of 14 December 2026, for swi-prolog-node. Written here because the
local Prolog Web needs it (docs/LOCAL_WEB_PLAN.md §11.11, §13.7), but the
emission points, the vocabulary and their tests belong upstream; this
repository would only listen. Line references are to swi-prolog-node
3c7b02b, the revision pinned when it was written.

Stage 1 (§7) is built, on swi-prolog-node branch
`feature/node-events-stage1`, and is in its local main as 816b985, which
this repository pins; where it settled a question this draft left open,
the text below says what it does.

## 1. Why

The local web's traffic (Deployment/local_web_traffic.pl) is observed by
wrapping ten of the node's internal predicates with library(prolog_wrap):

| Observer | Wrapped predicate |
|---|---|
| remote spawn | `distribution:remote_request_spawn/3` |
| remote send | `distribution:remote_actor_send/3` |
| other remote commands | `distribution:remote_send_command/2` |
| replies from other nodes | `distribution:remote_ws_dispatch/3` |
| rpc | `rpc:http_read_answer_/3` |
| a browser's WebSocket | `node_ws:ws_handler_open/2` |
| a browser's commands | `node_ws:ws_dispatch/4` |
| what goes back to a browser | `node_ws:ws_relay_message/3` |
| a browser's `/call` | `node:node_controller_isobase/1` |
| a browser's toplevel call | `node:node_controller_isotope_call/1` |

This has three weaknesses:

- **It is fragile.** These predicates are private. When a release renames
  one, the observer is skipped with a warning and that traffic goes
  unseen.
- **It sees only what crosses a node's boundary.** Two actors on the same
  node exchange messages through `actors:send/2` and are never seen, so a
  ping-pong on one node draws nothing.
- **It knows nodes, not actors.** The reports name the two nodes. The pids
  inside a message are shortened to `pid@:3061` for display, and the
  sending actor is not reported at all.

The Studio's sequence diagram now wants one lifeline per actor, starting
at its spawn and ending at its exit, as Erlang's et draws a process per
lifeline (§13.7). A debugger, the tests and metrics could use the same
events.

There are precedents for this kind of interface:

- SWI-Prolog's own libraries publish events with `broadcast/1` for
  whoever listens: `pengine(create(...))`, `pengine(send(ID, Event))`,
  `pengine(abort(ID))`, `http(request_start(Id, Request))`,
  `http(request_finished(...))`, `settings(changed(...))`.
- Erlang's `et:trace_me/5` is a call that does nothing unless traced: a
  trace point that costs almost nothing when no one watches.

## 2. The mechanism

The node publishes its events as `web_prolog(Event)` with `broadcast/1`.
Each emission point calls one predicate in `actors.pl`, the lowest layer
that has events:

```prolog
node_events_on :-
    broadcast:listener(web_prolog(_), _, _, _),
    !,
    \+ marked('$wp_events_suppressed').

node_event(Event) :-
    (   node_events_on
    ->  catch(broadcast(web_prolog(Event)), Error,
              node_event_error(Event, Error))
    ;   true
    ).
```

How this behaves:

- **The switch is a listener.** Events are published while some
  node-operator code listens for `web_prolog(_)` with `listen/2,3`.
  With no such listener, which is the default, an event costs one failed
  lookup in `broadcast:listener/4`. Installing the listener is the whole
  of turning events on, as the local web's traffic reporter does.
  - The first design had a Prolog flag, `web_prolog_events`. It would
    not do: each SWI-Prolog thread has its own copy of the flags, taken
    when the thread is created, so setting the flag in one thread does
    not reach the actors that already run. Listeners are kept in one
    dynamic predicate that every thread sees.
  - While a node runs its own bookkeeping, such as the registry
    transaction when an actor stops, it suppresses its events with a
    per-thread global variable (`without_node_events/1`).
- **A listener runs synchronously** in the thread where the event
  happens. `broadcast/1` ignores its failure and undoes its bindings, so
  it cannot change what the node does.
- **`broadcast/1` does not catch exceptions,** so `node_event/1` must.
  An error is reported to the node's log, never to the actor's own output
  or to its client.
- **Dependencies stay small.** `actors.pl` gains
  `:- use_module(library(broadcast), [broadcast/1])`, a small standard
  library. No lower layer needs the complete node.

## 3. The events

All pids are canonical global pids (`Id@NodeURL`). A listener shortens
them for display if it wants to.

### 3.1 Actors (actors.pl)

| Event | Emitted | In the thread of |
|---|---|---|
| `spawned(Parent, Pid, Goal, Options)` | in `start/4`, once the pid is registered (where `hook_pid_activated/1` runs, line 677), before the goal runs | the new actor |
| `sent(From, To, Pid, Message)` | once per call of `send/2` or `!/2` (line 1374), after admission and before delivery | the sender |
| `undelivered(From, Pid, Message)` | after a `sent`, when this node finds no live actor for `Pid` and drops the message | the sender |
| `exit_sent(From, To, Reason)` | in `exit/2` (line 1339), and for each linked child a stopping actor kills | the sender |
| `down(Pid, Reason)` | in `stop/2`, after `hook_stop/1` and before the registry transaction (line 819) | the stopping actor |
| `registered(Name, Pid)` | in `register/2` (line 1020), and when a spawn's `name` option publishes a name | the caller or the new actor |
| `unregistered(Name, Pid)` | in `unregister/1`, and for names removed by `stop/2` | the caller or the stopping actor |
| `received(Pid, Message)` | when `receive/1,2` selects a message (where `hook_message_consumed/0` runs, lines 1628 and 1660); stage 3 | the receiver |

**Arguments:**

- `Parent` and `From` are pids. `From` is `system` for the node's own
  deliveries (`send_system/2`, such as a monitor's `down/3`), and `none`
  in a thread that is not an actor, such as an HTTP worker.
- `To` is the target as written: a pid, `Id@Node` or a registered name.
  `Pid` is what it resolves to on this node, or `unknown`: a `Name@Node`
  address (another node, or this node's service registry), a name a hook
  delivers, or a name not registered, in which case `send/2` then raises
  its usual error. The name is looked up for the event just before
  delivery, so a name re-registered in between could be reported with
  the old pid.
- `Options` are the spawn's effective public options (`link`, `monitor`,
  `node`, ...); internal ones such as `name_reservation` are left out.

**Notes:**

- A send to a registered name is one event, though `send_checked/2`
  calls `send/2` again with the pid. So is a send to `Id@ThisNode` or
  `Name@ThisNode`, which the distribution layer delivers with a second
  `send/2`, and an exit to `Id@ThisNode`. A send made while another is
  being delivered, in the same thread, is not reported.
- A system delivery is a `sent` with `From = system`. A monitor's `down`
  message therefore appears both as `down(Pid, Reason)` for the actor
  that stopped and as a `sent` to each watcher.
- `stop/2` delivers the monitors' `down/3` messages inside its registry
  transaction, where rule 2 allows no event. So `down`, the watchers'
  `sent`s and the lost names are reported just before the transaction,
  with the reason it will use, which is fixed by then. A monitor added or
  removed at that very moment can be missing from the report, or be
  reported without the message being delivered.
- `received` gives the time between a message's arrival and its use. A
  diagram can then draw a slanting arrow from the send to the receive, as
  et draws a receive as an action on the receiver. It costs an event per
  `receive`, so it could come in a second stage (§7).

### 3.2 Transport (distribution.pl, node_ws.pl, rpc.pl, the controllers)

These events replace the ten wrappers of §1. `Peer` is `node(URL)` or
`browser(Origin)`. `Origin` is the connection's Origin header, or `none`
when there is none.

| Event | Emitted where | Replaces |
|---|---|---|
| `wire(out, node(URL), Command)` | every command sent on a connection to another node | remote spawn, remote send, other remote commands |
| `wire(in, node(URL), Message)` | every reply or notice dispatched from such a connection | `remote_ws_dispatch/3` |
| `wire(in, browser(Origin), Command)` | every command read from a browser's WebSocket | `ws_handler_open/2`, `ws_dispatch/4` |
| `wire(out, browser(Origin), Message)` | every message relayed to a browser's WebSocket | `ws_relay_message/3` |
| `call(in, Peer, Request)` and `answered(in, Peer, Request, Status)` | around `/call` and the isotope toplevel call | the two controller wrappers |
| `rpc(out, URL, Goal)` and `answered(out, URL, Goal, Answer)` | around `rpc/2,3`'s HTTP exchange | `http_read_answer_/3` |

The local web's own rules stay in the listener. Those rules are:

- traffic between a node and its own pages is left out;
- the node's own Studio is recognised by its Referer, since a browser
  sends no Origin to its own origin;
- a browser node's remote actors are recognised by their WebSocket
  subprotocol.

For the last two, the node passes the Request's Referer and subprotocol
in the event when they are known.

## 4. Rules

1. **Observation only.** With no listener, behaviour is unchanged. With
   one, only timing changes, so no entry
   in DEVIATIONS.md is needed. An event is emitted once per occurrence,
   in the thread where it happens.
2. **No event under a lock.** No event is emitted while holding
   `actors_registry`, `actors_monitor_lifecycle` or a connection's send
   mutex. A listener may call `actors/1` or `whereis/2` without
   deadlock.
3. **Listeners are quick and use no actor primitives.** A listener must
   not call `send/2`, `!/2`, `receive/1`, `spawn/3` or `exit/2`: a send
   would emit `sent` again, and a receive would take from the actor's own
   mailbox. A listener hands events to its own thread with
   `thread_send_message/2` on a plain queue (not an actor mailbox), as
   the traffic reporter batches today.
4. **Terms are passed, not copied.** A listener copies what it keeps
   (`assertz/1` and `thread_send_message/2` copy anyway), and summarises
   large messages itself.
5. **The vocabulary is versioned by name.** Events may be added. An
   existing event never changes its arity or meaning; a changed event
   gets a new name. Listeners listen with specific templates and ignore
   the rest.
6. **Security.**
   - User code must be able neither to listen nor to broadcast, in any
     sandbox mode. A listener sees every actor's messages and runs in
     other actors' threads, and a broadcast could forge events. So
     `listen/2,3`, `unlisten/1,2,3`, `broadcast/1` and
     `broadcast_request/1` are node-operator facilities. The node's
     sandbox must refuse them explicitly in both the blacklist and the
     whitelist mode, with tests (§6); it must not rely on
     `library(sandbox)` alone.
   - Message contents reach the listener. The local web reports them
     only to this machine's pages, as it does today.

## 5. Order and time

Within a node, an event is emitted at the moment it happens: `sent`
before the message is delivered, `received` when it is selected,
`spawned` before the actor's goal runs, and `down` before its monitors
are told (§3.1). A listener can stamp the time itself.

Across nodes this is not enough. The local web's times order cause before
effect only because its nodes share one clock. Nodes on separate machines
(docs/DISTRIBUTION_AGENDA.md) need a logical clock carried in the
node-to-node protocol, as Erlang's `seq_trace` carries its serial
`{Previous, Current}`. The emission points here are where such a counter
would be read and stamped, but the counter is a protocol decision, not
part of this proposal.

## 6. Tests (upstream)

- With no listener for `web_prolog(_)`, nothing is published, also in a
  thread created before a listener comes and goes.
- Each event of §3 occurs once per occurrence, for local and remote
  spawn, send, exit, register and receive.
- A send to a registered name is one `sent`, with the name and the pid.
- A monitor's `down/3` is a `sent` from `system`.
- A listener that throws, fails or tries to bind changes neither the
  result of `send/2`, `spawn/3` or `receive/1`, nor what the actors
  observe.
- A listener that calls `actors/1` during `down` does not deadlock.
- `listen/2,3`, `unlisten/1,2,3`, `broadcast/1` and
  `broadcast_request/1` are refused:
  - in both sandbox modes;
  - as a toplevel goal, in a spawned goal, in loaded source and over
    `rpc`.
- Overhead: a ping-pong of 100,000 messages with no listener costs the
  same as without the emission points, within noise. With one listener
  the cost is measured and recorded.
  - Measured for stage 1 (layer 0 alone, SWI 11.0.0, a listener that
    does nothing; median of five runs): 1.58 to 1.75 s without the
    emission points, 1.59 s with no listener (the node's own listeners
    for other templates present), 2.35 s with one. The first version
    marked a send in progress by asserting and erasing a thread-local
    fact, and took 7.2 s with events on; global variables replaced it.
- A listener that runs while the actor's time limit expires does not
  swallow `time_limit_exceeded` (SWI-Prolog re-raises a caught abort,
  but not a time limit).

## 7. Stages

1. The switch, `node_event/1`, and the actor events except `received`.
   Their tests, including the sandbox tests. Built on branch
   `feature/node-events-stage1`, with `undelivered` added: tests in
   `tests/tiers/node_events_tests.pl` (layer 0, T0) and
   `tests/tiers/node/node_events_node_tests.pl` (global pids and the
   sandbox, T4).
2. The transport events, so that local_web_traffic.pl can drop its
   wrappers.
3. `received`.

## 8. What this repository does

Built 14 December 2026, against stage 1 and without bumping the pin; see
LOCAL_WEB_PLAN.md §11.12.

- **local_web_traffic.pl** listens with `listen(web_prolog(E), ...)` on
  local-web nodes only, where `actors:node_event/1` exists, and keeps its
  summaries and batching.
  - An actor's report has `layer: actor`, and `fromActor` and `toActor`
    as `Id@Origin`; a spawn has the actor's `name`.
  - The node's own reports gain `fromActor` or `toActor` when they are
    made in an actor's thread.
  - The launcher's `valid_event` accepts them.
  - The reporter keeps its wrappers; on a node without the events it
    reports what it did before.
- **The sequence diagram:**
  - a Nodes / Actors switch;
  - an actor's lifeline drawn from its spawn to a cross at its `down`,
    labelled with the reason;
  - lifelines named by registered name, `toplevel`, or the spawn goal's
    functor;
  - a node's heading spanning its actors, which a click folds into one
    lifeline;
  - what a node reports and its actors' events say too (a send, an
    exit signal, a down notice) drawn once, as the actor's; a remote
    spawn drawn through the node asked.

## 9. Open questions

Settled for stage 1:

- **The browser node** runs actors of its own: Web Workers, each a
  SWI-WASM engine, which a coordinator in the page's JavaScript spawns,
  sends between, links and monitors; `actors.pl` does not run there. So
  swi-wasm-node emits the same events itself, from that coordinator:
  `SwiWasmNode.listenActorEvents(listener)` returns a function that stops
  it, and while a listener exists `spawned`, `sent`, `undelivered`,
  `exit_sent`, `down`, `registered` and `unregistered` are reported as
  objects with the arguments of §3.1 by name (`{type: 'sent', from, to,
  pid, message, time}`). The switch is the same: with no listener, each
  emission point costs one length test. Differences from §3.1: `spawned`
  gives only the `link` option; `From` for the page's own deliveries is
  `system`, and the page's toplevel has the parent `none`; a message that
  arrives from another node, a node's rollback of a startup and a send to
  self (delivered in the Worker) are not reported; `received` is not
  emitted. The Studio draws them without the hub (LOCAL_WEB_PLAN.md
  §11.12). Built 14 December 2026, swi-wasm-node branch
  `browser-actor-events`; see its docs/runtime.md, "Actor events".

- **Undelivered messages** are their own event, `undelivered`, after
  the `sent`, as et has `send_to_non_existing_process`.
- **`received`** comes later, in stage 3.
- **One switch** for all events: a listener for `web_prolog(_)` (§2).

Open:

- **Statechart events.** Publish a chart's configurations and datamodel
  snapshots as node events, for node-side observers such as the local web's
  sequence diagram? This is separate from the client-side inspection traces
  Studio needs, which go through the chart's own trace channel. See
  EDITOR_UI_PLAN.md, "Statechart inspection on native nodes".
