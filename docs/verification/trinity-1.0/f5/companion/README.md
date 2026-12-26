# Trinity · SWI-WASM 11.0.4 source companion

This is the engine source for swi-wasm-node 0.2.4 at
40fde19e44bbdf02e461c9a8ad43ecad52fe81f3. browser/ contains the
Git export except for web/swipl-bundle.js. inputs/ contains SWI-Prolog
(including packages), PCRE2 and zlib in their original source archives.
inputs/preload.tar.gz is a separate binary input, the original 333-file
Prolog preload tree. It contains compiled libraries and boot data. The
corresponding Prolog sources are in inputs/source.tar.gz.
See browser/dependencies/swi-wasm.json for upstream URLs and hashes,
browser/third_party and notices/ for licence texts and the source headers
for individual terms.

## Rebuild

Use a POSIX shell, Python 3.9+, Node 22, Docker with Linux containers
and several GB of free space. Run these commands from the extracted
trinity-wasm-source directory. All source inputs are local.
Docker needs network access for the pinned Emscripten 6.0.13 image
and distribution packages unless its prerequisite layers are cached.
The browser's original tools/build_engine.sh downloads sources. Use the
top-level build.sh instead. The reference target was tested on arm64.

    shasum -a 256 -c SHA256SUMS
    sh build.sh reference

The reference build recompiles the engine, uses SOURCE_DATE_EPOCH for
the original compiler date, restores the original Prolog preload before
the final link, tests engine version 110004 and writes
reference.js only if its SHA-256 equals the reviewed digest
4ebd0b90efb974fef7e43d9c71f95fe90e938eb4ddcf7824e3a3db35f3365661.
The compiler image digest is pinned in browser/tools/engine.Dockerfile.
Host architecture and unpinned apt packages may affect future builds.

## Compile entirely from source

    sh build.sh fresh

This builds fresh.js without using inputs/preload.tar.gz. Use it when
editing Prolog sources. The version check still runs. Expect a different
digest because the compiler embeds its build time and the QLFs include
temporary paths and ordering that can vary between runs. Reference mode
is for recreating the shipped bytes, fresh mode for rebuilding all inputs.

## Relink an edited ISUB

    tar -xOf inputs/source.tar.gz swipl-11.0.4/packages/nlp/isub.c > local-isub.c

Edit local-isub.c. For a test only, change the single return 1.0; statement
for two empty strings to return 0.875; and mark your change with a dated
comment. Then run the following commands.

    sh build.sh modified
    node -e "require('./modified.js')({arguments:['-q']}).then(e=>console.log(e.prolog.query(\"use_module(library(isub)),isub:isub('','',true,D)\").once()))"

Expect D = 0.875 with the test edit and 1 with reference.js. The modified
target copies your C file over the original before compilation and checks
the engine version without imposing the reference hash. For broader edits,
adapt the Dockerfile and build script in a working copy. To try either
engine locally, copy the chosen JS file to browser/web/swipl-bundle.js.
Keep experimental outputs separate from release artifacts.
