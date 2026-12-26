# Examples to try in Trinity Studio

Choose **Web Prolog** or **Statechart**, then **Open → Open example**.
Choose a query from **?-** in the Terminal to run it immediately.
Use **H** to recall a query for editing. The links below open the source files.

## Prolog

For actors, use the browser node or an ACTOR node. For examples that
call public nodes, check the addresses in the source before running them.

| Example | What to try |
| --- | --- |
| [01 queens](../examples/actors/01%20queens.pl) | Find a board with eight queens. Compare two answers with **Next**. Each number is a column, one per row. |
| [02 grammar](../examples/actors/02%20grammar.pl) | Who has the telescope? Use **Next** to see a second parse. The second query generates sentences. |
| [03 expert-system](../examples/actors/03%20expert-system.pl) | Answer the three questions with `yes.` in the Terminal to prove that Tweety is a good pet. |
| [04 count_server](../examples/actors/04%20count_server.pl) | Request two counts from the same actor. See [Restarting a counter](#restarting-a-counter) below. |
| [05 fridge](../examples/actors/05%20fridge.pl) | Store milk and meat, then take the meat twice. Expect `ok(meat)` followed by `not_found`. Send `terminate` last. |
| [06 ping-pong](../examples/actors/06%20ping-pong.pl) | Run `ping_pong.` once. Count three exchanges. The two finishing messages can arrive in either order. |
| [07 selective-receive](../examples/actors/07%20selective-receive.pl) | Compare the two greetings. The guard binds a husband for xantippa. In the first self-message query, Alice is greeted before Bob’s earlier goodbye is handled. |
| [08 priority_queue](../examples/actors/08%20priority_queue.pl) | Send four messages, then run `important(Messages).` Expect `[high,high,low,low]` as the guard leaves low priorities for later. |
| [09 alarm](../examples/actors/09%20alarm.pl) | Cancel the first ring within five seconds. Schedule the second and look for the printed message after two seconds. Send `stop`. |
| [10 links](../examples/actors/10%20links.pl) | Compare `actors(Alive).` before and after the root exits. Which linked actors disappear? |
| [11 ring](../examples/actors/11%20ring.pl) | Compare the two timings. The queries change both the number of actors and the number of trips around the ring. |
| [12 dining_philosophers](../examples/actors/12%20dining_philosophers.pl) | Run `dining.` and follow the waiter’s decisions. Which philosophers can eat together without sharing a fork? |
| [13 parallel](../examples/actors/13%20parallel.pl) | Compare success, failure and an exception in the first three queries. In the race, the shorter sleep wins with `X = b`. |
| [14 backtracking](../examples/actors/14%20backtracking.pl) | Use `flush.` to inspect replies between sends. Here `$Pid ! next.` asks a separate actor for another answer. |
| [15 simple_toplevel](../examples/actors/15%20simple_toplevel.pl) | Start the toplevel, call `member/2`, request another solution and stop the search. Look for `a` followed by `b`. |
| [16 fridge_server](../examples/actors/16%20fridge_server.pl) | Start the supervisor. Compare the direct reply for milk with the promise reference for meat. |
| [17 rpc](../examples/actors/17%20rpc.pl) | **Remote.** Ask the public node for members of `[a,b,c]`. Use **Next** to request another answer. |
| [18 proof-trees](../examples/actors/18%20proof-trees.pl) | Compare `mortal(Who).` with the proof returned by the second query. The last query calls public nodes n3 and n4. |
| [19 promise-and-yield](../examples/actors/19%20promise-and-yield.pl) | **Remote.** In the second query, compare the initial timeout with the answer collected later by `yield/2`. |
| [20 expert-system-agent](../examples/actors/20%20expert-system-agent.pl) | Run the simulation twice. A simulated user answers at random. Compare with 03, where you answer yourself. |
| [26 distributed-ping-pong](../examples/actors/26%20distributed-ping-pong.pl) | **SWI-WASM, N3 or N4.** Run `distributed_ping_pong.` and [follow the I/O arrows](#following-the-io-arrows-in-example-26). Compare the five exchanges between the players with the ten lines they print. |

### Restarting a counter

1. Open **04 count_server**. Choose the spawn query. Studio remembers the
   returned actor identifier as `$Pid`.
2. Choose the query beginning with `self(Me)` twice. Expect `N = 1` and
   then `N = 2`. The actor carries its new count into the next call.
3. Choose `$Pid ! stop.` to end the actor. The identifier still refers
   to that actor. Choose the spawn query again before requesting a count.
   The new counter’s first reply is `N = 1`.

If you already requested a count after sending `stop`, the query is
waiting in `receive/1`. Click **Abort**, spawn again and retry.
The toolbar’s **Stop** ends a search for further Prolog solutions.
It sends no message to the counter.

A successful spawn tells you an actor started. Its work can continue
after the answer appears. In **06 ping-pong**, look for the actors’
own finishing messages to tell when both have finished.

### Following the I/O arrows in example 26

Open **26 distributed-ping-pong.pl**. Choose **Network → Actors**,
turn on **I/O** and run `distributed_ping_pong.` from **?-**.

The players run on N3 and N4. With SWI-WASM, Ping starts on N4 and
Pong on N3. If you run the query on N3 or N4, Ping starts on the
selected node and Pong on the other one.

Follow the first round. Each arrow’s destination tells you whether
the player is talking to its opponent or printing in the Terminal.

| From | To | Arrow label |
| --- | --- | --- |
| Ping | Pong | `ping(1)` |
| Pong | Studio | `Pong received ping 1.` |
| Pong | Ping | `pong(1)` |
| Ping | Studio | `Ping received pong 1.` |

With SWI-WASM, each solid arrow to Studio has a dashed reply labelled
`browser_io_reply`. This acknowledges the write. On a native node,
each write appears as a dotted arrow to Studio.

Turn **I/O** off and back on. The arrows between the players stay
visible, and the Terminal keeps its output. Select a shortened arrow
label to read the message in the details.

After five rounds, look for ten lines from the players, followed by
`Match complete after 5 rounds.` and `true.` If you see only the
summary, save any edits you want to keep, then reopen the example
from **Open → Open example**.

## Statecharts

Use the browser node or an ACTOR node with statechart support.
Choose **statechart_spawn** in **?-** first. Then use the same menu
to send events. Follow the highlighted states in the Chart and open
**Logger → SXML trace** for transitions that happen too quickly to see.
If the chart finishes, spawn again to try another path.

| Example | What to try |
| --- | --- |
| [01 pause-and-resume](../examples/statecharts/01%20pause-and-resume.xml) | Send `play`, `pause`, then `resume`. Does history restore `s2`? Try again after `reset`. |
| [02 spaghetti](../examples/statecharts/02%20spaghetti.xml) | Send `g` then `h` to reach the final state. Compare with sending `g` twice on a fresh run. |
| [03 emotions](../examples/statecharts/03%20emotions.xml) | Send `e` and look for changes in three regions. Which regions react to `d`? |
| [04 clock](../examples/statecharts/04%20clock.xml) | Watch the timed changes and follow the internal tick event to its listener. Use **Halt** to finish. |
| [05 pingpong](../examples/statecharts/05%20pingpong.xml) | Compare the internal events of two parallel regions with the messages of two actors in Prolog 06. Use **Halt** to finish. |
| [06 parallel](../examples/statecharts/06%20parallel.xml) | Send `e` three times. Both regions must finish before the parent completes. |
| [07 deferred-events](../examples/statecharts/07%20deferred-events.xml) | Send open and close commands before `initialised`. Check the replay order and ask for status. |
| [08 closure](../examples/statecharts/08%20closure.xml) | Find `p(a,d)` in the closure. Which shorter links establish it? |
| [09 gcd](../examples/statecharts/09%20gcd.xml) | Send the supplied list of integers and check that their greatest common divisor is 5. |
| [10 shared-database](../examples/statecharts/10%20shared-database.xml) | Check **Shared DB** for `shared_fact/1` and `shared_transition_enabled/0`. Look for the chart’s local label in the output. |
| [11 boxshop-1](../examples/statecharts/11%20boxshop-1.xml) | Order a red box, then specify a small box. Look for the combined order. |
| [12 boxshop-2](../examples/statecharts/12%20boxshop-2.xml) | Supply red and small using the two `says` events. On a fresh run let a question time out. |
| [13 spawn-actor](../examples/statecharts/13%20spawn-actor.xml) | Watch the chart receive replies from a Prolog actor. Use **Halt** to finish. |
| [14 spawn-toplevel](../examples/statecharts/14%20spawn-toplevel.xml) | Follow the answers to `q(X)`. The chart asks the toplevel for the next solution automatically. |
