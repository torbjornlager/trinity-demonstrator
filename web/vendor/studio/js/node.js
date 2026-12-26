/* Web Prolog Studio's node: which node the page runs queries on, and what that
   node announces. As in the demonstrator, ?node=swi-wasm (or the older
   swi-wasm-2) chooses the browser node, and so does a static build without a
   configured node; otherwise the page uses its own node (TrinityHost.nodeBase).
   announce() reads the node's /node_info and /version as the demonstrator's
   fetchNodeInfo and fetchPortalVersion do, and returns the node's state with
   the log lines the demonstrator writes for it (applyAnnouncedNodeProfile,
   applyAnnouncedNodeAuthMode and applyAnnouncedPrincipalInfo). describe()
   gives the labels the page shows, forTerminal() the node with the transport
   chosen on a WORKBENCH node, notes() what the node menu says about the node,
   links() the node menu's links, as the
   demonstrator's header offers them, to the nodes' /studio pages; and
   probeAdmin() the demonstrator's admin-access probe. On a node of a local
   Prolog Web (TrinityHost.localWebHub, docs/LOCAL_WEB_PLAN.md) localNodes()
   reads the nodes the local hub lists, which the node menu and Open from node
   offer in place of N1 to N4; on the home node itself the browser node is the
   default.
   No DOM and no Vue. */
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
    var controller = new AbortController();
    var timer = setTimeout(function() { controller.abort(); }, 5000);
    return fetchJson(host.endpoint(path), {credentials: host.credentials, headers: {Accept: 'application/json'},
      signal: controller.signal, cache: 'no-store'})
      .then(function(response) {
        if (!response.ok) {
          var error = new Error(response.status + ' ' + response.statusText);
          error.status = response.status;
          throw error;
        }
        return response.json();
      }).finally(function() { clearTimeout(timer); });
  }

  function capabilities(host, fetchJson) {
    function read() {
      return getJson(host, fetchJson, '/node_info').then(function(info) {
        if (!info || typeof info.profile !== 'string' || !info.profile.trim()) {
          throw new Error('Missing node profile');
        }
        return info;
      });
    }
    return read().catch(function(error) {
      // Retry the read once on transport, decoding or transient HTTP failure.
      if (error.status && ![408, 500, 502, 503, 504].includes(error.status)) throw error;
      return read();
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
    var info = capabilities(host, fetchJson).then(function(json) {
      var id, execution;
      state.available = true;
      state.swiLanguage = !!json && Array.isArray(json.studio_languages) && json.studio_languages.includes("swi");
      if (state.swiLanguage && !json.studio_languages.includes('portable')) state.swiOnly = true;
      else delete state.swiOnly;
      state.sessionActorEvents = !!json && json.session_actor_events === true;
      state.statechartInspection = !!json && json.statechart_inspection === true;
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
      state.principalExecution = false;
      log('warn', 'Node connection unavailable: ' + error.message + '. Sign in if required, then Reconnect.');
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
      swiLanguage: state.swiLanguage,
      sessionActorEvents: state.sessionActorEvents === true,
      statechartInspection: state.statechartInspection === true,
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

  // The node as the terminal runs it: with its auth mode and, on a WORKBENCH
  // node, the execution mode chosen in Settings.
  function forTerminal(description, state, choice, nodeInfo) {
    var node;
    if (!description) return null;
    node = Object.assign({auth: (state && state.auth) || 'open'}, description);
    if (state && state.kind === 'remote' && state.available === false) node.announcementFailed = true;
    if (choice && node.profile === 'workbench' && nodeInfo.isTransportModeAllowed(choice, node.profile)) {
      node.transport = choice;
      node.profileLabel = nodeInfo.transportModeLabel(choice);
    }
    return node;
  }

  // What the node menu says about the node, as the demonstrator's profile menu notes.
  function notes(state, nodeInfo) {
    if (!state) return [];
    if (state.kind === 'browser') return ['Runtime: ACTOR'];
    return ['Node: ' + nodeInfo.nodeProfileLabel(state.profile),
      'Principal: ' + nodeInfo.principalSummaryLabel(state.principalId, state.principalExecution),
      'Auth: ' + nodeInfo.nodeAuthLabel(state.auth)];
  }

  var SWI_NODES = ['N1', 'N2', 'N3', 'N4'];
  var DISCOVERY_HUB = 'https://n0.elfenbenstornet.se/discovery-hub';

  // A /call answer's value as text: atoms that need quotes, and strings, arrive quoted.
  function unquote(value) {
    var text = value === null || value === undefined ? '' : String(value);
    if (text.length >= 2 && (text[0] === "'" || text[0] === '"') && text[text.length - 1] === text[0])
      text = text.slice(1, -1).replace(/\\(.)/g, '$1');
    return text;
  }

  // The nodes a local hub lists, except the hub itself: [{id, url, status, profile}]
  // in the hub's order, or [] when the page is not on a local hub or the hub does
  // not answer.
  function localNodes(host, fetchJson) {
    var hub = host.localWebHub;
    var get = fetchJson || function(url, init) { return fetch(url, init); };
    var goal = '(node_directory_row(Id,Status,Profile,_,_,_,Url,_,_,_))';
    var query;
    if (!hub) return Promise.resolve([]);
    query = new URLSearchParams({goal: goal, template: goal, format: 'json', offset: '0', limit: '500'});
    return get(hub + '/call?' + query.toString(), {credentials: 'omit', headers: {Accept: 'application/json'}})
      .then(function(response) { return response.ok ? response.json() : null; })
      .then(function(json) {
        if (!json || json.type !== 'success' || !Array.isArray(json.data)) return [];
        return json.data.map(function(row) {
          return {id: unquote(row.Id), url: unquote(row.Url).replace(/\/$/, ''),
            status: unquote(row.Status), profile: unquote(row.Profile)};
        }).filter(function(node) { return node.url && node.url !== hub && node.id !== 'n0'; });
      })
      .catch(function() { return []; });
  }

  // The node menu, as the demonstrator's header: the browser node, the
  // Discovery Hub and N1 to N4 (their /studio pages; N5 to N7 come in phase 8),
  // the node's shared database, sign-in and sign-out on a static page, and the
  // admin console for an admin. The page's node is its announced address,
  // else its configured node, else the page's origin.
  function links(state, host, nodeInfo, origin, local) {
    var browser = !state || state.kind === 'browser';
    var current = (!browser && state.selfUrl) || host.nodeBase || origin;
    var currentLabel = browser ? '' : nodeInfo.nodeLabelForUrl(current);
    var byLabel = {};
    var normalized;
    nodeInfo.derivePortalNodeUrls(current, host.remoteNodes, origin, '/studio').forEach(function(node) {
      if (SWI_NODES.indexOf(node.label) >= 0) byLabel[node.label] = node;
    });
    normalized = nodeInfo.portalHrefForNodeUrl(current, '/').replace(/\/$/, '');
    var here = String(current || '').replace(/\/$/, '');
    return {
      browser: {label: 'SWI-WASM', href: '?node=swi-wasm', active: browser},
      discoveryHub: host.localWebHub ? host.localWebHub + '/discovery-hub' : host.discoveryHubUrl || DISCOVERY_HUB,
      // On a local hub, its nodes (localNodes()); else N1 to N4.
      local: !!host.localWebHub,
      // On a local hub each node also says its status, profile and port, for the menu (slice 7).
      nodes: host.localWebHub ? (local || []).map(function(node) {
        var port = '';
        try { port = new URL(node.url).port; } catch (error) { port = ''; }
        return {label: node.id, href: node.url + '/studio', active: !browser && here === node.url,
          status: node.status || 'unknown', profile: node.profile || '', port: port};
      }) : SWI_NODES.map(function(label) {
        return {
          label: label,
          href: byLabel[label] ? byLabel[label].href
            : nodeInfo.portalHrefForNodeUrl('https://' + label.toLowerCase() + '.elfenbenstornet.se', '/studio'),
          active: currentLabel === label
        };
      }),
      sharedDb: browser ? host.asset('wasm/shared_db.pl') : (normalized === '/' ? String(current).replace(/\/$/, '') : normalized),
      signIn: !browser && host.isStatic && !!host.nodeBase ? host.loginUrl || '' : '',
      signOut: !browser && host.isStatic && !!host.nodeBase ? host.logoutUrl || '' : '',
      secureAdmin: !browser && !host.localWebHub ? host.adminUrl || '' : '',
      admin: !browser && host.nodeBase ? host.endpoint('/admin') : ''
    };
  }

  // The nodes whose shared database the browser node's Open from node
  // offers: the page's own node first when there is one, then N1 to N4 as
  // the node menu lists them. A node serves its shared database at its root.
  // Other origins are read without credentials: the deployed nodes allow
  // any origin to read it, but not with credentials.
  function sharedDbSources(host, nodeInfo, origin, local) {
    var sources = [];
    var seen = {};
    function add(label, url, credentials) {
      if (seen[label]) return;
      seen[label] = true;
      sources.push({label: label, url: url, credentials: credentials});
    }
    if (host.nodeBase) add(nodeInfo.nodeLabelForUrl(host.nodeBase), host.endpoint('/'), host.credentials);
    links({kind: 'browser'}, host, nodeInfo, origin, local).nodes.forEach(function(node) {
      add(node.label, nodeInfo.portalHrefForNodeUrl(node.href, '/'), 'omit');
    });
    return sources;
  }

  // As the demonstrator's probeAdminAccess: a GET of an admin-only endpoint
  // answers whether /admin would let this visitor in (200 or 403).
  function probeAdmin(host, fetchJson) {
    var get = fetchJson || function(url, init) { return fetch(url, init); };
    if (!host.nodeBase) return Promise.resolve(false);
    return get(host.endpoint('/admin/config'), {credentials: host.credentials, headers: {Accept: 'application/json'}})
      .then(function(response) { return response.ok; }, function() { return false; });
  }

  return {BROWSER_NODES: BROWSER_NODES, choose: choose, announce: announce, describe: describe, forTerminal: forTerminal,
    notes: notes, links: links, sharedDbSources: sharedDbSources, probeAdmin: probeAdmin, localNodes: localNodes};
}));
