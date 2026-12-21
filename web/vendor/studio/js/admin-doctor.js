/* Doctor presentation only. Diagnostics and authorization remain on the node. */
(function(root) {
  'use strict';
  var ranks={ok:0,warn:1,fail:2};
  var labels={ok:'Passed',warn:'Warning',fail:'Failure'};
  var titles={sandbox:'Sandbox',auth:'Authentication',resource_ceilings:'Resource ceilings',tls:'Forwarded HTTPS',token_persistence:'Token storage',log_retention:'Interaction log',maintenance:'Maintenance'};
  function escape(value) { return String(value).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }
  function validStatus(value) { return Object.prototype.hasOwnProperty.call(ranks,value); }
  function validate(data) {
    if (!data || !validStatus(data.status) || !Array.isArray(data.checks)) throw new Error('Invalid diagnostic report');
    var seen=Object.create(null),worst=0;
    data.checks.forEach(function(check) {
      if (!check || typeof check.id!=='string' || !check.id.trim() || seen[check.id] || !validStatus(check.status) || typeof check.message!=='string') throw new Error('Invalid diagnostic check');
      seen[check.id]=true;worst=Math.max(worst,ranks[check.status]);
    });
    if (data.checks.length && ranks[data.status]!==worst) throw new Error('Inconsistent diagnostic status');
    return {status:data.status,checks:data.checks.map(function(c){return {id:c.id,status:c.status,message:c.message};})};
  }
  function create(options) {
    var get=function(id){return document.getElementById(id);};
    var button=get('refreshDoctorButton'),hero=get('doctorHeroButton'),panel=get('doctor');
    var report=null,checkedAt='',pending=null;
    function heading(text,status) {
      get('doctorState').textContent=text;get('doctorState').className='doctor-state'+(status?' doctor-'+status:'');
    }
    function heroState(text,status) { hero.textContent='Doctor: '+text;hero.className='button doctor-hero-button'+(status?' doctor-'+status:''); }
    function feedback(text) { get('doctorFeedback').hidden=!text;get('doctorFeedback').textContent=text || ''; }
    function render() {
      var checks=report ? report.checks : [];
      get('doctorCounts').hidden=!report || !checks.length;
      get('doctorChecks').hidden=!checks.length;get('doctorEmpty').hidden=!!checks.length;
      get('doctorEmpty').textContent=report ? 'The node returned no diagnostic checks.' : 'No diagnostic report is available. Run checks to retry.';
      ['ok','warn','fail'].forEach(function(status){get('doctor'+status.charAt(0).toUpperCase()+status.slice(1)+'Count').textContent=checks.filter(function(c){return c.status===status;}).length;});
      get('doctorChecks').innerHTML=checks.slice().sort(function(a,b){return ranks[b.status]-ranks[a.status];}).map(function(check){
        var title=Object.prototype.hasOwnProperty.call(titles,check.id) ? titles[check.id] : check.id.replace(/[_-]+/g,' ').replace(/^./,function(c){return c.toUpperCase();});
        return '<li class="doctor-check doctor-check-'+check.status+'"><div class="doctor-check-heading"><div><h4>'+escape(title)+'</h4><code>'+escape(check.id)+'</code></div><span class="doctor-badge doctor-'+check.status+'">'+labels[check.status]+'</span></div><p>'+escape(check.message)+'</p></li>';
      }).join('');
    }
    function load() {
      if (pending) return pending;
      var restoreFocus=document.activeElement===button;
      button.disabled=true;button.textContent='Running checks…';panel.setAttribute('aria-busy','true');feedback('');
      heading('Checking…');heroState('Checking');
      get('doctorStateDetail').textContent=report ? 'Refreshing the report. Previous results from '+checkedAt+' are shown below.' : 'Reading this node’s diagnostic report.';
      get('doctorResultsLabel').textContent=report ? 'Previous results · '+checkedAt : 'Waiting for results';
      if(!report)get('doctorEmpty').textContent='Loading diagnostics…';
      pending=Promise.resolve().then(function(){return options.request('/admin/doctor',{cache:'no-store'});}).then(function(data){
        report=validate(data);checkedAt=new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'});render();
        if(!report.checks.length){heading('No checks reported');heroState('No checks');}
        else {var title={ok:'All checks passed',warn:'Warnings found',fail:'Failures found'}[report.status];heading(title,report.status);heroState({ok:'Passed',warn:'Warnings',fail:'Failures'}[report.status],report.status);}
        get('doctorStateDetail').textContent='Checked at '+checkedAt+'. This report reflects the node’s settings and this request.';
        get('doctorResultsLabel').textContent=report.checks.length ? report.checks.length+' checks · attention first' : 'No checks';return true;
      }).catch(function(error){
        var denied=error && (error.status===401 || error.status===403);
        if(denied){report=null;checkedAt='';}
        render();
        heading(denied?'Access denied':'Report unavailable');heroState('Unavailable');
        get('doctorStateDetail').textContent=report ? 'The latest check did not complete. Previous results from '+checkedAt+' remain below.' : 'The node’s current diagnostic state could not be established.';
        get('doctorResultsLabel').textContent=report ? 'Previous results · '+checkedAt : 'No current results';
        feedback(denied ? 'Doctor requires Admin access. Restore access, then run checks again.' : 'Could not load a valid diagnostic report. Run checks to retry.');return false;
      }).finally(function(){pending=null;button.disabled=false;button.textContent='Run checks';panel.setAttribute('aria-busy','false');if(restoreFocus && panel.classList.contains('is-active') && (document.activeElement===document.body || document.activeElement===button))button.focus();});
      return pending;
    }
    button.addEventListener('click',load);return {load:load};
  }
  root.TrinityAdminDoctor={create:create};
})(window);
