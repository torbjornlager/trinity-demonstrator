'use strict';
// Shared Web Prolog predicate highlighting for CodeMirror
// (web/vendor/wp-client/web-prolog-overlay.js), used by the demonstrator's
// editor frame and by Web Prolog Studio. Moved unchanged from
// web/editor_frame.html; see also tests/wasm/swi_wasm_rpc_bridge_smoke.js.
//   node tests/wasm/wp_client_web_prolog_overlay.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const file = path.join(__dirname, '../../web/vendor/wp-client/web-prolog-overlay.js');
const o = require(file);

// The highlighted parts of a line, as CodeMirror would ask for them.
function highlighted(line) {
  const parts = [];
  const stream = {string: line, pos: 0, next() { return this.string.charAt(this.pos++); }};
  while (stream.pos < line.length) {
    const start = stream.pos;
    if (o.overlay.token(stream) === 'wp-builtin') parts.push(line.slice(start, stream.pos));
  }
  return parts;
}

assert.deepEqual(highlighted('statechart_spawn(Pid, [monitor(true)]), monitor(Pid, Ref).'),
  ['statechart_spawn', 'monitor']);
assert.deepEqual(highlighted('Pid ! play, !(Pid, x), foo(!), flush.'), ['!', '!', 'flush']);
assert.deepEqual(highlighted('monitor/2, send/2-3, statechart_halt/2-3, flush/0, in/1'),
  ['monitor/2', 'send/2-3', 'statechart_halt/2-3', 'flush/0', 'in/1']);
assert.deepEqual(highlighted('my_spawn(X), spawn_link(Y), append([], [], []), flush(x)'), []);
assert.deepEqual(highlighted('spawn (X)'), [], 'a call needs the parenthesis right after the name');
assert.equal(o.PREDICATE_NAMES.includes('flush'), false, 'flush is only highlighted as an atom or flush/0');
assert.ok(Object.isFrozen(o.PREDICATE_NAMES) && Object.isFrozen(o.PREDICATE_INDICATORS));

// In a browser the module registers on the WPClient global without replacing it.
const window = {WPClient: {other: true}};
vm.runInNewContext(fs.readFileSync(file, 'utf8'), {window});
assert.equal(window.WPClient.other, true);
assert.equal(typeof window.WPClient.webPrologOverlay.overlay.token, 'function');

console.log('wp-client Web Prolog overlay: all checks passed');
