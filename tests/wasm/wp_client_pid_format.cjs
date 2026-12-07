'use strict';
// Shared pid and answer display (web/vendor/wp-client/pid-format.js), used by
// the demonstrator and Web Prolog Studio. The module was moved unchanged from
// web/demonstrator.html; see also tests/wasm/swi_wasm_rpc_bridge_smoke.js.
//   node tests/wasm/wp_client_pid_format.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const file = path.join(__dirname, '../../web/vendor/wp-client/pid-format.js');
const p = require(file);
const local = url => url === 'https://n1.example';

// Whole tokens: localhost always counts as local, other nodes only if isLocal says so.
assert.equal(p.shortenPidToken('42@localhost', true), '42');
assert.equal(p.shortenPidToken("main @ 'localhost'", true), 'main');
assert.equal(p.shortenPidToken('42@localhost', false), '42@localhost');
assert.equal(p.shortenPidToken("42@'https://n1.example'", true, local), '42');
assert.equal(p.shortenPidToken('42@https://n2.example', true, local), '42@https://n2.example');
assert.equal(p.shortenPidToken('42@https://n1.example', true), '42@https://n1.example');
assert.equal(p.shortenPidToken(7, true), '7');

// Inside text, pids are shortened only where they end at a delimiter.
assert.equal(p.shortenLocalPidsInText('down(5@localhost,main@localhost,true).', true), 'down(5,main,true).');
assert.equal(p.shortenLocalPidsInText('5@localhostx', true), '5@localhostx');
assert.equal(p.shortenLocalPidsInText("[1@'https://n1.example', 2@https://n2.example]", true, local),
  '[1, 2@https://n2.example]');
assert.equal(p.shortenLocalPidsInText('5@localhost', false), '5@localhost');

assert.equal(p.formatPidDisplay(null, true), 'null');
assert.equal(p.formatPidDisplay(undefined, true), 'undefined');
assert.equal(p.formatPidDisplay('3@localhost', true), '3');
assert.equal(p.formatDisplayText(null, true), '');
assert.equal(p.formatDisplayText('X = 3@localhost', true), 'X = 3');

// Bindings: _-prefixed and X = X are left out; nothing left is "true".
assert.equal(p.formatBindingsRow({X: 'a', _G: 'b', Y: 'Y', Z: 1}), 'X = a,\nZ = 1 ');
assert.equal(p.formatBindingsRow({Y: 'Y'}), 'true ');
assert.equal(p.formatBindingsRow(null), 'true ');

assert.equal(p.isPidLike('42'), true);
assert.equal(p.isPidLike("42@'https://n1.example'"), true);
assert.equal(p.isPidLike('42@localhost'), false);
assert.equal(p.isPidLike(42), false);

// In a browser the module registers on the WPClient global without replacing it.
const window = {WPClient: {other: true}};
vm.runInNewContext(fs.readFileSync(file, 'utf8'), {window});
assert.equal(window.WPClient.other, true);
assert.equal(typeof window.WPClient.pidFormat.formatDisplayText, 'function');

console.log('wp-client pid format: all checks passed');
