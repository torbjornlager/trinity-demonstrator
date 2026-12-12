/* Web Prolog Studio on the home node of a local Prolog Web: say that this tab
   is open, so that the hub page draws the browser node in its network
   (docs/LOCAL_WEB_PLAN.md §10, thread 2; slice 4).

   The hub page and this Studio share the home node's origin, so a
   BroadcastChannel reaches the hub page's tabs and nothing else. The Studio
   says it is open every four seconds and when the hub page asks, and that it
   has gone when the tab closes. The browser node's traffic itself is seen by
   the nodes it talks to (Deployment/local_web_traffic.pl). */
(function(root) {
  'use strict';
  var host = root.TrinityHost;
  var channel, timer;

  function onHomeNode() {
    try {
      return !!host && !!host.localWebHub && new URL(host.localWebHub).origin === root.location.origin;
    } catch (error) {
      return false;
    }
  }

  function say(open) {
    try { channel.postMessage({type: 'studio', open: open}); } catch (error) { /* the channel has closed */ }
  }

  if (typeof root.BroadcastChannel !== 'function' || !onHomeNode()) return;
  channel = new root.BroadcastChannel('local-prolog-web');
  channel.onmessage = function(event) {
    if (event.data && event.data.type === 'hello') say(true);
  };
  say(true);
  timer = root.setInterval(function() { say(true); }, 4000);
  root.addEventListener('pagehide', function() {
    root.clearInterval(timer);
    say(false);
  });
}(typeof window !== 'undefined' ? window : this));
