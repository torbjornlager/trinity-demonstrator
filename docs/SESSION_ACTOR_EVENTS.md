# Studio session actor diagrams

**Network → Actors** opens by default on SWI-WASM and native sessions with actor tracing. Switch to **Nodes** to see protocol operations from the same run. For SWI-WASM these include Studio’s exchanges with the browser worker and the worker coordinator’s WebSocket exchanges with remote nodes. Direct peer-to-peer messages appear in **Actors**. Connections without actor tracing open in **Nodes**. Local Web remembers an explicit view selection.

Both views identify the public nodes by name, even without discovery. A PID in a message such as `ping(pid@N4)` identifies the node, while the actor heading gives the individual PID.

On a native ACTOR connection, **Actors** follows the current toplevel and its local and trusted remote descendants. A session starts on the first query. Try this in the terminal.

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

An explicit `node(URL)` pointing back to the current native node still goes through its receiving WebSocket. A random single-use ticket correlates the spawn with the live local parent. The sender removes any unused ticket when the request finishes. The controller reports its monitor notification once.

## Browser-originated matches

With SWI-WASM selected, open example 26 and run `distributed_ping_pong.` from the Terminal’s **?-** menu. **Network → Actors** shows the browser toplevel starting Ping on N4 and Pong on N3. The ten numbered messages travel directly between the native nodes. Both exits and both monitor notifications appear in the diagram.

Studio configures the SWI-WASM worker runtime with the two exact HTTPS origins in `actorTracePair`. Each node must advertise the other in the browser transport welcome. Each shell generates a fresh 256-bit secret using Web Crypto. It sends this only on the two trusted WebSockets for traced spawns and cleanup. Treat outgoing browser transport captures as private. Neither the diagram nor the returned event frames contain this credential.

The nodes associate only newly spawned actors and their local descendants with this browser group. The authenticated peer supplies a digest and root ID on sends and exit signals. The destination compares these with its own recipient membership before emitting a `browser_actor_event` to the owning socket. Browser input cannot supply the authenticated peer metadata. A different group can still deliver a normal message without either diagram disclosing the exchange. Replacing the shell rotates the secret. Closing a subscription only removes tracing on its own socket.

The browser feature covers actors spawned directly by SWI-WASM on the configured pair. It does not recursively follow a further remote spawn by a native child. Unsupported peers continue to handle ordinary actor traffic without the extra events.

## Local verification

From the demonstrator checkout with Playwright available to Node and Chrome and SWI-Prolog installed, run the following against the matching native checkout.

```sh
SWI_NODE_ROOT=/path/to/swi-prolog-node node tests/wasm/studio_session_actors.cjs
SWI_WASM_ROOT=/path/to/swi-wasm-node SWI_NODE_ROOT=/path/to/swi-prolog-node node tests/wasm/studio_distributed_actors.cjs
```

The first test starts a new loopback-only ACTOR server and blocks external browser requests. Two tabs share a browser context. Assertions cover the received frames, visible diagrams, nested actor messages, terminal session replacement and switching views. The native T4 node tests also cover opt-in, two roots sharing a socket and cross-socket sends.

The distributed test starts two loopback nodes with temporary credentials and four Studio tabs. It checks both directions, successful cross-session delivery without trace disclosure, return spawns, event ordering, session replacement and trace cleanup on both nodes.

Supplying `SWI_WASM_ROOT` also runs two simultaneous browser matches in the same Chrome context. The fixture loads the working runtime script with Studio’s installed WASM assets and substitutes loopback origins for both public URLs. It checks actor IDs, the ten rendered arrows, a deliberate cross-tab delivery, credential rotation and cleanup.
