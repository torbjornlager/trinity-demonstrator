'use strict';
// Shared error and output text (web/vendor/wp-client/output-format.js), used
// by the demonstrator and Web Prolog Studio. Moved unchanged from
// web/demonstrator.html; the module is made from the runtime's term helpers.
//   node tests/wasm/wp_client_output_format.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const file = path.join(__dirname, '../../web/vendor/wp-client/output-format.js');
const runtime = require('../../web/vendor/swi-wasm-node.js');
const f = require(file).create(runtime.helpers);

// Short summaries of error terms, as the demonstrator shows them by default.
assert.equal(f.normalizeErrorText('error(existence_error(procedure,actor_12ab:foo/1),context(system:call/1,_))'),
  'Unknown procedure: foo/1');
assert.equal(f.normalizeErrorText('error(type_error(integer,abc),_)'), 'Type error: integer expected, found abc (an atom)');
assert.equal(f.normalizeErrorText('error(instantiation_error,context(system:(is)/2,_))'), 'Arguments are not sufficiently instantiated');
assert.equal(f.normalizeErrorText('error: permission_error(modify,static_procedure,append/3)'),
  'Permission error: cannot modify static procedure append/3');
assert.equal(f.normalizeErrorText(''), 'Unknown error');
assert.equal(f.normalizeErrorText('custom_ball'), 'Custom_ball');
assert.equal(f.normalizeRuntimeErrorMessage('Query error: evaluation_error(zero_divisor)'), 'Query error: Evaluation error: zero divisor');
assert.equal(f.humanizePrologErrorTerm('error(statechart_startup_error("SXML validation failed: x"),_)'), 'SXML validation failed: x');
// A message written as a list of characters is shown as text.
assert.equal(f.humanizePrologErrorTerm("error(statechart_startup_error([s,x,m,l,'_',e,r,r,o,r,' ',a,'''',b,'\\n']),_)"),
  "Statechart startup error: sxml_error a'b\n");
assert.equal(f.humanizePrologErrorTerm("error(statechart_startup_error([ab,c]),_)"), 'Statechart startup error: [ab,c]');
assert.deepEqual(['X', '[]', '42', '1.5', '"s"', '[a]', 'f(x)', '_{a:1}'].map(f.prologTermKindDescription),
  ['a variable', 'an atom', 'an integer', 'a float', 'a string', 'a list', 'a compound term', 'a dict']);

// The terminal's error text: the summary, or the exception term with its context elided.
assert.equal(f.errorText(' error(type_error(integer,a),context(foo/1,_)) ', 'short'), 'Type error: integer expected, found a (an atom)');
assert.equal(f.errorText('error(type_error(integer,a),context(foo/1,_5))', 'exception'), 'error(type_error(integer,a),_)');
assert.equal(f.errorText('', 'short'), 'Unknown error');

// Output: quoted data is unquoted; SWI-WASM's own warnings and timing lines are tidied.
assert.equal(f.renderOutputData('"a\\nb"'), 'a\nb');
assert.equal(f.renderOutputData('"unterminated'), '"unterminated');
assert.equal(f.conciseSwiWasmOutput('Warning: /worker_user_code.pl:3:\nhello\r'), 'hello');
assert.equal(f.conciseSwiWasmOutput('% 1,234 inferences, 0.000 CPU in 0.250 seconds (98% CPU, 1 Lips)'), '% 0.250 seconds elapsed');
assert.equal(f.conciseSwiWasmOutput('Warning: Local definition of user:append/3 overrides weak import from swi_wasm_actor_bridge'),
  'Warning: append/3 replaces the built-in definition.');

// Statechart trace terms in the logger's wording.
assert.equal(f.humanizeStatechartTrace('transition(idle,busy,[go],0)'), 'To: idle -> busy');
assert.equal(f.humanizeStatechartTrace('configuration([a,b])'), 'In: [a,b]');
assert.equal(f.humanizeStatechartTrace('external_event(go)'), 'On: go');
assert.equal(f.humanizeStatechartTrace('microstep(a,b)'), '');
assert.equal(f.humanizeStatechartTrace('log("hi, there")'), '       Log: "hi, there"');
assert.equal(f.humanizeStatechartTrace('plain'), 'plain');
assert.deepEqual(f.parseTraceTerm('f(a,g(b,c))'), {name: 'f', args: ['a', 'g(b,c)']});

// In a browser the module is made from the runtime loaded before it, without replacing WPClient.
const window = {WPClient: {other: true}, SwiWasmNode: runtime};
vm.runInNewContext(fs.readFileSync(file, 'utf8'), {window});
assert.equal(window.WPClient.other, true);
assert.equal(window.WPClient.outputFormat.normalizeErrorText('error(syntax_error(operator_expected),_)'), 'Syntax error: operator_expected');

console.log('wp-client output format: all checks passed');
