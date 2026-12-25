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

## Open before publication

* The Terminal header credits Sophia Bai's broken-image icon from the Noun
  Project as CC-BY and jQuery Timers as WTFPL. It gives no version for
  either. Confirm the original terms and icon link before finalising the
  attribution. Preserve the original header.
* Confirm the ELK source pointer and the licence inventory for code compiled
  into the WASM engine. Matching the supplied licence files alone does not
  identify every compiled component.
* Include the reviewed notices in the final distribution and verify that
  they survive packaging. Repeat archive and affected installation checks.
