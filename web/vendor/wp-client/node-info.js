/* Node announcements and node references: the profile, sandbox and auth mode a
   node announces in /node_info, the transport its profile allows, their
   labels, the node's Prolog system, hints for nodes that need sign-in, node labels for addresses (N1 to N7, also on their loopback ports),
   and whether a pid's node is this page's own node. Pure functions with no
   DOM, shared by the demonstrator, Web Prolog Studio and Node tests. Moved
   from web/demonstrator.html with unchanged behaviour; see
   docs/EDITOR_UI_PLAN.md (phase 5). Addresses are read with the browser
   runtime's helpers and transport ranks come from examples.js, so the module
   is made from both: in a browser on load, from SwiWasmNode.helpers and
   WPClient.examples loaded before it; under Node with create(helpers, examples). */
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = {create: factory};
  else {
    root.WPClient = root.WPClient || {};
    root.WPClient.nodeInfo = factory(root.SwiWasmNode.helpers, root.WPClient.examples);
  }
}(typeof window !== 'undefined' ? window : this, function(helpers, examples) {
  'use strict';

  var normalizeNodeUrl = helpers.normalizeNodeUrl;
  var isLoopbackHost = helpers.isLoopbackHost;
  var transportModeRank = examples.transportModeRank;

  // Announced profile, auth mode and sandbox mode.

  function normalizeAnnouncedNodeProfile(profile) {
    if (profile === "workbench") {
      return "workbench";
    }
    if (profile === "relation") {
      return "relation";
    }
    if (profile === "isobase" || profile === "stateless") {
      return "stateless";
    }
    if (profile === "isotope" || profile === "session") {
      return "isotope";
    }
    return "actor";
  }

  function normalizeAnnouncedNodeAuthMode(mode) {
    if (mode === "private") {
      return "private";
    }
    if (mode === "dev" || mode === "development") {
      return "dev";
    }
    return "open";
  }

  function normalizeAnnouncedSandboxMode(mode) {
    if (mode === "blacklist") {
      return "blacklist";
    }
    if (mode === "whitelist" || mode === "on" || mode === "demo" || mode === "strict") {
      return "whitelist";
    }
    return "off";
  }

  // The transport an announced (normalized) profile gives, and what it allows.

  function effectiveTransportProfile(announcedProfile) {
    if (announcedProfile === "workbench") {
      return "actor";
    }
    if (announcedProfile === "relation") {
      return "stateless";
    }
    return announcedProfile;
  }

  function isTransportModeAllowed(mode, announcedProfile) {
    return transportModeRank(mode) <= transportModeRank(effectiveTransportProfile(announcedProfile));
  }

  function highestAllowedInteractiveTransportMode(announcedProfile) {
    if (isTransportModeAllowed("actor", announcedProfile)) {
      return "actor";
    }
    if (isTransportModeAllowed("isotope", announcedProfile)) {
      return "isotope";
    }
    return "stateless";
  }

  // Labels.

  function transportModeLabel(mode) {
    if (mode === "actor") {
      return "ACTOR";
    }
    if (mode === "isotope") {
      return "ISOTOPE";
    }
    return "ISOBASE";
  }

  // A remote node's profile; the demonstrator labels its browser node itself.
  function nodeProfileLabel(announcedProfile) {
    if (announcedProfile === "workbench") {
      return "WORKBENCH";
    }
    if (announcedProfile === "relation") {
      return "RELATION";
    }
    if (announcedProfile === "actor") {
      return "ACTOR";
    }
    if (announcedProfile === "isotope") {
      return "ISOTOPE";
    }
    return "ISOBASE";
  }

  function nodeAuthLabel(authMode) {
    if (authMode === "private") {
      return "PRIVATE";
    }
    if (authMode === "dev") {
      return "DEV";
    }
    return "OPEN";
  }

  function principalSummaryLabel(principalId, executionAuthorized) {
    var label = principalId || "anonymous";
    if (/^anon:visitor:/.test(label)) label = "anonymous";
    return executionAuthorized ? label : (label + " (no execution access)");
  }

  // The node's Prolog system, from the versions /version reports
  // ({swipl, trealla, gprolog}, empty when absent) and the node's label.
  function runtimeName(versions, nodeLabel, browser) {
    if (!browser && nodeLabel === "N7") return "ECLiPSe Prolog";
    if (browser || versions.swipl) {
      return "SWI-Prolog";
    }
    if (versions.gprolog) return "GNU Prolog";
    return versions.trealla ? "Trealla Prolog" : "Prolog";
  }

  function runtimeUrl(name) {
    if (name === "ECLiPSe Prolog") return "https://eclipseclp.org/";
    if (name === "GNU Prolog") return "https://www.gprolog.org/";
    return name === "Trealla Prolog"
      ? "https://github.com/trealla-prolog/trealla-prolog"
      : (name === "SWI-Prolog"
          ? "https://www.swi-prolog.org/" : "https://trinity.elfenbenstornet.se/");
  }

  function runtimeVersion(name, versions) {
    if (name === "GNU Prolog") return versions.gprolog;
    return name === "Trealla Prolog"
      ? versions.trealla : versions.swipl;
  }

  // What to do when a node's auth mode refuses the browser's requests.
  function privateAuthHint(ownerLogin, loginUrl) {
    if (ownerLogin) return "Owner login is required for this local preview.";
    if (loginUrl) return "Sign in to the node in the other tab, then choose Reconnect.";
    return "Node auth is PRIVATE. Browser requests need proxy-injected identity headers.";
  }

  function devAuthHint() {
    return "Node auth is DEV. Only localhost browser requests are auto-authenticated.";
  }

  // Node references: this page's node is its configured node (or its own
  // origin) and the canonical address the node announces as self_url.

  function currentNodeReferenceUrls(nodeBase, selfUrl) {
    var refs = [];
    var current = normalizeNodeUrl(nodeBase);
    var canonical = normalizeNodeUrl(selfUrl || "");
    if (current) {
      refs.push(current);
    }
    if (canonical && (!current || canonical.href !== current.href)) {
      refs.push(canonical);
    }
    return refs;
  }

  function sameNodeReference(node, ref) {
    if (!node || !ref) {
      return false;
    }
    if (node.protocol !== ref.protocol) {
      return false;
    }
    if (!samePort(node, ref)) {
      return false;
    }
    if (node.hostname === ref.hostname) {
      return true;
    }
    if (isLoopbackHost(node.hostname) && isLoopbackHost(ref.hostname)) {
      return true;
    }
    return false;
  }

  function samePort(a, b) {
    var pa = a.port || "";
    var pb = b.port || "";
    if (pa === pb) {
      return true;
    }
    if (pa === "" && pb === "") {
      return true;
    }
    return false;
  }

  function isLocalNode(nodeUrl, nodeBase, selfUrl) {
    var node = normalizeNodeUrl(nodeUrl);
    var refs = currentNodeReferenceUrls(nodeBase, selfUrl);
    if (!node) {
      return false;
    }
    if (refs.some(function(ref) { return sameNodeReference(node, ref); })) {
      return true;
    }
    return false;
  }

  // Node labels: N1 to N7 by host name, and the local deployment's loopback ports.

  function loopbackNodeLabel(nodeUrl) {
    var normalized = normalizeNodeUrl(nodeUrl);
    var port;
    if (!normalized || !isLoopbackHost(normalized.hostname)) {
      return null;
    }
    port = normalized.port || (normalized.protocol === "https:" ? "443" : "80");
    if (port === "3051") {
      return "N1";
    }
    if (port === "3052") {
      return "N2";
    }
    if (port === "3053") {
      return "N3";
    }
    if (port === "3054") {
      return "ADMIN";
    }
    if (port === "3055") {
      return "N4";
    }
    if (port === "3056") {
      return "N5";
    }
    if (port === "3057") {
      return "N6";
    }
    return null;
  }

  function nodeLabelForUrl(nodeUrl) {
    var normalized = normalizeNodeUrl(nodeUrl);
    var label;
    if (!normalized) {
      return "CURRENT";
    }
    label = loopbackNodeLabel(normalized.href);
    if (label) {
      return label;
    }
    label = normalized.hostname.split(".")[0] || normalized.hostname;
    if (label === "admin") {
      return "ADMIN";
    }
    if (/^n[0-9]+$/i.test(label)) {
      return label.toUpperCase();
    }
    return normalized.host;
  }

  return {
    normalizeAnnouncedNodeProfile: normalizeAnnouncedNodeProfile,
    normalizeAnnouncedNodeAuthMode: normalizeAnnouncedNodeAuthMode,
    normalizeAnnouncedSandboxMode: normalizeAnnouncedSandboxMode,
    effectiveTransportProfile: effectiveTransportProfile,
    isTransportModeAllowed: isTransportModeAllowed,
    highestAllowedInteractiveTransportMode: highestAllowedInteractiveTransportMode,
    transportModeLabel: transportModeLabel,
    nodeProfileLabel: nodeProfileLabel,
    nodeAuthLabel: nodeAuthLabel,
    principalSummaryLabel: principalSummaryLabel,
    runtimeName: runtimeName,
    runtimeUrl: runtimeUrl,
    runtimeVersion: runtimeVersion,
    privateAuthHint: privateAuthHint,
    devAuthHint: devAuthHint,
    currentNodeReferenceUrls: currentNodeReferenceUrls,
    sameNodeReference: sameNodeReference,
    samePort: samePort,
    isLocalNode: isLocalNode,
    loopbackNodeLabel: loopbackNodeLabel,
    nodeLabelForUrl: nodeLabelForUrl
  };
}));
