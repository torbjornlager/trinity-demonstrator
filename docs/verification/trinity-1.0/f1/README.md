# F1 · Deployment boundary

25 December 2026 · Studio `e1088f0` · native `991332c` · browser `e6f7186`

**Passed for private managed use.** Codex ran the tests below. On
25 December 2026 the project owner explicitly approved all three private
profiles in the release review. This decision does not authorize deployment
or public hosting. The tested artifact is the
[Studio refresh](../studio-refresh/README.md).

## Approved support and review record

| Managed profile | User workflow | Qualification | Reviewer and decision |
| --- | --- | --- | --- |
| ISOBASE | Submit stateless queries over HTTP | Private startup, node metadata, native call and access tests | Project owner · approved 25 Dec 2026 |
| ISOTOPE | Use a stateful HTTP toplevel and page through answers | Private startup, native session policy, visitor ownership fixture | Project owner · approved 25 Dec 2026 |
| ACTOR | Use WebSocket sessions, actors and statecharts | Private startup, actor ownership and quota tests, WebSocket origin fixture | Project owner · approved 25 Dec 2026 |

The SWI-WASM browser runs locally. A remote request from that browser
has the permissions of its session on the destination node. The
`relation` startup option and unrestricted public hosting are outside
this approved set. The local demonstration launcher is for one trusted
workstation. Its launch and administration privileges stay on that machine.

## Which settings apply?

The [operator manual](../../../ADMIN-DEPLOYMENT-MANUAL.public.md) describes
a particular public installation. Its n1, n2, n3 and n4 correspond to the
three profiles above, with ACTOR on both n3 and n4. Its public routes,
hostnames, shared databases and source origins belong to that site.
The [native report](https://github.com/torbjornlager/swi-prolog-node/blob/991332c/docs/SECURITY_REPORT.md)
describes the demonstrator's open execution, network trust and limitations
in sections 3–7 and 9. Neither document constitutes approval to expose a
new installation. The public installation was not changed or tested here.

For managed use, run the packaged `Deployment/start_node.pl` with
`WP_AUTH=private` and an explicit `WP_PROFILE`. The operator controls the
node, configures identities and capabilities, sets limits, chooses shared
data and reviews allowed peers and source origins. Users get only the
capabilities granted to their principal. The default authenticated grant
is empty. An anonymous client can read node metadata without permission
to execute code. Do not assign operator privileges or internal transport
rights to ordinary users.

Keep administration local. Restrict direct access to the backend and use
a trusted TLS proxy for remote users. The proxy must remove client-supplied
identity and capability headers before setting its own. Set the public URL
to the externally visible origin. Allow only intended browser origins and
source providers. An origin check does not authenticate a principal.
Treat every process on a trusted peer network as part of the trust boundary.
Keep unrelated tenants off it. Configure peer permissions explicitly.
This review makes no claim of mutual TLS, public multi-tenant isolation or
protection against resource exhaustion.

### Managed defaults observed in all three configurations

| Setting | Value |
| --- | --- |
| Sandbox / call timeout | blacklist / 10 s |
| Concurrent calls | 3 |
| Rate window | 60 s |
| Call requests / session spawns per window | 120 / 120 |
| Term text / source text | 32,768 / 131,072 bytes |
| Actor stack / call inferences | 268,435,456 bytes / 1,000,000,000 |
| Actor ceiling | 10,000 |
| Interaction logs | 52,428,800 bytes per file, 5 backups |

These values are launcher settings, not measured capacity. Apply container
and host budgets independently. Test fixtures use smaller limits to exercise
admission and recovery.

## Evidence and reproduction

* The [profile smoke test](profiles.py) ran the installed launcher with
  `WP_CHECK=1`, started each profile, verified SWI 11.0.4 and the private
  profile in `/node_info`, checked the anonymous execution flag was false,
  and verified exit 0 after termination. No user credentials were provisioned.
* On Debian 12 arm64, SWI 11.0.4, the native runner passed **1,225 numbered
  tests (1,891 cases)** and both Python fixtures in 122.892 seconds,
  exit 0. T4 includes private principal access, HTTP session and actor
  ownership, per-window call, spawn and command quotas, and actor capacity
  recovery. The ACTOR origin fixture uses loopback, open authentication
  and a test partner origin. The ISOTOPE visitor fixture uses anonymous
  visitors, open authentication, cache size 8, two in-flight calls and
  20 calls per window. These isolated tests exercise the documented
  protocol behaviours. They do not certify a particular proxy or identity
  provider.
* On macOS arm64, run `./tools/test.sh ORIGINS` followed by three
  `./tools/test.sh VISITORS` invocations from the pinned native checkout.
  Two batches exited 0. Origins took 1.671 and 0.490 seconds. Visitor
  runs took 1.589, 1.802, 2.804, 0.897, 1.079 and 2.108 seconds.
  The original five-second client timeout and SWI footer were unchanged.
  SWI obtained the host name and the OS resolved both it and localhost.
  This satisfies the [R2 retest](../r2/README.md#f1-http) on this host.
  The original DNS delay may recur on a misconfigured target.
* The runtime-only image lacked Python. A network-disabled container
  without a hostname entry also failed the resolution prerequisite.
  Use the R2 qualification image with Python and map its own hostname
  to loopback. Keep the network disabled. No timeout or source patch
  was used.

Use the clean sibling checkouts in SRC, the archive directory OUT and the
absolute path to this evidence directory E. The commands require Docker.

```sh
image=sha256:0924ae698016e78da684f91f5846081aaa13ed0238deb11f8e8aa49c2576f00e
isolated() {
  docker run --rm -i --network none --hostname trinity-f1 \
    --add-host trinity-f1:127.0.0.1 --entrypoint /bin/bash \
    -e WP_ASSET_ROOT=/tmp/fixtures "$image" -c "$1"
}
{ git -C "$SRC/swi-prolog-node" archive --prefix=node/ HEAD
  git -C "$SRC/trinity-demonstrator" archive --prefix=fixtures/ HEAD examples
} | isolated 'set -eu; cd /tmp; tar -ixf -; cd node; swipl --version
python3 -c "import socket;assert socket.getaddrinfo(socket.gethostname(),None)"
./tools/test.sh T4_NATIVE'
tar czf - -C "$E" profiles.py -C "$OUT" trinity-1.0.tar.gz |
  isolated 'set -eu; cd /tmp; tar xzf -; tar xzf trinity-1.0.tar.gz
  cd trinity; python3 ../profiles.py'
```
