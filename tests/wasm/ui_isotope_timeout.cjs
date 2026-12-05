'use strict';
// An ISOTOPE HTTP `timeout` event ends only that request: the node leaves the
// goal running. The shell must keep the query active, so that Abort stays
// available, and wait again for the next event. When the node ends the session
// instead (`down`, e.g. at the per-visitor CPU allowance) or reports it lost
// (`session_lost`), the shell ends the query and forgets the session, so that
// the next query spawns a new one.
//   node tests/wasm/ui_isotope_timeout.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '../../web/demonstrator.html'), 'utf8');

function method(name, optional) {
  const match = html.match(new RegExp('^          ' + name + ': function\\(([^)]*)\\) \\{([\\s\\S]*?)^          \\},', 'm'));
  if (!match && optional) return function() {};
  assert.ok(match, name);
  return new Function('describeJsonError', 'renderOutputData',
    'return function(' + match[1] + '){' + match[2] + '}')(e => String(e.data), d => String(d));
}

function host() {
  const calls = {poll: [], finishError: [], resume: 0, logs: []};
  return {
    calls,
    isotopePid: 7,
    isotopeLoadedText: 'item(apple).',
    editorDirty: false,
    pendingPromptPid: null,
    pendingPromptRef: null,
    transportMode: 'isotope',
    errorMessageDetail: 'message',
    handleIsotopeEvent: method('handleIsotopeEvent'),
    forgetIsotopeSession: method('forgetIsotopeSession', true),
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

function assertSessionForgotten(shell, label) {
  assert.equal(shell.calls.finishError.length, 1, label + ': the query ends');
  assert.equal(shell.calls.resume, 1, label + ': the terminal resumes');
  assert.deepEqual(shell.calls.poll, [3, 3], label + ': no further polling');
  assert.equal(shell.isotopePid, null, label + ': the session is forgotten');
  assert.equal(shell.isotopeLoadedText, '', label + ': its loaded program is forgotten');
  assert.equal(shell.editorDirty, true, label + ': the next session loads the current program');
  assert.ok(!/Unexpected response/.test(shell.calls.finishError[0]), label + ': ' + shell.calls.finishError[0]);
}

// N2's per-visitor CPU allowance ends a non-terminating goal's session while
// the shell is still waiting through request timeouts.
const ended = host();
ended.handleIsotopeEvent(term, {type: 'timeout', pid: 7}, 3);
ended.handleIsotopeEvent(term, {type: 'timeout', pid: 7}, 3);
ended.handleIsotopeEvent(term, {type: 'down', pid: 7, reason: 'true', ref: "7@'https://n2.example'"}, 3);
assertSessionForgotten(ended, 'down');

const lost = host();
lost.handleIsotopeEvent(term, {type: 'timeout', pid: 7}, 3);
lost.handleIsotopeEvent(term, {type: 'timeout', pid: 7}, 3);
lost.handleIsotopeEvent(term, {type: 'error', pid: 7, code: 'session_lost',
  data: 'isotope_session 7 does not exist (session lost: ended or expired)'}, 3);
assertSessionForgotten(lost, 'session_lost');

// Other errors leave the session in place.
const failed = host();
failed.handleIsotopeEvent(term, {type: 'error', pid: 7, data: 'Unknown procedure: foo/0'}, 3);
assert.equal(failed.isotopePid, 7);
assert.equal(failed.isotopeLoadedText, 'item(apple).');

console.log('ISOTOPE timeout keeps the query running and Abort available; a session the node ends is forgotten');
