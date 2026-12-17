# Studio session actor diagrams

On a native ACTOR connection, Studio offers **Network → Nodes** for the terminal protocol and **Network → Actors** for the current toplevel and its local and trusted remote descendants. A session starts on the first query. Try this in the terminal.

```prolog
self(Me),
spawn(receive({go -> send(Me, ping)}), Child, [monitor(true)]),
send(Child, go),
receive({ping -> true}).
```

The actor view shows the spawn, the two sends, the child’s exit and the monitor notification. New session clears the diagram. A send records an attempt and does not guarantee delivery.

## Wire contract

The native node advertises `session_actor_events: true` through `/node_info`. Studio requests it on `toplevel_spawn` over the existing WebSocket. Omission defaults to off. This requires neither an HTTP subscription nor access to the discovery hub. Local Prolog Web pages continue using their existing local reporter.

An example server frame follows.

```json
{"type":"actor_event","session":"1234567890","from":"2345678901","to":"1234567890","kind":"send","text":"ping"}
```

The server chooses the root from the newly created toplevel. Each actor is identified by its node origin and decimal PID. Distributed frames include `from_node`, `to_node` and `time` (Unix seconds). Studio uses the event times to order replies and exits arriving over different sockets. Ordering across nodes depends on clock synchronization. Older frames default to the connected node.

## Distributed tracing

Enable the matching runtime on both nodes before using the N3 and N4 startup options. Each node configures the other as its sole `actor_trace_peer`, with an outgoing peer transport token and a static incoming bearer credential for that exact origin with internal transport access. Use secure WebSockets outside loopback. No discovery hub handles trace data.

For example, after both upgrades, run this from N3.

```prolog
self(Me),
spawn(receive({ping -> send(Me, pong)}), Child,
      [node('https://n4.elfenbenstornet.se'), monitor(true)]),
send(Child, ping),
receive({pong -> true}).
```

A random key identifies each opted-in root inside the trusted pair. It travels only on authenticated peer traffic. Local children and remote spawns inherit membership, including spawns back to the home node. The receiving node checks the destination PID against the same trace before reporting a cross-node send. Sending to a different session does not grant membership or create an arrow. Shared services and other nodes stay outside the tree. Root retirement and socket cleanup release tracing state. Studio checks the session ID again and keeps these frames out of the transport logger.

The supported kinds are `spawn`, `send`, `registered`, `exit`, `exited` and `down`. Message previews can contain session data. They are depth-limited to six levels and replaced by an ellipsis above 160 characters. Tracing is best effort. The runtime skips frames if the relay queue already has 128 pending items.

## Local verification

From the demonstrator checkout with Playwright available to Node and Chrome and SWI-Prolog installed, run the following against the matching native checkout.

```sh
SWI_NODE_ROOT=/path/to/swi-prolog-node node tests/wasm/studio_session_actors.cjs
SWI_NODE_ROOT=/path/to/swi-prolog-node node tests/wasm/studio_distributed_actors.cjs
```

The first test starts a new loopback-only ACTOR server and blocks external browser requests. Two tabs share a browser context. Assertions cover the received frames, visible diagrams, nested actor messages, terminal session replacement and switching views. The native T4 node tests also cover opt-in, two roots sharing a socket and cross-socket sends.

The distributed test starts two loopback nodes with temporary credentials and four Studio tabs. It checks both directions, successful cross-session delivery without trace disclosure, return spawns, event ordering, session replacement and trace cleanup on both nodes.
