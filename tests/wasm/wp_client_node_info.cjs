'use strict';
// Node announcements, node references and node pages (web/vendor/wp-client/node-info.js),
// moved from web/demonstrator.html, and the page's use of them.
// Phase 5 of docs/EDITOR_UI_PLAN.md.
//   node tests/wasm/wp_client_node_info.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../..');
const runtime = require(path.join(root, 'web/vendor/swi-wasm-node.js'));
const examples = require(path.join(root, 'web/vendor/wp-client/examples.js'));
const info = require(path.join(root, 'web/vendor/wp-client/node-info.js')).create(runtime.helpers, examples);
const output = require(path.join(root, 'web/vendor/wp-client/output-format.js')).create(runtime.helpers);

// Profiles: the announced names, the transport each allows, and labels.
assert.deepEqual(['workbench', 'relation', 'isobase', 'stateless', 'isotope', 'session', 'actor', undefined, 'x']
  .map(info.normalizeAnnouncedNodeProfile),
  ['workbench', 'relation', 'stateless', 'stateless', 'isotope', 'isotope', 'actor', 'actor', 'actor']);
assert.deepEqual(['workbench', 'relation', 'stateless', 'isotope', 'actor'].map(info.effectiveTransportProfile),
  ['actor', 'stateless', 'stateless', 'isotope', 'actor']);
assert.deepEqual(['workbench', 'relation', 'stateless', 'isotope', 'actor'].map(info.highestAllowedInteractiveTransportMode),
  ['actor', 'stateless', 'stateless', 'isotope', 'actor']);
assert.equal(info.isTransportModeAllowed('isotope', 'actor'), true);
assert.equal(info.isTransportModeAllowed('actor', 'isotope'), false);
assert.equal(info.isTransportModeAllowed('stateless', 'relation'), true);
assert.deepEqual(['actor', 'isotope', 'stateless'].map(info.transportModeLabel), ['ACTOR', 'ISOTOPE', 'ISOBASE']);
assert.deepEqual(['workbench', 'relation', 'actor', 'isotope', 'stateless'].map(info.nodeProfileLabel),
  ['WORKBENCH', 'RELATION', 'ACTOR', 'ISOTOPE', 'ISOBASE']);

// Auth, sandbox and principal.
assert.deepEqual(['private', 'dev', 'development', 'open', undefined].map(info.normalizeAnnouncedNodeAuthMode),
  ['private', 'dev', 'dev', 'open', 'open']);
assert.deepEqual(['private', 'dev', 'open'].map(info.nodeAuthLabel), ['PRIVATE', 'DEV', 'OPEN']);
assert.deepEqual(['blacklist', 'whitelist', 'on', 'demo', 'strict', 'off', undefined].map(info.normalizeAnnouncedSandboxMode),
  ['blacklist', 'whitelist', 'whitelist', 'whitelist', 'whitelist', 'off', 'off']);
assert.equal(info.principalSummaryLabel('anon:visitor:abc', true), 'anonymous');
assert.equal(info.principalSummaryLabel('alice', false), 'alice (no execution access)');
assert.equal(info.privateAuthHint(true, '/login'), 'Owner login is required for this local preview.');
assert.equal(info.privateAuthHint(false, '/login'), 'Sign in to the node in the other tab, then choose Reconnect.');
assert.equal(info.privateAuthHint(false, null), 'Node auth is PRIVATE. Browser requests need proxy-injected identity headers.');

// The node's Prolog system.
const none = {swipl: '', trealla: '', gprolog: ''};
assert.equal(info.runtimeName(Object.assign({}, none, {swipl: '11.0.0'}), 'N3', false), 'SWI-Prolog');
assert.equal(info.runtimeName(Object.assign({}, none, {trealla: '2.9'}), 'N5', false), 'Trealla Prolog');
assert.equal(info.runtimeName(Object.assign({}, none, {gprolog: '1.6'}), 'N6', false), 'GNU Prolog');
assert.equal(info.runtimeName(none, 'N7', false), 'ECLiPSe Prolog');
assert.equal(info.runtimeName(none, 'N7', true), 'SWI-Prolog', 'the browser node');
assert.equal(info.runtimeName(none, 'N1', false), 'Prolog');
assert.equal(info.runtimeUrl('GNU Prolog'), 'https://www.gprolog.org/');
assert.equal(info.runtimeVersion('Trealla Prolog', {swipl: '', trealla: '2.9', gprolog: ''}), '2.9');

// Node labels, including the local deployment's loopback ports.
assert.deepEqual(['http://localhost:3051', 'http://127.0.0.1:3053', 'http://localhost:3054', 'http://localhost:3057',
  'https://n4.elfenbenstornet.se', 'https://admin.example.org', 'https://example.org:8443', 'nope'].map(info.nodeLabelForUrl),
  ['N1', 'N3', 'ADMIN', 'N6', 'N4', 'ADMIN', 'example.org:8443', 'CURRENT']);

// This page's node: its configured node, on any loopback name, and its announced self_url.
assert.equal(info.isLocalNode('http://127.0.0.1:3053', 'http://localhost:3053/', ''), true);
assert.equal(info.isLocalNode('http://localhost:3055', 'http://localhost:3053/', ''), false);
assert.equal(info.isLocalNode('https://n3.elfenbenstornet.se', 'http://localhost:3053/', 'https://n3.elfenbenstornet.se'), true);
assert.equal(info.isLocalNode('https://n4.elfenbenstornet.se', 'http://localhost:3053/', 'https://n3.elfenbenstornet.se'), false);
assert.equal(info.isLocalNode('garbage', 'http://localhost:3053/', ''), false);
assert.equal(info.currentNodeReferenceUrls('http://localhost:3053', 'http://localhost:3053/').length, 1);

