/* Config presentation and validation. The Admin controller owns API requests. */
(function(root) {
  "use strict";
  var section = document.getElementById("config");
  var fields = Array.from(section.querySelectorAll("[data-config-key]"));
  function filter() {
    var query = document.getElementById("configCapabilitySearch").value.trim().toLowerCase();
    var rows = Array.from(section.querySelectorAll(".family-row"));
    var visible = 0;
    rows.forEach(function(row) {
      row.hidden = query !== "" && row.textContent.toLowerCase().indexOf(query) === -1;
      if (!row.hidden) visible++;
    });
    document.getElementById("configCapabilitySummary").textContent = visible + " of " + rows.length + " capabilities";
    document.getElementById("configCapabilityEmpty").hidden = !rows.length || visible !== 0;
  }
  document.getElementById("configCapabilitySearch").addEventListener("input", filter);
  section.querySelectorAll("[data-config-jump]").forEach(function(button) {
    button.addEventListener("click", function() {
      var target = document.getElementById(button.dataset.configJump);
      target.tabIndex = -1;
      target.focus({preventScroll: true});
      target.scrollIntoView({block: "center", behavior: "smooth"});
    });
  });
  function changes(baseline, payload) {
    var patch = {};
    Object.keys(payload).forEach(function(key) {
      if (JSON.stringify(payload[key]) !== JSON.stringify(baseline[key])) patch[key] = payload[key];
    });
    return patch;
  }
  function impact(patch) {
    var labels = {
      profile: "Profile", auth: "Authentication", sandbox: "Sandbox",
      builtin_families: "Built-in capabilities", time_limit: "Execution limit", idle_limit: "Idle limit"
    };
    var affected = Object.keys(patch).filter(function(key) { return labels[key]; });
    if (!affected.length) return "";
    return "Changing " + affected.map(function(key) { return labels[key]; }).join(", ") +
      " will end all active HTTP toplevel sessions and WebSocket actors on this node.";
  }
  function update(state) {
    var errors = 0, changed = 0;
    fields.forEach(function(input) {
      var raw = input.value.trim(), kind = input.dataset.configKind, number = Number(raw);
      var valid = kind === "select" || (kind === "limit" && raw.toLowerCase() === "infinite") ||
        (raw !== "" && Number.isFinite(number) && number > 0 && (kind !== "integer" || Number.isInteger(number)));
      var message = valid || !state.loaded ? "" : kind === "integer" ? "Enter a positive whole number." :
        kind === "limit" ? "Enter a positive number or infinite." : "Enter a positive number.";
      var error = document.getElementById(input.id + "-error");
      error.textContent = message; error.hidden = !message;
      input.setAttribute("aria-invalid", message ? "true" : "false");
      input.setCustomValidity(message);
      input.closest(".field").classList.toggle("is-invalid", !!message);
      var modified = state.loaded && state.payload[input.dataset.configKey] !== state.baseline[input.dataset.configKey];
      input.closest(".field").classList.toggle("is-modified", modified);
      if (modified) changed++;
      if (message) errors++;
    });
    var previousFamilies = new Map((state.baseline.builtin_families || []).map(function(family) { return [family.id, family.profiles]; }));
    (state.payload.builtin_families || []).forEach(function(family) {
      var previous = previousFamilies.get(family.id) || {};
      Object.keys(family.profiles).forEach(function(profile) {
        if (family.profiles[profile] !== previous[profile]) changed++;
      });
    });
    section.querySelectorAll("fieldset.config-group").forEach(function(fieldset) { fieldset.disabled = state.locked; });
    var badge = document.getElementById("configStateBadge");
    badge.className = "config-state" + (state.dirty ? " is-dirty" : "");
    badge.textContent = state.saving ? "Applying changes…" : state.reading ? "Loading settings…" :
      !state.loaded ? "Settings unavailable" : state.dirty ? "Pending changes" : "Runtime config applied";
    document.getElementById("configStateDetail").textContent = errors ? errors + " fields need attention" :
      state.dirty ? changed + (changed === 1 ? " changed setting" : " changed settings") : state.loaded ? "Settings match this node." : "Reload to try again.";
    document.getElementById("saveConfigButton").textContent = state.saving ? "Applying…" : "Apply changes";
    var warning = document.getElementById("configImpact");
    var message = state.dirty ? impact(changes(state.baseline, state.payload)) : "";
    if (warning.textContent !== message) warning.textContent = message;
    warning.hidden = !message;
    var feedback = document.getElementById("configFeedback");
    feedback.textContent = state.error; feedback.hidden = !state.error;
    return errors === 0;
  }
  root.TrinityAdminConfig = {update: update, filter: filter, changes: changes, impact: impact};
})(window);
