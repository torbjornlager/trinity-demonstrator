'use strict';
// An ISOTOPE HTTP `timeout` event ends only that request: the node leaves the
// goal running. The shell must keep the query active, so that Abort stays
// available, and wait again for the next event.
//   node tests/wasm/ui_isotope_timeout.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '../../web/demonstrator.html'), 'utf8');

function method(name) {
  const match = html.match(new RegExp('^          ' + name + ': function\\(([^)]*)\\) \\{([\\s\\S]*?)^          \\},', 'm'));
  assert.ok(match, name);
  return new Function('describeJsonError', 'renderOutputData',
    'return function(' + match[1] + '){' + match[2] + '}')(e => String(e.data), d => String(d));
}

function host() {
  const calls = {poll: [], finishError: [], resume: 0, logs: []};
  return {
    calls,
    isotopePid: 7,
    errorMessageDetail: 'message',
    handleIsotopeEvent: method('handleIsotopeEvent'),
    isStaleIsotopeGeneration: generation => generation !== 3,
    captureBindingsFromEvent() {},
    recordSessionEvent() { return null; },
    log(kind, text) { calls.logs.push([kind, text]); return calls.logs.length; },
    pollIsotope(term, generation) { calls.poll.push(generation); },
    finishError(term, text) { calls.finishError.push(text); },
    resumeTerm() { calls.resume += 1; }
  };
}

const term = {};
const shell = host();
shell.handleIsotopeEvent(term, {type: 'timeout', pid: 7}, 3);
assert.deepEqual(shell.calls.poll, [3], 'a timeout waits again for the running goal');
assert.deepEqual(shell.calls.finishError, [], 'a timeout does not end the query');
assert.equal(shell.calls.resume, 0, 'the query stays active, so Abort remains enabled');
const notices = shell.calls.logs.filter(([kind]) => kind !== 'transport').length;
assert.equal(notices, 1, 'the shell says once that the goal is still running');

shell.handleIsotopeEvent(term, {type: 'timeout', pid: 7}, 3);
assert.deepEqual(shell.calls.poll, [3, 3]);
assert.equal(shell.calls.logs.filter(([kind]) => kind !== 'transport').length, notices,
  'repeated timeouts of the same query are not announced again');

shell.handleIsotopeEvent(term, {type: 'abort', pid: 7}, 3);
assert.deepEqual(shell.calls.finishError, ['Computation aborted.']);
assert.equal(shell.calls.resume, 1);

const later = host();
later.handleIsotopeEvent(term, {type: 'timeout', pid: 7}, 3);
assert.equal(later.calls.logs.filter(([kind]) => kind !== 'transport').length, 1,
  'a new shell announces its own still-running query');

console.log('ISOTOPE timeout keeps the query running and Abort available');
