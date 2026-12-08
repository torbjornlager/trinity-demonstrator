/* Web Prolog Studio's node: which node the page runs queries on, and what that
   node announces. As in the demonstrator, ?node=swi-wasm (or the older
   swi-wasm-2) chooses the browser node, and so does a static build without a
   configured node; otherwise the page uses its own node (TrinityHost.nodeBase).
   announce() reads the node's /node_info and /version as the demonstrator's
   fetchNodeInfo and fetchPortalVersion do, and returns the node's state with
   the log lines the demonstrator writes for it (applyAnnouncedNodeProfile,
   applyAnnouncedNodeAuthMode and applyAnnouncedPrincipalInfo). describe()
   gives the labels the page shows. No DOM and no Vue. */
(function(root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.WPStudio = root.WPStudio || {components: {}};
    root.WPStudio.node = api;
  }
}(typeof window !== 'undefined' ? window : this, function(root) {
  'use strict';

  var BROWSER_NODES = ['swi-wasm', 'swi-wasm-2'];

  function choose(host, search) {
    var node = new URLSearchParams(search || '').get('node') || host.defaultNode;
    if (BROWSER_NODES.indexOf(node) >= 0 || !host.nodeBase) return 'browser';
    return 'remote';
  }

  function getJson(host, fetchJson, path) {
    return fetchJson(host.endpoint(path), {credentials: host.credentials, headers: {Accept: 'application/json'}})
      .then(function(response) {
        if (!response.ok) {
          var error = new Error(response.status + ' ' + response.statusText);
          error.status = response.status;
          throw error;
        }
        return response.json();
      });
  }

  // The remote node's state, starting from the demonstrator's defaults.
  function announce(options) {
    var host = options.host;
    var nodeInfo = options.nodeInfo;
    var fetchJson = options.fetch || function(url, init) { return fetch(url, init); };
    var logs = [];
    var state = {
      kind: 'remote',
      available: false,
      selfUrl: '',
      profile: 'actor',
      auth: 'open',
      sandbox: 'off',
      principalId: 'anonymous',
      principalExecution: !host.isStatic || !host.nodeBase,
      versions: {swipl: '', trealla: '', gprolog: ''}
    };
    function log(kind, message) { logs.push([kind, message, 'transport']); }
    function applyAuth(mode) {
      var normalized = nodeInfo.normalizeAnnouncedNodeAuthMode(mode);
      if (normalized !== state.auth) {
        state.auth = normalized;
        log('ui', 'Node auth: ' + nodeInfo.nodeAuthLabel(normalized) + '.');
        if (normalized === 'private') log('warn', nodeInfo.privateAuthHint(host.ownerLogin, host.loginUrl));
        else if (normalized === 'dev') log('warn', nodeInfo.devAuthHint());
      }
    }
    var info = getJson(host, fetchJson, '/node_info').then(function(json) {
      var id, execution;
      state.available = true;
      if (json && typeof json.self_url === 'string') state.selfUrl = json.self_url;
      if (json && typeof json.profile === 'string') {
        state.profile = nodeInfo.normalizeAnnouncedNodeProfile(json.profile);
        if (state.profile === 'workbench') log('ui', 'Node announces ' + nodeInfo.nodeProfileLabel(state.profile) + '.');
      }
      if (json && typeof json.sandbox === 'string') state.sandbox = nodeInfo.normalizeAnnouncedSandboxMode(json.sandbox);
      if (json && typeof json.auth === 'string') applyAuth(json.auth);
      if (json && Object.prototype.hasOwnProperty.call(json, 'principal_execution')) {
        id = json.principal_id ? String(json.principal_id) : 'anonymous';
        execution = !!json.principal_execution;
        if (id !== state.principalId || execution !== state.principalExecution) {
          state.principalId = id;
          state.principalExecution = execution;
          log('ui', 'Principal: ' + nodeInfo.principalSummaryLabel(id, execution) + '.');
          if (!execution) log('warn', 'Current principal is not authorized for node execution.');
        }
      }
    }).catch(function(error) {
      // As the demonstrator: marked private without the auth log line.
      if (error && error.status === 401 && host.isStatic) state.auth = 'private';
      if (host.isStatic) log('warn', 'Node connection unavailable: ' + error.message + '. Sign in if required, then Reconnect.');
    });
    var version = getJson(host, fetchJson, '/version').then(function(json) {
      if (json && json.gprolog) state.versions.gprolog = String(json.gprolog);
      if (json && json.trealla) state.versions.trealla = String(json.trealla);
      if (json && json.swipl) state.versions.swipl = String(json.swipl);
    }).catch(function() {});
    return Promise.all([info, version]).then(function() {
      return {state: state, logs: logs};
    });
  }

  // Labels for the header, status bar and terminal greeting.
  function describe(state, host, nodeInfo) {
    var address, label, name, transport, version;
    if (!state || state.kind === 'browser') {
      return {
        browser: true, label: 'SWI-WASM', address: 'browser node', profile: 'actor', transport: 'actor',
        profileLabel: 'ACTOR', runtimeName: 'SWI-Prolog', runtimeUrl: nodeInfo.runtimeUrl('SWI-Prolog'),
        runtimeVersion: '', supported: true
      };
    }
    address = state.selfUrl || host.nodeBase;
    label = nodeInfo.nodeLabelForUrl(address);
    name = nodeInfo.runtimeName(state.versions, label, false);
    version = nodeInfo.runtimeVersion(name, state.versions) || '';
    transport = nodeInfo.effectiveTransportProfile(state.profile);
    return {
      browser: false,
      label: label,
      address: String(address || '').replace(/\/$/, ''),
      profile: state.profile,
      transport: transport,
      profileLabel: nodeInfo.transportModeLabel(transport),
      nodeProfileLabel: nodeInfo.nodeProfileLabel(state.profile),
      runtimeName: name,
      runtimeUrl: nodeInfo.runtimeUrl(name),
      runtimeVersion: version,
      // The three transports; the profiles map onto them.
      supported: transport === 'actor' || transport === 'isotope' || transport === 'stateless'
    };
  }

  return {BROWSER_NODES: BROWSER_NODES, choose: choose, announce: announce, describe: describe};
}));
