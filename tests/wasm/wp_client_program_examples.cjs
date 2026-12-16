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
// An SXML chart: its opening comment, and the queries of its <!-- <examples> --> comment, notes included.
const chart = `<?xml version="1.0"?>
<!--
    Lamp: a switch.

    It turns on and off.
-->
<!-- <layout> {} -->
<statechart initial="off"><state id="off"/></statechart>
<!-- <examples>

% Spawn it.
?- statechart_spawn(Pid, [
       src_text(<editor>)
   ]).

?- $Pid ! on.

-->`;
assert.deepEqual(JSON.parse(JSON.stringify(p.chartAbout(chart))), {heads: [], paragraphs: ['Lamp: a switch.', 'It turns on and off.']});
assert.deepEqual(JSON.parse(JSON.stringify(p.chartQueries(chart))), [
  {note: 'Spawn it.', query: 'statechart_spawn(Pid, [\n       src_text(<editor>)\n   ]).'},
  {note: '', query: '$Pid ! on.'}]);
assert.deepEqual(JSON.parse(JSON.stringify(p.chartAbout('<statechart/><!-- late -->'))), {heads: [], paragraphs: []}, 'only comments before the chart');
assert.deepEqual(p.chartQueries('<statechart/>').length, 0);
// A new chart's <example events> comment: each event a query that sends it to the chart run.
assert.deepEqual(JSON.parse(JSON.stringify(p.chartQueries('<statechart/>\n<!-- <example events>\n\n% Turn it on.\nturn(on).\nset(\'a. b\', [1. 2]).\n\noff.\n-->'))), [
  {note: 'Turn it on.', query: '$Pid ! turn(on).'},
  {note: '', query: "$Pid ! set('a. b', [1. 2])."},
  {note: '', query: '$Pid ! off.'}]);
assert.deepEqual(p.chartQueries('<statechart/>\n<!-- <example events>\n\n-->'), []);
for (const file of fs.readdirSync(path.join(__dirname, '../../examples/statecharts')).filter(f => /^\d\d .*\.xml$/.test(f))) {
  const source = fs.readFileSync(path.join(__dirname, '../../examples/statecharts', file), 'utf8');
  assert.ok(p.chartAbout(source).paragraphs.length, file + ' is described');
  if (!/^20 /.test(file)) assert.ok(p.chartQueries(source).some(q => /statechart_spawn\(/.test(q.query)), file + ' spawns itself');
}

// Counting clauses and predicates for the status line, as SWI-Prolog reads them.
const counts = text => ({...p.counts(text)});
assert.deepEqual(counts(''), {clauses: 0, predicates: 0, directives: 0});
assert.deepEqual(counts(`:- dynamic f/1.
f(1). f(2).
% g(x).
/* g(y). */
g(X) :- X = "a. b", Y = 'it''s. ok', Z = 0'., W =.. [f, a], V = 1.5, f(V).
s --> [a], s.
s --> [].
'odd name'(a, (b, c), [d, e]).
X ! Y :- send(X, Y).
p :- q`), {clauses: 8, predicates: 5, directives: 1}, "an operator's head counts as a clause only");
assert.deepEqual(counts('a.%c\nb.\nc.'), {clauses: 3, predicates: 3, directives: 0}, 'a full stop before % or the end');
assert.deepEqual(counts('m:a(1). a(2).'), {clauses: 2, predicates: 1, directives: 0}, 'a module-qualified head');
assert.deepEqual(counts('?- go.\ngo :- true.'), {clauses: 1, predicates: 1, directives: 1});
assert.deepEqual(counts(fs.readFileSync(path.join(dir, '02 grammar.pl'), 'utf8')), {clauses: 17, predicates: 9, directives: 0});
assert.deepEqual(counts(fs.readFileSync(path.join(dir, '03 expert-system.pl'), 'utf8')), {clauses: 12, predicates: 4, directives: 1});

console.log('wp-client program examples: all checks passed (' + files.length + ' examples)');

const {chartEvent} = require('../../web/vendor/wp-client/program-examples.js');
assert.equal(chartEvent('$Pid ! play.'), 'play');
assert.equal(chartEvent('$Pid ! command(a, [b, c]).'), 'command(a, [b, c])');
assert.equal(chartEvent('$Pid ! stop, $Other ! play.'), '');
assert.equal(chartEvent('$Other ! reset.'), '');

const menu = p.chartMenu('<statechart/>\n<!-- <example events>\nplay.\npause.\n-->');
assert.ok(menu[0].spawn);
assert.deepEqual(menu.slice(1,-1).map(item => item.event), ['play','pause']);
assert.ok(menu.at(-1).halt);
