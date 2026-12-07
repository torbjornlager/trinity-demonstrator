'use strict';
// Shared query text helpers (web/vendor/wp-client/query-text.js), used by the
// demonstrator and Web Prolog Studio. These are the behaviours the terminal
// relies on; the module was moved unchanged from web/demonstrator.html.
//   node tests/wasm/wp_client_query_text.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const file = path.join(__dirname, '../../web/vendor/wp-client/query-text.js');
const q = require(file);

// $Var references are found outside quotes and comments, in first-seen order.
assert.deepEqual(q.extractDollarVars('X = $X, f($Foo, $X, $_a).'), ['X', 'Foo', '_a']);
assert.deepEqual(q.extractDollarVars("'$A' \"$B\" `$C` % $D\n/* $E */ $F"), ['F']);
assert.deepEqual(q.extractDollarVars('$x $1 $'), []);
assert.deepEqual(q.extractDollarVars(null), []);

// Expansion replaces bound names only, and only outside quotes and comments.
const bindings = {X: '1', Foo: 'f(a)'};
assert.equal(q.expandDollarVars('Y is $X + 1, g($Foo, $Bar).', bindings), 'Y is 1 + 1, g(f(a), $Bar).');
assert.equal(q.expandDollarVars("'$X' % $X", bindings), "'$X' % $X");
assert.equal(q.expandDollarVars('$X', {}), '$X');
assert.equal(q.expandDollarVars(42, bindings), 42);
assert.deepEqual(q.unresolvedDollarVars(['X', 'Bar', 'Foo'], bindings), ['Bar']);

// src_text(<editor>) becomes the replacement; a bare <editor> is counted as invalid.
assert.deepEqual(q.rewriteEditorLoadTextAware('consult(src_text( <editor> )), <editor>', 'TEXT'),
  {text: 'consult(TEXT), <editor>', count: 1, invalidCount: 1});
assert.deepEqual(q.rewriteEditorLoadTextAware("'src_text(<editor>)' % src_text(<editor>)", 'TEXT'),
  {text: "'src_text(<editor>)' % src_text(<editor>)", count: 0, invalidCount: 0});
assert.equal(q.rewriteEditorLoadTextAware('my_src_text(<editor>)', 'T').count, 0);

// Comments go, quoted text and 0'c character codes stay, blank edges are trimmed.
assert.equal(q.stripCommentLines('% head\na. % tail\n/* b.\n */c(\'%\', "/*", 0\'%).\n\n'),
  'a. \n\nc(\'%\', "/*", 0\'%).');
assert.equal(q.stripCommentLines("x('it''s % not a comment')."), "x('it''s % not a comment').");

// An odd run of backslashes before + inside quotes gets one more backslash.
assert.equal(q.escapeNestedPrologNegation("format('\\+ ~w', [x])"), "format('\\\\+ ~w', [x])");
assert.equal(q.escapeNestedPrologNegation("'\\\\+'"), "'\\\\+'");
assert.equal(q.escapeNestedPrologNegation('\\+ member(X, L)'), '\\+ member(X, L)');

assert.equal(q.clipText('abcdef', 3), 'abc...');
assert.equal(q.clipText('abc', 3), 'abc');
assert.equal(q.clipText(undefined, 3), '');

// In a browser the module registers on the WPClient global without replacing it.
const window = {WPClient: {other: true}};
vm.runInNewContext(fs.readFileSync(file, 'utf8'), {window});
assert.equal(window.WPClient.other, true);
assert.equal(typeof window.WPClient.queryText.expandDollarVars, 'function');

console.log('wp-client query text: all checks passed');
