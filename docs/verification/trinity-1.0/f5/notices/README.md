# Trinity 1.0 · Third-party notices

Keep this directory with the distribution, along with LICENSE,
ATTRIBUTION.md, native/LICENSE and the other directories under licenses/.
Paths below start at the extracted Trinity directory.

## Studio

The text files here cover Bootstrap 5.3.3, CodeMirror 5.65.16, IBM Plex
Mono, jQuery 3.7.1, jQuery Terminal 2.45.2, Tabler 1.4.0, Vue 3.5.38
and globe.gl 2.46.2. globe-dependencies.txt includes H3's NOTICE.
Terminal retains adapted jQuery Timers by Blair Mitchelmore under the
WTFPL. The missing-image SVG is an original Trinity modification.

The ELK licence is web/vendor/studio/js/ELK-LICENSE.md (EPL 2.0).
Source for elkjs 0.12.1, including its build scripts and the exact
distributed bundle, is available at
https://github.com/kieler/elkjs/tree/624ae90aa37110033a8af59c5ccbb292708b4317
and the underlying Eclipse Layout Kernel project is at
https://github.com/eclipse/elk .

## SWI-WASM

The browser licence and upstream SWI, zlib and PCRE2 texts are in
licenses/swi-wasm-node/. SWI-credits.txt identifies contributors by
source path. Additional texts under licenses/notices/wasm/ cover
Emscripten, musl, selected component headers, ISUB (LGPL 2 or later)
and CLP(Q,R) (GPL 2 or later with the included linking exception).
See the companion trinity-wasm-11.0.4-source.tar.gz for corresponding
sources and instructions to rebuild and relink a modified library.

* Double Metaphone by Maurice Aubrey is distributed on Perl's terms.
  See wasm/component-headers.txt and Perl-Artistic.txt for the Artistic
  option. See also https://dev.perl.org/licenses/ .
* Snowball.txt gives the project terms for libstemmer from Snowball.
  See https://snowballstem.org/license.html .
* MiniZip.txt and Info-ZIP.txt accompany the ZIP code in SWI-Prolog.
* MT-BSD.txt accompanies Christian Stigen Larsen's Mersenne Twister.
  See https://github.com/cslarsen/mersenne-twister .
