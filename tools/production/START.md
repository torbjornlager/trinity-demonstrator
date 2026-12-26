# Trinity 1.0

Install threaded SWI-Prolog 11.0.4. From this directory run

    WP_LOCAL_WEB_OPEN=no swipl -q -f none -s Deployment/start_local_web.pl

Open the printed Studio URL. Stop with Ctrl-C. This is a local demonstration.
Use Deployment/start_node.pl for a configured managed node.
See manifest.json for the source revisions and file digests.

See licenses/notices/README.md for third-party credits and source locations.
Use the separate trinity-wasm-11.0.4-source.tar.gz companion to rebuild
the browser engine or relink a modified library.

## Choose the node languages

The local launcher offers both languages. Managed nodes default to
Portable Web Prolog. Set `WP_LANGUAGES` to `portable`, `swi` or `both`
before startup to override that choice. Restart the node and reload
Studio after changes. Check **Languages** in Admin. Browser-local
SWI-WASM continues to offer both languages.

## Open Admin

In a local installation, select **Admin** (the shield beside the node
menu) to open the hosting node’s console in a new tab. Check **Node**
and **Profile** before making changes. With **SWI-WASM** selected,
Admin still manages the server hosting Studio. To inspect another
node, open its Studio first.

If the shield is absent, as in the original 1.0 archive, replace
`/studio` and any query string with `/admin` on the same local address.
On managed installations use the Admin URL supplied by the operator.
Opening the console grants no additional permissions.

To start or stop local nodes, use the private **Admin** link printed
by the launcher. It opens the Discovery Hub with a token. Keep that
link private.
