# Last-call optimization in Babel v6

The deployed image and the checked-out native Web Prolog module share the same actors.pl (SHA-256 a62676f177525d076a59af6fa5eeec4691cb0a33fb6b3c76ff137a45ae96f8fb). Tests used SWI-Prolog 11.0.3 on aarch64-linux. No live server code was replaced.

## Isolating the control transfer

From this directory run

```sh
docker run --rm -i --entrypoint swipl trinity-babel-together:6 -q -s /dev/stdin -g main -t halt < lco.pl
docker run --rm --entrypoint swipl trinity-babel-together:6 -q -s actors.pl -g 'vm_list(actors:receive_scan/4),halt'
```

See lco.txt for bytes in use after explicit collection. Plain recursion and both loops that finish receive before recurring have zero local stack growth over 10,000 iterations. Fresh messages cost 144 bytes per iteration in either receive variant when recursion occurs in the selected body. This also happens with a single named helper as the body. A previously deferred message costs 128 bytes on that path. The global stack stays flat after collection. Compiling with -O still retained frames in a separate run.

In actors.pl the two success paths invoke call(Module:Body) at lines 1981 and 2013. SWI emitted i_call1 for that meta-call in receive_scan/4. The recursive scan for unmatched messages has its own i_tcall path. These are different recursion sites. The result concerns calling back into the actor loop through the selected body. It does not show that ordinary tail calls or all selective receives leak.

## Babel verification

Run bash probe.sh baseline and bash probe.sh outside on macOS. These create disposable instrumented servers and send a single PC 203 updates. The baseline PC local stack went from 1,928 bytes at iteration 1 to 59,384 at 400. The group went from 1,872 to 30,528 at 200. Both had repeated actors:receive_scan/4 ancestors. The connection loop stayed at 2,464 bytes. With recursion moved out of the selected body, PC and group stayed at 1,792 and 1,736 bytes respectively.

At 64 players and 10 updates/s, two PC receives and one group receive per update imply about 270 KiB/s of retained local frames, or about 19 MiB over 73 seconds. This calculation excludes allocation slack and transient costs. Frame retention alone does not account for the entire memory curve.

## Controlled variants

Run bash experiment.sh dispatch and bash experiment.sh both separately. The scripts use the v6 image, an ephemeral build directory, Python 3 and the original hold workload. The dispatch variant returns a tag from receive and executes each handler in compiled Prolog. The both variant additionally replaces transient deferred/1 clauses with recorded database entries. This second change is a diagnostic control only. Thread IDs can be reused and this test store does not guarantee cleanup on termination or isolation from other database users.

The outside variant only moves recursion outside the body. Its first window had flat frame usage in the separate stack probe but the load test timed out fetching telemetry before the second reading. An instrumented repeat showed a large increase in allocated local stack capacity even while aggregate local bytes in use stayed near 400 KB. A separate repeat with forced clause collection also exited early. The outside-records-partial run also timed out. Treat the partial files as failed experiments, not full runs.

## Fixed 64-player results

| Variant | Memory samples in MiB, about 12 seconds apart | Final swap MiB | Replies / sent | Above 100 ms |
|---|---|---:|---:|---:|
| hold | 82.4, 125.2, 164.3, 244.4, 254.7, 255.9 | 214.8 | 38400 / 38400 | 65 |
| dispatch | 76.0, 100.7, 129.6, 162.9, 168.5, 179.1 | 0 | 38399 / 38399 | 0 |
| both | 55.9, 63.8, 75.8, 91.4, 92.8, 94.5 | 0 | 38403 / 38403 | 0 |

The dispatch stack probe also stayed flat (dispatch-stack.txt). The additional reduction with a different temporary store implicates mailbox bookkeeping, but does not establish a permanent leak in clause collection. Neither completed variant proves bounded memory over a long session. A runtime fix should preserve selective receive order, variable bindings, guards, interruption behavior and timeout semantics. Validate those separately and repeat the hold test over a longer interval before deployment.

## Compile-time receive expansion

Run `bash expansion.sh` from this directory to rebuild the candidate and replace the expanded results. The script expects this demonstrator alongside the swi-prolog-node checkout. See [the comparison](receive-comparison.html) and [stack measurements](expanded-lco.txt).

The candidate keeps the v6 application and mailbox implementation. Literal receives imported from actors compile to a selector followed by a static dispatch in the calling predicate. The selector still commits to one message and runs the existing guards and hooks. This places ordinary recursive calls in tail position without a source rewrite. Dynamic clause trees retain the interpreted path. Variable bodies and bodies containing a cut keep a call boundary. These fallbacks do not promise last-call optimization.

After 10,000 iterations, all paths in lco.pl had zero growth in local stack bytes. This includes the previously deferred message and both single and compound branch bodies. In two 64-player runs the last samples were 178.4 and 180.2 MiB with no swap. The original ended at 255.9 MiB plus 214.8 MiB swap. The first expanded run overlapped other local tests and had six replies over 100 ms. Its isolated repeat had none. The two 96-player endpoints were 192.3 and 191.4 MiB with no swap. The original endpoints were 256.0 and 255.9 MiB. Swap was not recorded for the original ramps.

Memory still rose over the 73-second holds. No sustained capacity or permanent leak conclusion follows from this short test. These measurements do not include voice traffic. The live service was unchanged.

## Thread-local deferred FIFO

The candidate keeps the receive expansion and the original v6 application. Instead of making a dynamic clause per message, each receiving thread keeps a private queue in non-backtrackable storage. A doubly linked cell supports constant-time insertion at the tail and removal by reference. Selective scanning stays linear in the skipped prefix. A scan captures a sequence limit so a nested receive cannot extend it. A consumed cell is marked to prevent a nested guard from causing a second removal. The matcher sees a fresh copy when revisiting a deferred message. Thread teardown reclaims the queue without a process-wide key or a cleanup callback.

Run bash fifo.sh and then node compare-fifo.cjs > fifo-comparison.html from this directory. The [comparison](fifo-comparison.html) uses expanded-repeat.jsonl and expanded-run2.jsonl as the immediate controls. The new 64-player test continues for 12 windows. At window six, memory was 76.9 MiB versus 180.2 MiB with expansion only. At window twelve it reached 106.1 MiB. All 76,799 measured requests were answered. Peak sampled swap was zero. In the increasing-load test the 96-player window finished at 120.8 MiB versus 191.4 MiB, with 960 replies/s. These are one run per new workload. Continued growth warrants longer profiling.

The synthetic mailbox.pl test sends messages that match immediately. The FIFO kept the clause count constant across 100,000 messages. The previous version also reclaimed clauses in this single-thread test, so this is not evidence that every erased clause leaked. See expanded-mailbox.txt and fifo-mailbox.txt. The FIFO regression suite exercises skipped messages and nested receives separately.
