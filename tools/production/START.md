# Trinity 1.0 RC2 managed candidate

Install threaded SWI-Prolog 11.0.4. From this directory run

    WP_LOCAL_WEB_OPEN=no swipl -q -f none -s Deployment/start_local_web.pl

Open the printed Studio URL. Stop with Ctrl-C. This is a local demonstration.
Use Deployment/start_node.pl for a configured managed node.
See manifest.json for the source revisions and file digests.

See licenses/notices/README.md for third-party credits and source locations.
Use the separate trinity-wasm-11.0.4-source.tar.gz companion to rebuild
the browser engine or relink a modified library.
