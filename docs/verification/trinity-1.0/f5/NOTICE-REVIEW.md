# RC1 third-party notice review · 25 December 2026

Scope is the Trinity archive recorded in [the refresh](../studio-refresh/verified-release.json).
Babel has a separate payload and needs its own review before distribution.
All supplemental texts are [staged for inclusion](notices/). The RC archive
does not yet contain this directory.

## Verified against the extracted archive

* All 20 WOFF2 files identify IBM Plex Mono, IBM Corp. 2017 and the SIL
  Open Font License URL in their name tables (fontTools IDs 1, 0 and 14).
  Five files each cover Light, Regular, Medium and SemiBold.
* Native LICENSE and the browser LICENSE, SWI-Prolog, PCRE2 and zlib texts
  match the respective pinned commits byte for byte.
* npm distribution files match the shipped jQuery 3.7.1, Bootstrap 5.3.3,
  Vue 3.5.38, @tabler/core 1.4.0, jQuery Terminal 2.45.2 (JS and CSS) and
  globe.gl 2.46.2 files. CodeMirror JS, CSS, placeholder and XML mode
  match [cdnjs 5.65.16](https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.16/codemirror.min.js).
* Both elk.bundled.js and ELK-LICENSE.md match elkjs 0.12.1. Retain the
  EPL text and provide the [matching elkjs source](https://github.com/kieler/elkjs/tree/624ae90aa37110033a8af59c5ccbb292708b4317)
  alongside the distribution information.
* The globe.gl source map contains two first-party entries and 223
  dependency entries. All 223 match npm sources in 37 packages. Versions
  are source matches, not a reconstruction of the upstream lockfile.
  The [combined notices](notices/globe-dependencies.txt) include h3-js
  LICENSE and NOTICE. Preserve the embedded Helvetiker font notice too.
* [Terminal credits](notices/terminal-components.txt) reproduce the shipped
  header credits with MIT text, emoji-regex 9.0.0's npm licence and
  [BSD 3-Clause text](https://github.com/spdx/license-list-data/blob/main/text/BSD-3-Clause.txt)
  for Caret and sprintf.js. The BSD wording follows the declared licence
  family. It was not recovered from those historical plugin releases.

## Repeat the bundle check

Run `python3 check_bundles.py /path/to/extracted/trinity` with curl and
npm registry access. It checks recorded package digests, the two bundled
scripts, ELK licence, source map contents and combined notice text without
installing or executing dependency code. Use `--write` only to regenerate
the combined text after reviewing [the pinned inputs](source-matches.json).

## Terminal attribution follow-up

**Timers.** Credit Blair Mitchelmore, jQuery.timers, WTFPL. The
[historical 1.2 source](https://github.com/mgaert/jquery-timers/blob/3d21ef5c71579cff5d71914458ee6717b7c31a1c/jquery.timers.js)
names the author and links Sam Hocevar's WTFPL page. It shares the timer API
and storage conventions of Terminal's adapted code. The maintained
[repository licence](https://github.com/mgaert/jquery-timers/blob/b35aea4fb03139410592a0dfab41909b4823ac5f/LICENSE)
supplies [version 2](notices/jquery-timers-WTFPL.txt). Retain the Terminal
header. The historical header does not number the licence, and the later
fork's MIT alternative is not the basis for this attribution.

**Broken image.** Preserve “broken image by Sophia Bai from the Noun Project
(CC-BY)”. The [original Terminal change](https://github.com/jcubic/jquery.terminal/commit/7ddc3d053099d1a7f62aeb7020de26b38c81ab03)
on 29 October 2019 includes the SVG and this credit. Neither that change
nor [issue 522](https://github.com/jcubic/jquery.terminal/issues/522) identified
the asset URL or licence version in this review. Do not assign a guessed
version. Prefer replacing the fallback SVG with an original icon if the
source cannot be confirmed. Test broken images in Terminal and its pager
and compare the resulting JS and package digests.

## WASM engine follow-up

The [engine pin](engine-pin.json) comes from swi-wasm-node e6f7186.
Two runs of the following check produced identical [inventories](engine-inventory.json).
Use the extracted RC and local build image with Docker, Node and Python 3.

```sh
python3 check_engine.py /path/to/trinity trinity-wasm:1104 > /tmp/engine-check.json
cmp engine-inventory.json /tmp/engine-check.json
```

The packaged JS matches the image's single-file engine. The SWI-Prolog
11.0.4, PCRE2 and zlib source archives match all three pinned digests.
Ninja's final link lists 24 archives. These are linker inputs, not evidence
that every function survived optimisation. The preload tree contains 333
files, including 269 QLFs. Startup alone misses libraries loaded on demand.

* **ISUB** is a confirmed part of this binary. The probe loaded library(isub),
  checked the foreign library registration and returned similarity 1 for
  identical words. The source archive's packages/nlp/isub.c identifies LGPL
  version 2 or later. Keep the [header](notices/wasm/component-headers.txt)
  and [licence](notices/wasm/LGPL-2.txt). Before publishing, verify a
  corresponding source and relinking procedure against the reviewed build.
* **CLP(Q,R)** has 24 preloaded QLFs. Of these, 23 corresponding source
  headers contain GPL version 2 or later with a special linking exception.
  The highlight module has a separate permissive header. Retain the
  [exceptions and credits](notices/wasm/CLPQR.txt) and [GPL text](notices/wasm/GPL-2.txt).
  Include the matching sources in the distribution plan.
* **Other inputs** include clib, HTTP, semantic web, PCRE, SGML, JSON, NLP
  and zlib. The build uses LibBF with GMP disabled and Emscripten 6.0.13
  with LZ4. Staged [additional notices](notices/wasm/) cover Emscripten,
  musl, MiniLZ4 and selected upstream headers. Double Metaphone cites
  Perl's terms. Verify the applicable text, Snowball's historical
  libstemmer notices and the remaining bundled source credits before sign-off.

## Open before publication

Keep the current RC unchanged during endurance testing. Assemble a source
companion from the three [pinned archives](engine-pin.json), the
[engine build recipe](https://github.com/torbjornlager/swi-wasm-node/blob/e6f718681be485d837ec40bfde07bd700249e716/tools/engine.Dockerfile)
and matching toolchain. Verify offline source availability and a rebuild
with a locally modified library. Obtain distribution review covering the
linking and source terms. Resolve the icon and remaining credits, confirm
the ELK source pointer, package the notices and rerun affected checks.
This is engineering evidence, not legal clearance.
