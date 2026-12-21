/* Read-only Overview snapshots and explicit maintenance changes. */
(function(root) {
  'use strict';
  function escape(value) { return String(value).replace(/[&<>"']/g, function(c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function object(value) { if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid response'); return value; }
  function number(value) { return typeof value === 'number' && Number.isFinite(value) && value >= 0; }
  function count(value) { return number(value) ? value.toLocaleString('en-US') : 'Not reported'; }
  function duration(value) {
    if (!number(value)) return 'Not reported';
    if (value >= 86400 && value % 86400 === 0) return count(value / 86400) + (value === 86400 ? ' day' : ' days');
    if (value >= 3600 && value % 3600 === 0) return count(value / 3600) + (value === 3600 ? ' hour' : ' hours');
    if (value >= 60 && value % 60 === 0) return count(value / 60) + ' min';
    return count(value) + ' s';
  }
  function chips(items, empty) {
    if (!Array.isArray(items)) return 'Not reported';
    return items.length ? items.map(function(item) { return '<span class="overview-chip">' + escape(item) + '</span>'; }).join('') : escape(empty);
  }
  function row(label, html) { return '<div><dt>' + escape(label) + '</dt><dd>' + html + '</dd></div>'; }
  function bytes(value, zero) {
    if (!number(value)) return 'Not reported';
    if (!value) return escape(zero);
    var power = Math.min(3, Math.floor(Math.log(value) / Math.log(1024)));
    return escape((value / Math.pow(1024, power)).toLocaleString('en-US', {maximumFractionDigits:2})) + ' ' + ['B','KiB','MiB','GiB'][power] + '<span class="overview-value-detail">' + count(value) + ' bytes</span>';
  }
  function create(options) {
    var get = function(id) { return document.getElementById(id); };
    var refresh = get('refreshOverviewButton'), toggle = get('maintenanceToggleButton');
    var pending = null, writing = false, maintenance = null;
    var containers = {Limits:['overviewLimits','overviewLog'], Posture:['postureBody'], Build:['versionFooter']};
    function feedback(kind, text) { var el=get('overview'+kind+'Error'); el.hidden=!text; el.textContent=text || ''; }
    function buttons() { refresh.disabled=!!pending || writing; toggle.disabled=!!pending || writing || maintenance === null; }
    function visibility(kind, visible) { (containers[kind] || []).forEach(function(id) { get(id).hidden=!visible; }); }
    function renderMaintenance() {
      var badge=get('maintenanceBadge');
      badge.textContent=maintenance === null ? 'State unavailable' : maintenance ? 'Draining' : 'Accepting work';
      badge.classList.toggle('is-maintenance', maintenance === true); badge.classList.toggle('is-serving', maintenance === false);
      get('maintenanceDescription').textContent=maintenance === null ? 'Refresh to check the node’s state before changing it.' : maintenance ? 'New execution work is refused. Existing work can drain; readiness returns HTTP 503.' : 'Maintenance is off. New execution work is admitted subject to the node’s normal limits.';
      toggle.textContent=writing ? 'Applying…' : maintenance ? 'Exit maintenance' : 'Enter maintenance'; buttons();
    }
    function renderLimits(data) {
      object(data);
      if (!['max_actors','max_call_inferences','max_actor_stack_bytes','max_interaction_log_bytes','max_interaction_log_backups'].some(function(k) { return number(data[k]); })) throw new Error('Missing startup limits');
      get('overviewMaxActors').textContent=data.max_actors === 0 ? 'Unlimited' : count(data.max_actors);
      get('overviewMaxInferences').textContent=data.max_call_inferences === 0 ? 'Unlimited' : count(data.max_call_inferences);
      get('overviewMaxStack').innerHTML=bytes(data.max_actor_stack_bytes,'SWI default');
      get('overviewLogBytes').innerHTML=bytes(data.max_interaction_log_bytes,'Rotation off');
      get('overviewLogBackups').textContent=data.max_interaction_log_backups === 0 ? 'None' : count(data.max_interaction_log_backups);
    }
    function renderPosture(data) {
      object(data); if (!Object.keys(data).length) throw new Error('Missing posture');
      var origins=data.load_uri_allowed_origins;
      var autoBan=number(data.auto_ban_threshold) ? data.auto_ban_threshold === 0 ? 'Off' : count(data.auto_ban_threshold) + ' offenses / ' + duration(data.auto_ban_window_seconds) + ' → ban ' + duration(data.auto_ban_seconds) : 'Not reported';
      get('postureBody').innerHTML=[
        row('Authenticated default capabilities',chips(data.authenticated_default_capabilities,'None — unlisted authenticated principals are denied')),
        row('Anonymous identity',data.anon_per_ip === true || data.anon_per_ip === 'true' ? 'Per client IP' : data.anon_per_ip === false || data.anon_per_ip === 'false' ? 'Shared across anonymous traffic' : 'Not reported'),
        row('Source-loading origins',typeof origins === 'string' ? escape(origins === 'unrestricted' ? 'Unrestricted — any origin' : origins) : chips(origins,'None — no origin allowed')),
        row('Advertised RELATION patterns',chips(data.relation_patterns,'None')),
        row('IP allowlist',chips(data.ip_allowlist,'None — all IPs allowed by this list')),
        row('IP blocklist',chips(data.ip_blocklist,'None')),
        row('Auto-ban',escape(autoBan)),
        row('In-memory event log',escape(count(data.log_capacity)+' events · '+duration(data.log_retention_seconds)+' retention'))
      ].join('');
    }
    function renderBuild(data) {
      object(data); if (!['web_prolog','protocol','swipl','git'].some(function(k) { return data[k] != null; })) throw new Error('Missing build information');
      get('versionFooter').innerHTML=[['Web Prolog',data.web_prolog],['Protocol',data.protocol],['SWI-Prolog',data.swipl],['Revision',data.git === 'unknown' ? null : data.git]].map(function(item) { return row(item[0],escape(item[1] == null || item[1] === '' ? 'Not reported' : item[1])); }).join('');
    }
    function read(kind, url, render) {
      feedback(kind,''); visibility(kind,false);
      return options.request(url,{cache:'no-store'}).then(function(data) { render(data); visibility(kind,true); return true; }).catch(function() {
        if (kind === 'Maintenance') { maintenance=null; renderMaintenance(); }
        feedback(kind,'Could not load '+(kind === 'Limits' ? 'startup limits' : kind === 'Posture' ? 'security posture' : kind === 'Build' ? 'build information' : 'maintenance state')+'. Refresh overview to retry.');
        return false;
      });
    }
    function load() {
      if (pending) return pending;
      if (writing) return Promise.resolve();
      maintenance=null; renderMaintenance(); get('overviewStatus').textContent='Refreshing overview…';
      get('overview').setAttribute('aria-busy','true');
      pending=Promise.all([
        read('Limits','/admin/config',renderLimits), read('Posture','/admin/posture',renderPosture), read('Build','/version',renderBuild),
        read('Maintenance','/admin/maintenance',function(data) { object(data); if (typeof data.maintenance !== 'boolean') throw new Error('Invalid state'); maintenance=data.maintenance; renderMaintenance(); })
      ]).then(function(results) {
        get('overviewStatus').textContent=results.every(Boolean) ? 'Overview up to date · '+new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}) : 'Some overview data is unavailable. Refresh to retry.';
      }).finally(function() { pending=null; get('overview').setAttribute('aria-busy','false'); buttons(); });
      buttons(); return pending;
    }
    refresh.addEventListener('click',load);
    toggle.addEventListener('click',function() {
      if (writing || pending || maintenance === null) return;
      var next=!maintenance;
      if (next && !root.confirm('Enter maintenance mode? New execution work will be refused and readiness will return HTTP 503 while existing work drains.')) return;
      writing=true; feedback('Maintenance',''); renderMaintenance();
      options.request('/admin/maintenance',{method:'POST',jsonBody:{enabled:next}}).then(function(data) {
        object(data); if (typeof data.maintenance !== 'boolean') throw new Error('Invalid state'); maintenance=data.maintenance;
        get('overviewStatus').textContent=maintenance ? 'Maintenance enabled. The node is draining.' : 'Maintenance disabled. The node is accepting work.';
      }).catch(function() {
        maintenance=null; feedback('Maintenance','Could not confirm the maintenance change. Refresh overview to check the node’s state before retrying.');
      }).finally(function() { writing=false; renderMaintenance(); });
    });
    buttons(); return {load:load};
  }
  root.TrinityAdminOverview={create:create};
})(window);