// The nodes a page offers, and their page links: the demonstrator's, or Studio's /studio.
assert.equal(info.portalHrefForNodeUrl('https://n3.elfenbenstornet.se/x?y#z'), 'https://n3.elfenbenstornet.se/demonstrator');
assert.equal(info.portalHrefForNodeUrl('https://n3.elfenbenstornet.se', '/studio'), 'https://n3.elfenbenstornet.se/studio');
assert.equal(info.portalHrefForNodeUrl('nope', '/studio'), '/studio');
assert.deepEqual(info.derivePortalNodeUrls('https://n3.elfenbenstornet.se', [], 'https://n3.elfenbenstornet.se', '/studio')
  .map(n => n.label + ' ' + n.href), ['N1 https://n1.elfenbenstornet.se/studio', 'N2 https://n2.elfenbenstornet.se/studio',
  'N3 https://n3.elfenbenstornet.se/studio', 'N4 https://n4.elfenbenstornet.se/studio', 'N5 https://n5.elfenbenstornet.se/studio',
  'N6 https://n6.elfenbenstornet.se/studio', 'N7 https://n7.elfenbenstornet.se/demonstrator']);
assert.deepEqual(info.derivePortalNodeUrls('', undefined, 'http://localhost:3054').map(n => n.label),
  ['ADMIN', 'N1', 'N2', 'N3', 'N4', 'N5'], 'the local deployment, from the page origin');
assert.deepEqual(info.derivePortalNodeUrls('https://a.example.org', [{url: 'https://b.example.org', runtime: 'swi'}], '')
  .map(n => [n.url, n.runtime]), [['https://b.example.org/', 'swi']], "the host's configured nodes");
assert.deepEqual(info.derivePortalNodeUrls('https://example.org:8443/a', undefined, '').map(n => n.href), ['https://example.org:8443/demonstrator']);

// "Authentication required" errors get the sign-in hint for the node's auth mode, once.
assert.equal(info.withAuthHint('Unknown procedure', 'private', false, '/login'), 'Unknown procedure');
assert.equal(info.withAuthHint('Authentication required', 'private', false, '/login'),
  'Authentication required Sign in to the node in the other tab, then choose Reconnect.');
assert.equal(info.withAuthHint('Authentication required Sign in to the node in the other tab, then choose Reconnect.', 'private', false, '/login'),
  'Authentication required Sign in to the node in the other tab, then choose Reconnect.');
assert.equal(info.withAuthHint('Authentication required', 'dev'), 'Authentication required ' + info.devAuthHint());
assert.equal(info.withAuthHint('Authentication required', 'open'), 'Authentication required');

// Error texts now in output-format.js.
assert.equal(output.describeJsonError({type: 'error', data: 'd', details: 'error(e,_)'}, false), 'd');
assert.equal(output.describeJsonError({type: 'error', data: 'd', details: 'error(e,_)'}, true), 'error(e,_)');
assert.equal(output.describeJsonError({type: 'failure'}, false), '{\n  "type": "failure"\n}');
assert.equal(output.describeDownReason("exception(error(xml_parse_error([3-'bad']),_))", false), 'XML parse error: line 3: bad');
assert.equal(output.describeDownReason('killed', false), 'killed');

// The demonstrator delegates to the modules, and loads node-info.js after what it is made from.
const html = fs.readFileSync(path.join(root, 'web/demonstrator.html'), 'utf8');
const order = name => html.indexOf('<script src="/vendor/' + name);
assert.ok(order('swi-wasm-node.js') < order('wp-client/node-info.js') && order('wp-client/examples.js') < order('wp-client/node-info.js'));
assert.ok(order('wp-client/http-request.js') > 0, 'the page loads the shared request function');
assert.ok(html.includes('return WPHttpRequest.requestJson(path, options, {'), 'requestJson calls the module');
for (const call of [
  'return WPNodeInfo.normalizeAnnouncedNodeProfile(profile);',
  'return WPNodeInfo.isTransportModeAllowed(mode, this.nodeAnnouncedProfile);',
  'return WPNodeInfo.effectiveTransportProfile(this.nodeAnnouncedProfile);',
  'return WPNodeInfo.privateAuthHint(TrinityHost.ownerLogin, TrinityHost.loginUrl);',
  'return WPNodeInfo.isLocalNode(nodeUrl, TrinityHost.nodeBase || window.location.origin, window.webPrologNodeSelfUrl || "");',
  'var nodeLabelForUrl = WPNodeInfo.nodeLabelForUrl;',
  'var describeJsonError = WPOutputFormat.describeJsonError;',
  'var describeDownReason = WPOutputFormat.describeDownReason;',
  'return WPNodeInfo.portalHrefForNodeUrl(nodeUrl);',
  'return WPNodeInfo.derivePortalNodeUrls(nodeUrl, TrinityHost.remoteNodes, window.location.origin);',
  'return WPNodeInfo.withAuthHint(text, this.nodeAnnouncedAuthMode, TrinityHost.ownerLogin, TrinityHost.loginUrl);']) {
  assert.ok(html.includes(call), call);
}
for (const gone of ['function nodeLabelForUrl(', 'function sameNodeReference(', 'function describeJsonError(', 'function describeDownReason(']) {
  assert.ok(!html.includes(gone), gone + ' moved to a module');
}

console.log('wp-client node info: profiles, transports, labels, runtimes, node references, node pages and error texts check out');
