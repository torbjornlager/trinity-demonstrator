# Browser node activity

The Studio terminal reports a successful SWI-WASM session open to its same-origin serving node via an empty POST to `/browser-node-ready`. The Activity tab displays **SWI-WASM loaded** under the browser transport. The event also reaches History when `WP_ACTIVITY_DIR` is enabled. Query text, source, result data and credentials are omitted. Disabling interaction logging, using a purely static Studio with no serving node, or failing to open the browser node produces no report. A failed report does not affect the terminal.

This is a browser-reported event. It does not prove that a node is still running or identify a unique visitor. A fresh session can report another load. Shell replacement within the session does not count. The server caps these reports at 60 per node per minute, independently of the query budget.
