'use strict';
// What a Web Prolog program says about itself, for Web Prolog Studio's
// Runner (web/vendor/wp-client/program-examples.js): its opening comment and
// the queries of its /** <examples> */ comment, with the comment above each.
//   node tests/wasm/wp_client_program_examples.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const p = require('../../web/vendor/wp-client/program-examples.js');

// Queries run from ?- to the next blank line or comment line; a comment above one
// is its note, unless other text comes between them.
const text = [
  '%%  greet(+Name) is det.',
  '%',
  '%   Says hello to `Name`, on',
  '%   one line.',
  '%',
  '%   A second paragraph.',
  '%   @author Someone',
  '',
  'greet(N) :- format("hello ~w~n", [N]).',
  '',
  '/** <examples>',
  '',
  '% Greet one.',
  '',
  '?- greet(world).',
  '',
  '?- greet(a),',
  '   greet(b).',
  '% A comment that belongs to nothing.',
  'plain text',
  '',
  '% Two lines',
  '% of note.',
  '?- X = 1.',
  '*/'
].join('\n');
assert.deepEqual(p.queries(text), [
  {note: 'Greet one.', query: 'greet(world).'},
  {note: '', query: 'greet(a),\n   greet(b).'},
  {note: 'Two lines of note.', query: 'X = 1.'}
]);
assert.deepEqual(p.about(text), {heads: ['greet(+Name) is det.'],
  paragraphs: ['Says hello to `Name`, on one line.', 'A second paragraph.', '@author Someone']});
assert.deepEqual(p.spans('Says hello to `Name`, on'), [{text: 'Says hello to ', code: false}, {text: 'Name', code: true},
  {text: ', on', code: false}]);

// No examples comment, no queries; no opening comment, no description.
assert.deepEqual(p.queries('p.\n?- p.\n'), []);
assert.deepEqual(p.queries('/** <examples>\n?- p.\n'), [], 'an unclosed comment');
assert.deepEqual(p.about('p.\n% later\n'), {heads: [], paragraphs: []});
assert.deepEqual(p.about(''), {heads: [], paragraphs: []});
// The examples comment is not a description; a /** module comment is.
assert.deepEqual(p.about('/** <examples>\n?- p.\n*/'), {heads: [], paragraphs: []});
assert.deepEqual(p.about('/** <module> Lists\n *\n * Handy list predicates.\n */\n'), {heads: ['Lists'],
  paragraphs: ['Handy list predicates.']});

// Every shipped Web Prolog example has a description and at least one query.
const dir = path.join(__dirname, '../../examples/actors');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.pl'));
assert.ok(files.length >= 20);
for (const file of files) {
  const source = fs.readFileSync(path.join(dir, file), 'utf8');
  const about = p.about(source);
  assert.ok(about.heads.length && about.paragraphs.length, file + ' is described');
  assert.ok(p.queries(source).length > 0, file + ' has example queries');
  p.queries(source).forEach(q => assert.match(q.query, /\.$/, file + ': ' + q.query));
}
console.log('wp-client program examples: all checks passed (' + files.length + ' examples)');
