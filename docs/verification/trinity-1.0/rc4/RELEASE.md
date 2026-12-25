# Trinity 1.0 · Release candidate

Trinity brings the Web Prolog editor, statechart editor, terminal, Discovery
Hub and administration tools together with native and in-browser execution.
This SWI-only distribution includes the actor runtime, distributed calls,
sessions and examples. Babel is a separate demonstration.

| Component | Version | Source revision |
| --- | --- | --- |
| Trinity Studio | 1.0 RC4 | 056d41d82afa2a3aef7c1e811572f40398d05c8e |
| swi-prolog-node | 0.2.0 | 7d41c019f07157960b2ca51524639a6bd334954b |
| swi-wasm-node | 0.2.4 | 40fde19e44bbdf02e461c9a8ad43ecad52fe81f3 |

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
echo 'c165bd542971c1ae345ad3bb2fead3ce10d7628a41a49b6c36e8679025e749ba  trinity-1.0.tar.gz' | shasum -a 256 -c -
tar -xzf trinity-1.0.tar.gz
cd trinity
swipl -q -f none -g 'current_prolog_flag(version,110004),current_prolog_flag(threads,true)' -t halt
WP_LOCAL_WEB_OPEN=no swipl -q -f none -s Deployment/start_local_web.pl
```

Open the printed Studio URL, select SWI-WASM and run
`current_prolog_flag(version,V), X is 6*7.` Expect V = 110004 and X = 42.
Stop the local service with Ctrl-C. Open **Help → Web Prolog manual**
for the bundled language reference and examples. The manual opens in
a separate tab. See the [language contract](../r6/CONTRACT.md) for the
comparison between Native SWI-Prolog and Portable Web Prolog.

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
