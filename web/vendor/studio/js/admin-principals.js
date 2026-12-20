/* Principal policy presentation. Requests are provided by the Admin controller. */
(function(root) {
  'use strict';
  var allowed = ['public_read', 'execute', 'source_load_server_predicates', 'source_load_uri', 'admin'];
  function parse(text) {
    var value;
    try { value = JSON.parse(text); }
    catch (error) { return {error: 'JSON syntax: ' + error.message, syntaxValid: false}; }
    var result = {value: value, syntaxValid: true, error: ''};
    if (!Array.isArray(value)) result.error = 'The policy must be a JSON array, for example [].';
    else value.some(function(entry, index) {
      var prefix = 'Entry ' + (index + 1) + ': ';
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) result.error = prefix + 'use an object with id and capabilities.';
      else if (typeof entry.id !== 'string' || entry.id.length === 0) result.error = prefix + 'id must be a non-empty string.';
      else if (Object.prototype.hasOwnProperty.call(entry, 'profile')) result.error = prefix + 'principal-specific profiles are not supported. Set the node profile in Config.';
      else if (!Array.isArray(entry.capabilities)) result.error = prefix + 'capabilities must be an array.';
      else entry.capabilities.some(function(capability) {
        if (typeof capability !== 'string' || allowed.indexOf(capability.toLowerCase()) === -1) {
          result.error = prefix + 'use only the capabilities listed in the reference.';
          return true;
        }
        return false;
      });
      return !!result.error;
    });
    return result;
  }
  function signature(value) {
    return JSON.stringify(value, function(key, entry) {
      if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
        return Object.fromEntries(Object.keys(entry).sort().map(function(name) { return [name, entry[name]]; }));
      }
      return entry;
    });
  }
  function create(options) {
    var input = document.getElementById('principalsText');
    var save = document.getElementById('savePrincipalsButton');
    var reload = document.getElementById('refreshPrincipalsButton');
    var reset = document.getElementById('reloadPrincipalsButton');
    var format = document.getElementById('prettyPrincipalsButton');
    var loaded = false, baseline = '', loading = false, saving = false, failure = '';
    function busy() { return loading || saving; }
    function hasEdits() { return loaded && input.value !== baseline; }
    function inspect() {
      var result = parse(input.value);
      result.dirty = loaded && (result.error ? hasEdits() : signature(result.value) !== signature(JSON.parse(baseline)));
      return result;
    }
    function confirmDiscard() {
      return !hasEdits() || window.confirm('Discard pending Principals edits?');
    }
    function position() {
      var before = input.value.slice(0, input.selectionStart), lines = before.split('\n');
      document.getElementById('principalsPosition').textContent = 'Line ' + lines.length + ', column ' + (lines[lines.length - 1].length + 1);
    }
    function text(id, value) {
      var node = document.getElementById(id);
      if (node.textContent !== value) node.textContent = value;
      return node;
    }
    function update() {
      var result = inspect(), locked = busy() || !loaded;
      var waiting = loading || (!loaded && options.pageLoading());
      input.disabled = locked;
      save.disabled = locked || !!result.error || !result.dirty;
      reload.disabled = busy() || options.pageLoading();
      reset.disabled = locked || !hasEdits();
      format.disabled = locked || !result.syntaxValid;
      input.setAttribute('aria-invalid', loaded && result.error ? 'true' : 'false');
      input.setCustomValidity(loaded ? result.error : '');
      document.querySelector('.principals-editor-panel').classList.toggle('is-dirty', result.dirty);
      var label = saving ? 'Saving policy…' : waiting ? 'Loading policy…' : !loaded ? 'Policy unavailable' :
        result.error ? 'Invalid policy' : result.dirty ? 'Pending changes' : 'Policy up to date';
      var badge = text('principalsState', label);
      badge.className = 'principals-state' + (loaded && result.error ? ' is-invalid' : result.dirty ? ' is-dirty' : '');
      text('principalsStateDetail', saving || waiting ? 'Waiting for this node.' : !loaded ? 'Reload to try again.' :
        result.error ? 'Fix the validation message below the editor.' : result.dirty ? 'Save to replace this node’s policy.' :
        hasEdits() ? 'Formatting changed; policy values match this node.' : 'Policy matches this node.');
      var validation = text('principalsValidation', loaded ? result.error : '');
      validation.hidden = !loaded || !result.error;
      var feedback = text('principalsFeedback', failure); feedback.hidden = !failure;
      text('principalsCount', !loaded ? 'Policy not loaded' : result.error ? 'Policy needs attention' :
        result.value.length + (result.value.length === 1 ? ' principal' : ' principals') + ' · ' + input.value.split('\n').length + ' lines');
      save.textContent = saving ? 'Saving…' : 'Save policy';
      position();
      return result;
    }
    function notify() { update(); options.onBusyChange(); }
    function accept(json) {
      if (!json || !Array.isArray(json.principals) || parse(JSON.stringify(json.principals)).error) {
        throw new Error('The node returned an unreadable policy. Reload to check the active policy. Your edits have been kept.');
      }
      baseline = JSON.stringify(json.principals, null, 2);
      loaded = true; input.value = baseline;
    }
    function load() {
      if (busy()) return Promise.resolve();
      loading = true; failure = ''; notify();
      return options.request({method:'GET'}).then(accept).catch(function(error) {
        failure = error && error.message ? error.message : 'Could not load the policy. Your edits have been kept.';
        throw error;
      }).finally(function() { loading = false; notify(); });
    }
    function savePolicy() {
      var result = inspect();
      if (busy() || !loaded || result.error || !result.dirty) return Promise.resolve();
      saving = true; failure = ''; notify();
      return options.request({method:'POST', jsonBody:{principals:result.value}}).then(function(json) {
        accept(json); options.status('success','Principal policy saved for this running node.');
      }).catch(function(error) {
        failure = error && error.message ? error.message : 'Could not save the policy. Your edits have been kept.';
        options.status('error',failure);
      }).finally(function() { saving = false; notify(); });
    }
    input.addEventListener('input', update);
    ['click','keyup','select'].forEach(function(event) { input.addEventListener(event, position); });
    save.addEventListener('click', savePolicy);
    reload.addEventListener('click', function() {
      if (!confirmDiscard()) return;
      load().then(function() { options.status('success','Principal policy reloaded.'); }).catch(function(error) { options.status('error',error.message); });
    });
    reset.addEventListener('click', function() {
      if (busy() || !loaded || !confirmDiscard()) return;
      input.value = baseline; failure = ''; update();
    });
    format.addEventListener('click', function() {
      if (busy() || !loaded) return;
      var result = inspect();
      if (!result.syntaxValid) return;
      input.value = JSON.stringify(result.value, null, 2); update();
    });
    update();
    return {load:load, update:update, isBusy:busy, hasEdits:hasEdits};
  }
  root.TrinityAdminPrincipals = {create:create};
})(window);
