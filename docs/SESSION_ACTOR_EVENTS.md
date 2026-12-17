# Studio session actor diagrams

On a native ACTOR connection, Studio offers **Network → Nodes** for the terminal protocol and **Network → Actors** for the current toplevel and its local children. A session starts on the first query. Try this in the terminal.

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

The IDs are local decimal strings. The server chooses the root from the newly created toplevel. Membership follows local spawns within that connection. Both endpoints must belong to that same root. Other sessions, shared services and actors on other nodes are outside the tree. Root retirement and socket cleanup remove membership. Studio checks the session ID again and keeps these frames out of the transport logger.

The supported kinds are `spawn`, `send`, `registered`, `exit`, `exited` and `down`. Message previews can contain session data. They are depth-limited to six levels and replaced by an ellipsis above 160 characters. Tracing is best effort. The runtime skips frames if the relay queue already has 128 pending items.

## Local verification

From the demonstrator checkout with Playwright available to Node and Chrome and SWI-Prolog installed, run the following against the matching native checkout.

```sh
SWI_NODE_ROOT=/path/to/swi-prolog-node node tests/wasm/studio_session_actors.cjs
```

The test starts a new loopback-only ACTOR server and blocks external browser requests. Two tabs share a browser context. Assertions cover the received frames, visible diagrams, nested actor messages, terminal session replacement and switching views. The native T4 node tests also cover opt-in, two roots sharing a socket and cross-socket sends.
