# Trinity 1.0 · Release candidate

Trinity brings the Web Prolog editor, statechart editor, terminal, Discovery
Hub and administration tools together with native and in-browser execution.
This SWI-only distribution includes the actor runtime, distributed calls,
sessions and examples. Babel is a separate demonstration.

| Component | Version | Source revision |
| --- | --- | --- |
| Trinity Studio | 1.0 RC3 | b158d1ccf75380a641dbefdf113042e495ed6dbd |
| swi-prolog-node | 0.2.0 | 7d41c019f07157960b2ca51524639a6bd334954b |
| swi-wasm-node | 0.2.4 | bd0f584987e5052bb1bb0b504d3ab615926286bd |

Both engines use SWI-Prolog 11.0.4. The native node speaks protocol 1.
The Studio distribution version is independent of the node versions.

## Language and browser settings

New sessions default to Native SWI-Prolog. Choose Portable Web Prolog
for programs that rely on double-quoted character lists. The language
setting is separate from the browser execution setting, which defaults
to Web Worker. See the [language contract](../r6/CONTRACT.md) before
moving programs between language modes.

On WORKBENCH nodes, Settings offers ACTOR (default), ISOTOPE and
ISOBASE. Switching starts a new session after confirmation. Studio
remembers the choice for the site and keeps your editor text. Actor
examples and statecharts require ACTOR.

## Install on a trusted workstation

Install threaded SWI-Prolog 11.0.4. In a new directory containing the
candidate archive, check its digest before extracting. Stop on any error.

```sh
set -e
echo 'ca56b8459b02e72abc522947a6b77aff6bba7187d9553598b98b5b9776caca1d  trinity-1.0.tar.gz' | shasum -a 256 -c -
tar -xzf trinity-1.0.tar.gz
cd trinity
swipl -q -f none -g 'current_prolog_flag(version,110004),current_prolog_flag(threads,true)' -t halt
WP_LOCAL_WEB_OPEN=no swipl -q -f none -s Deployment/start_local_web.pl
```

Open the printed Studio URL, select SWI-WASM and run
`current_prolog_flag(version,V), X is 6*7.` Expect V = 110004 and X = 42.
Stop the local service with Ctrl-C. The bundled web/manual.html predates
the two language modes. For RC3, follow the [language contract](../r6/CONTRACT.md)
for text handling and the [updated manual](../../../../web/manual.html)
for worked examples.

## Managed upgrades

Use Deployment/start_node.pl with the site's private configuration.
The [approved profiles](../f1/README.md) are ISOBASE for stateless calls,
ISOTOPE for HTTP sessions and ACTOR for WebSocket actors and statecharts.
Keep local workstation privileges off shared services.

Before replacing Studio 2026.12.24, suspend writes, drain sessions and save
the application, configuration and persistent data together. Replace the
whole application tree to keep the browser and native revisions paired.
Retain site configuration outside the tree. Check /readyz, /node_info,
manifest.json, a known database query and the browser query above.
Repeat after restart. If a check fails, follow the [rollback procedure](../f4/README.md).
Clients must reconnect and recreate transient actors and sessions.

## Tested scope and limitations

Testing covered macOS arm64, a clean Debian 12 arm64 managed installation,
desktop Chrome 159 and Playwright WebKit 27.2. Other platforms and physical
mobile browsers remain unqualified. Public execution of untrusted code,
the relation profile and experimental server and supervisor inspection
are outside this release. In packaged installations /version can report
an unknown Git revision. Use the archive digest and manifest for identity.

## Source and notices

Keep licenses/notices/README.md and the other licence files with the
distribution. The [source companion](../f5/COMPANION.md) includes all three
engine source inputs and the instructions for relinking ISUB. Verify
both release files against [the release record](verified-release.json).
