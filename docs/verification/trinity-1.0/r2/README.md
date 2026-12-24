# R2 · Native actor and protocol verification

**24 December 2026 · R2 passed for the [R1 assembly](../r1-2026-12-24.json).**
Codex ran these checks on SWI-Prolog 11.0.4. The additional macOS HTTP
visitor check failed at its default deadline. [F1-HTTP](#f1-http) remains open.

The [machine-readable record](results.json) contains the three Git revisions,
platforms, exit codes, durations in seconds, local log digests, case counts and
separate-process observations. Clean checkouts were unchanged after testing.

| Selection | Numbered tests | Cases including parameters | Outcome |
| --- | ---: | ---: | --- |
| TEXT | 33 | 57 | Pass |
| T0 actors | 139 | 188 | Pass |
| T1 isolation | 76 | 125 | Pass |
| T2 toplevels | 102 | 146 | Pass |
| T3 behaviours | 326 | 490 | Pass |
| T4 native node | 1,225 | 1,891 | Pass |
| T5 historical peer | 23 | 23 | Pass |
| T1 / T3 / T4 integration | 34 | 34 | Pass |
| **Total** | **1,958** | **2,954** | **Pass** |

## Candidate checks

From the assembled Studio checkout on macOS 27.3.1 arm64, without local dependency
overrides, run the following. Substitute the absolute path to this evidence
directory. The probe starts temporary actor-profile test servers with open
authentication. Use an isolated test environment.

```sh
python3 tools/setup_swi.py --validate
./tools/test.sh LINT TEXT T0 T1_NATIVE T2 T3_NATIVE T4_NATIVE T5
./tools/test.sh T1_INTEGRATION T3_INTEGRATION T4_INTEGRATION
for i in 1 2 3; do python3 /path/to/r2/processes.py || exit 1; done
```

The two runners returned 0 in 182 and 42 seconds respectively. All numbered
tests and parameter instances reported passing, with no unexpected skips.
Layering lint checked 673 edges. T5 exercised the checksummed historical
demonstrator in another process, including paging, promises, spawning, sends,
monitors and remote toplevels. The two colocated legacy layout tests are
outside the split repository selection.

The [probe](processes.py) ran three times in fresh pairs of processes.
Only the [sender](client.pl) loaded the calling module. The [receiver](server.pl)
had one live WebSocket actor before each exchange. The first guard skipped
zero and selected 42. A separate actor took the 150 ms timeout branch and
reported expiry. Both sent a normal down notification. Before disconnect,
the sender had no remaining route or monitor for the actor. The receiver's
WebSocket actor, PID and owner counts returned from (1, 2, 1) to (0, 1, 0)
each time. Both processes exited 0 on all three runs.

## Standalone confirmation

The unmodified native default runner also exited 0 on Debian 12 arm64 in
108 seconds. It repeated the 1,924 native tests and passed WebSocket origins
and HTTP visitor ownership at the original deadlines. Do not add these repeats
to the table. Docker denied the first bind mount before startup (exit 125).
The successful run streamed the two committed inputs into an isolated container.
Use the image ID in results.json from the parent of the candidate repositories.

```sh
{ git -C swi-prolog-node archive --prefix=node/ HEAD
  git -C trinity-demonstrator archive --prefix=fixtures/ HEAD examples
} | docker run --rm -i --network none --entrypoint /bin/bash \
    -e WP_ASSET_ROOT=/tmp/fixtures "$image" -c \
    'set -eu; cd /tmp; tar -ixf -; cd node; swipl --version; ./tools/test.sh'
```

## F1-HTTP

**Open · Operator and native maintainer.** On macOS, the native runner
`./tools/test.sh ORIGINS` passed. `./tools/test.sh VISITORS` exited 1 after
five seconds twice (second run directly via Python). The expected HTTP 400
on the invalid owner case at line 65 timed out. A sample of the test server
showed `pl_gethostname` waiting in `getaddrinfo`. SWI's default HTTP error
page footer calls this predicate.

A diagnostic run allowing 65 seconds for client requests passed in 35.85 s.
A second control kept the original five-second deadline and supplied only
a static footer via SWI's [http_address hook](http-address.pl). It passed
in about two seconds. Neither control changes the candidate or counts as
a default macOS pass. To reproduce the second control from the native checkout,
set `evidence` to this directory's absolute path.

```sh
tmp=$(mktemp -d)
printf '%s\n' '#!/bin/sh' 'exec swipl -f "$evidence/http-address.pl" "$@"' > "$tmp/swipl"
chmod +x "$tmp/swipl"
export evidence
SWIPL="$tmp/swipl" ./tools/test.sh VISITORS
```

Before F1 sign-off, verify hostname resolution on each supported deployment
target, repeat the standard visitor check with the original five-second
deadline, and record the result. If an explicit footer becomes part of a
supported configuration, document it and retest that configuration.
