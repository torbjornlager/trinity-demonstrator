# R5 · Managed installation passed

On 24 December 2026 the local Docker test ran from 11:03:22 to 11:03:48 UTC
(26.6 seconds). The clean Debian 12 arm64 container had threaded SWI-Prolog
11.0.4, no mounts and no source checkout. The runtime image ID was
`sha256:034d9c7590f048b5d819424e417f3a65d93d0b8ff7458cb493f5bf411fb6d98c`.
This tests the managed launcher in START.md on a loopback port.

Both release archives matched [R4](../r4/verified-release.json). Only Trinity
was installed. Its in-container SHA-256 was
`c31c1fa6fa3ccc2f4ec421296a398c0f2bb23074904e79d41e79a4a124a7a221`.
The [installed manifest](manifest.json) matched the R4 extraction byte for byte
(SHA-256 `581afc5e812b03c251ac17e9638145a57c49e1b9dead561d5658956d7421eb87`).
All 320 listed files passed. Use its inputs for revision identity because
/version reports unknown for Git in an installation without .git.

[Fresh Chrome runs](results.json) returned the expected native version,
protocol 1 and Web Prolog 0.2.0 both times. Studio selected SWI-WASM and
returned version 110004 with 42 before restart and 54 after. Both smoke
commands exited 0. Both shutdowns logged “Drained; stopping.” Final exit was 0.

## Repeat from this directory

Use a local runtime image as above with sh, tar and sha256sum. Set RELEASE
to the absolute release directory. Use Node 22 with Playwright 1.61 available
via NODE_PATH and installed Chrome. Wait for “Node up” at each startup.

```sh
set -e
(cd "$RELEASE" && shasum -a 256 -c SHA256SUMS)
sh start.sh "$RELEASE/trinity-1.0.tar.gz"
docker logs trinity-r5
docker cp trinity-r5:/opt/trinity/manifest.json /tmp/trinity-r5-installed.json
cmp manifest.json /tmp/trinity-r5-installed.json
python3 -c 'import json; [print(v+"  "+k) for k,v in json.load(open("manifest.json"))["files"].items()]' |
  docker exec -i -w /opt/trinity trinity-r5 sha256sum -c -
node smoke.cjs 7
docker restart -t 20 trinity-r5
sleep 2
node smoke.cjs 9
docker stop -t 20 trinity-r5
docker logs -t trinity-r5
docker inspect -f '{{.State.ExitCode}} {{json .Mounts}}' trinity-r5
docker rm trinity-r5
```
