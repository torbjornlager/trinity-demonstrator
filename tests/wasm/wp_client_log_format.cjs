'use strict';
// Shared protocol logger formatting (web/vendor/wp-client/log-format.js), used
// by the demonstrator and Web Prolog Studio. Field order follows the Prolog
// terms the messages stand for; see also tests/wasm/swi_wasm_rpc_bridge_smoke.js.
//   node tests/wasm/wp_client_log_format.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const file = path.join(__dirname, '../../web/vendor/wp-client/log-format.js');
const f = require(file);

// Commands, then responses by type, then unknown keys in their own order.
assert.deepEqual(f.protocolLogFieldOrder({options: '[]', extra: 1, goal: 'g', pid: 1, command: 'call'}),
  ['command', 'pid', 'goal', 'options', 'extra']);
assert.deepEqual(f.protocolLogFieldOrder({reason: 'r', ref: 2, pid: 1, type: 'down'}),
  ['type', 'pid', 'ref', 'reason']);
assert.deepEqual(f.protocolLogFieldOrder({more: true, data: [], type: 'unknown_type'}),
  ['type', 'data', 'more']);
assert.deepEqual(f.protocolLogFieldOrder({b: 1, a: 2}), ['b', 'a']);
assert.deepEqual(f.protocolLogFieldOrder(null), []);

// Sorting applies at every level; cropping shortens strings to 25 characters.
assert.deepEqual(Object.keys(f.sortProtocolLogValue([{data: {more: 1, type: 'success'}, type: 'output'}])[0].data),
  ['type', 'more']);
assert.equal(f.cropProtocolLogValue('a\nb  c'), 'a b c');
assert.equal(f.cropProtocolLogValue('x'.repeat(26)), 'x'.repeat(25) + '...');
assert.deepEqual(f.cropProtocolLogValue({a: ['y'.repeat(30), 3]}), {a: ['y'.repeat(25) + '...', 3]});

// JSON text comes back sorted, cropped and indented, or null if it does not parse.
assert.equal(f.prettyJsonText('{"more":false,"type":"success"}'), '{\n  "type": "success",\n  "more": false\n}');
assert.equal(f.prettyJsonText('not json'), null);

// Query parameters: one decoded line each; src_text on one line, cropped with an ellipsis.
assert.equal(f.formatQueryParams('goal=member(X%2C%5Ba%5D)&src_text=p.%0Aq.%0Ar_long_enough_to_crop.&flag'),
  '  goal=member(X,[a])\n  src_text=p. q. r_long_enough_to_cr…\n  flag');
assert.equal(f.formatQueryParams('bad=%E0%A4'), '  bad=%E0%A4');
assert.equal(f.formatQueryParams('k=' + 'v'.repeat(300)), '  k=' + 'v'.repeat(198) + '…');

// Transport lines: query or form parameters one per line, JSON bodies pretty
// printed, other requests URL-decoded; display() gets the final text.
assert.equal(f.formatTransportMessage('GET /pengine/ask?goal=p(X%2CY)&format=json'),
  'GET /pengine/ask?\n  goal=p(X,Y)\n  format=json');
assert.equal(f.formatTransportMessage('POST /send body={"pid":1,"command":"call"}'),
  'POST /send\n{\n  "command": "call",\n  "pid": 1\n}');
assert.equal(f.formatTransportMessage('POST /send body=a=1&b=%5B%5D'), 'POST /send\n  a=1\n  b=[]');
assert.equal(f.formatTransportMessage('GET /a+b%20c'), 'GET /a b c');
assert.equal(f.formatTransportMessage('GET /bad%E0'), 'GET /bad%E0');
assert.equal(f.formatTransportMessage('{"data":1,"type":"success"}', t => '<' + t + '>'),
  '<{\n  "type": "success",\n  "data": 1\n}>');
assert.equal(f.formatTransportMessage(null, t => '<' + t + '>'), '<>');

// Worker traffic renders as a JavaScript object literal.
assert.equal(f.formatJavaScriptObject({type: 'output', 'a-b': NaN, n: 10n, u: undefined, e: [], o: {}}),
  '{\n  type: "output",\n  "a-b": NaN,\n  n: 10n,\n  u: undefined,\n  e: [],\n  o: {}\n}');
const loop = {type: 'success'};
loop.data = [loop];
assert.equal(f.formatJavaScriptObject(loop), '{\n  type: "success",\n  data: [\n    [Circular]\n  ]\n}');

// In a browser the module registers on the WPClient global without replacing it.
const window = {WPClient: {other: true}};
vm.runInNewContext(fs.readFileSync(file, 'utf8'), {window});
assert.equal(window.WPClient.other, true);
assert.equal(typeof window.WPClient.logFormat.prettyJsonText, 'function');

console.log('wp-client log format: all checks passed');
