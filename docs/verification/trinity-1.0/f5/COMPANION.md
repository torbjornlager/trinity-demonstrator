# SWI-WASM 11.0.4 companion verification

The companion is a separate release asset. Use the
[checksum](companion/trinity-wasm-11.0.4-source.tar.gz.sha256) before
extracting. The [build instructions](companion/README.md) are also at
the root of the archive. Keep the original three source distributions
available alongside the optional binary preload. See the [final distribution review](../final/README.md) for the
updated browser export and verification.

## Create the archive

Run from this directory on the build host. Set BROWSER to the path of a
Git checkout containing swi-wasm-node 40fde19. INPUTS must contain the
original source.tar.gz, p.tar.gz and z.tar.gz listed in [the engine
pin](engine-pin.json). IMAGE is the reviewed engine builder image, whose
output and inputs must pass [check_engine.py](check_engine.py) against
the extracted application before copying its preload tree.

```sh
set -eu
work=$(mktemp -d)
python3 check_engine.py "$RC" "$IMAGE" > "$work/inventory.json"
cmp engine-inventory.json "$work/inventory.json"
container=$(docker create "$IMAGE")
trap 'docker rm "$container" >/dev/null' EXIT
docker cp "$container:/swipl-devel/build.wasm/src/wasm-preload" "$work/preload"
a=trinity-wasm-11.0.4-source.tar.gz
python3 companion/pack.py "$BROWSER" "$INPUTS" "$work/preload" "$a"
shasum -a 256 -c "companion/$a.sha256"
tar xzf "$a"
cd trinity-wasm-source
shasum -a 256 -c SHA256SUMS
```

The Python packer fixes member order, permissions, ownership and timestamps.
The export omits the generated JS engine. No compiled ISUB object is supplied
as a replacement for its source. Reference and modified builds both compile
the C code and use a recorded Prolog preload at the final Emscripten link.
The **fresh** build has no dependency on that preload. Differences observed
in clean builds included the compiler timestamp, boot ZIP timestamp, temporary
paths recorded in QLF headers and ordering within some compiled libraries.

## Historical results · 25 December 2026

These figures describe the earlier e6f7186 export used through RC5.

Two packaging runs produced identical archives of 24,387,408 bytes.
All 94 file checks passed. On macOS arm64 with Linux arm64 Docker and
Node 22.23.4 we ran all three modes from the extracted archive. The
Docker cache supplied prerequisite layers. Each run forced the final
Ninja build. Reference output matched the installed RC by SHA-256 and
byte comparison. The fresh source build passed runtime checks with a
different digest. The edited ISUB returned 0.875 instead of 1 for two
empty strings. All three returned 42 for six times seven.

After following the [three build instructions](companion/README.md),
run `node verify-relink.cjs /path/to/trinity-wasm-source` from this
directory to repeat the checks. See [recorded results](relink-results.json).
The modified C file and compiled test outputs are excluded from the archive.
