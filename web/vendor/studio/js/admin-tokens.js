/* Token UI owns transient secrets; only metadata is kept in its list model. */
(function(root) {
  'use strict';
  function create(options) {
    var section=document.getElementById('tokens'), fields=document.getElementById('tokenFields');
    var principal=document.getElementById('token-principal'), expiry=document.getElementById('token-expires');
    var label=document.getElementById('token-label'), issue=document.getElementById('issueTokenButton');
    var refresh=document.getElementById('refreshTokensButton'), wrap=document.getElementById('tokensTableWrap');
    var search=document.getElementById('tokensSearch'), filter=document.getElementById('tokensFilter');
    var secretPanel=document.getElementById('tokenSecretPanel'), secret=document.getElementById('tokenSecretValue');
    var tokens=[], loaded=false, stale=false, busy='', failure='', notice='', visible=false, timer=null, issuedId='', needsRefresh=false, secretEpoch=0;
    var touched = new Set();
    function text(id,value) { var el=document.getElementById(id); if(el.textContent!==value) el.textContent=value; return el; }
    function clearSecret() {
      secretEpoch++;secret.value=''; secret.type='password'; issuedId=''; secretPanel.hidden=true;
      text('tokenCopyStatus',''); text('revealTokenSecret','Reveal').setAttribute('aria-pressed','false');
    }
    function metadata(json) {
      if(!json || !Array.isArray(json.tokens)) throw new Error('Unusable token metadata');
      return json.tokens.map(function(t) {
        if(!t || typeof t.id!=='string' || !t.id || typeof t.principal_id!=='string' || !Array.isArray(t.capabilities) || !t.capabilities.every(function(c){return typeof c==='string';})) throw new Error('Unusable token metadata');
        function stamp(value) { return typeof value==='number' && Number.isFinite(value) && value>=0 ? value : 0; }
        return {id:t.id,principal_id:t.principal_id,capabilities:t.capabilities.slice(),label:typeof t.label==='string'?t.label:'',created_at:stamp(t.created_at),expires_at:stamp(t.expires_at),last_used_at:stamp(t.last_used_at),revoked:t.revoked===true};
      });
    }
    function status(t) { return t.revoked?'revoked':t.expires_at>0 && t.expires_at<=Date.now()/1000?'expired':'active'; }
    function escape(value) { return String(value).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }
    function date(value,empty) { return value>0 ? new Date(value*1000).toLocaleString() : empty; }
    function validate() {
      var principalError=principal.value.trim()?'':'Enter a principal.';
      var raw=expiry.value.trim(), value=Number(raw);
      var expiryError=expiry.validity.badInput || (raw!=='' && (!Number.isFinite(value) || value<=0)) ? 'Enter a positive duration, or leave blank for no expiry.' : '';
      [[principal,principalError],[expiry,expiryError]].forEach(function(pair) {
        var shown=touched.has(pair[0]) ? pair[1] : '';
        var error=text(pair[0].id+'-error',shown); error.hidden=!shown;
        pair[0].setAttribute('aria-invalid',shown?'true':'false'); pair[0].setCustomValidity(pair[1]);
      });
      var caps=Array.from(section.querySelectorAll('[name=token-capability]:checked')).map(function(input){return input.value;});
      text('tokenScopeCount',caps.length+(caps.length===1?' capability selected':' capabilities selected'));
      return {valid:!principalError && !expiryError,body:{principal:principal.value.trim(),capabilities:caps},expires:raw?value:null};
    }
    function matches(t) {
      return (filter.value==='all' || status(t)===filter.value) &&
        [t.id,t.principal_id,t.label,t.capabilities.join(' ')].join(' ').toLowerCase().includes(search.value.trim().toLowerCase());
    }
    function updateRows() {
      var shown=0, active=0, expired=0, revoked=0;
      var rows=new Map(Array.from(wrap.querySelectorAll('[data-token-row]')).map(function(el){return [el.dataset.tokenRow,el];}));
      tokens.forEach(function(t) {
        var state=status(t); if(state==='active')active++;else if(state==='expired')expired++;else revoked++;
        var row=rows.get(t.id);
        if(!row)return;
        var hidden=!matches(t);if(hidden && row.contains(document.activeElement))filter.focus({preventScroll:true});
        row.hidden=hidden; if(!row.hidden)shown++;
        var badge=row.querySelector('.tokens-status'); badge.className='tokens-status is-'+state;
        badge.textContent=state.charAt(0).toUpperCase()+state.slice(1);
        var button=row.querySelector('button'); button.disabled=!!busy || state==='revoked';
        button.textContent=busy==='revoke:'+t.id?'Revoking…':state==='revoked'?'Revoked':'Revoke';
      });
      text('tokensSummary',loaded ? shown+' of '+tokens.length+' tokens · '+active+' active · '+expired+' expired · '+revoked+' revoked'+(stale?' · stale list':'') : 'Token metadata has not loaded.');
      var empty=text('tokensListEmpty',!loaded?'Token list unavailable. Refresh to try again.':tokens.length?'No tokens match these filters.':'No tokens issued on this node.');
      empty.hidden=loaded && shown>0; wrap.hidden=!loaded || !tokens.length;
    }
    function renderList() {
      wrap.innerHTML='<table class="tokens-table"><caption class="visually-hidden">Issued token metadata</caption><thead><tr><th scope="col">Token</th><th scope="col">Scope</th><th scope="col">Activity</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead><tbody>'+tokens.map(function(t){
        return '<tr data-token-row="'+escape(t.id)+'"><td><div class="tokens-token-name">'+escape(t.principal_id)+'</div><code class="tokens-token-id">'+escape(t.id)+'</code>'+(t.label?'<div class="tokens-token-label">'+escape(t.label)+'</div>':'')+'</td><td>'+(t.capabilities.length?t.capabilities.map(function(c){return '<code class="tokens-scope">'+escape(c)+'</code>';}).join(''):'<span class="tokens-hint">No capabilities</span>')+'</td><td class="tokens-timeline">Created '+escape(date(t.created_at,'unknown'))+'<br>Expires '+escape(date(t.expires_at,'never'))+'<br>Last used '+escape(date(t.last_used_at,'never'))+'</td><td><span class="tokens-status"></span></td><td><button class="button" type="button" data-revoke-token="'+escape(t.id)+'" aria-label="'+escape('Revoke token '+t.id+' for '+t.principal_id)+'">Revoke</button></td></tr>';
      }).join('')+'</tbody></table>';
      updateRows();
    }
    function update() {
      var valid=validate(); fields.disabled=!!busy || !loaded; issue.disabled=!!busy || !loaded || !valid.valid || needsRefresh;
      issue.textContent=busy==='issue'?'Issuing…':'Issue token'; refresh.disabled=!!busy;
      text('tokensState',busy==='load'?'Loading tokens…':busy==='issue'?'Issuing token…':busy?'Revoking token…':!loaded?'Tokens unavailable':stale?'Token list stale':'Tokens up to date');
      text('tokensStateDetail',busy?'Waiting for this node.':notice || (loaded?'Manage credentials independently of principal policies.':'Refresh to load this node’s token metadata.'));
      var feedback=text('tokensFeedback',failure); feedback.hidden=!failure; updateRows();
    }
    function failed(error,action) {
      var denied=error && (error.status===401 || error.status===403);
      if(denied) {loaded=false;tokens=[];clearSecret();renderList();}
      failure=denied?'Admin access denied. Restore access and refresh the list.':action+(error && Number.isInteger(error.status)?' (HTTP '+error.status+')':'')+'. Your current form and last loaded list have been kept.';
      stale=loaded;
    }
    function load() {
      if(busy)return Promise.resolve(); busy='load';failure='';notice='';update();
      return options.request('',{method:'GET'}).then(function(json){tokens=metadata(json);loaded=true;stale=false;needsRefresh=false;renderList();}).catch(function(error){failed(error,'Could not load token metadata');}).finally(function(){busy='';update();});
    }
    function issueToken() {
      touched.add(principal);touched.add(expiry);
      var form=validate(); if(busy || !loaded || !form.valid)return;
      if(secret.value && !window.confirm('Issuing another token clears the displayed secret. Continue?'))return;
      clearSecret();var requestEpoch=secretEpoch;failure='';notice='';busy='issue';update();
      if(form.expires!==null)form.body.expires_in=form.expires;
      if(label.value.trim())form.body.label=label.value.trim();
      options.request('',{method:'POST',jsonBody:form.body}).then(function(json){
        var next;
        try {
          next=metadata(json);
          if(typeof json.token!=='string' || !json.token || typeof json.id!=='string' || !json.id) throw new Error('Unusable issue response');
        } catch(_error) {
          needsRefresh=true;stale=true;
          failure='The issue response was unreadable. Refresh the list before trying again; a token may have been issued.';return;
        }
        tokens=next;loaded=true;stale=false;renderList();
        if(visible && requestEpoch===secretEpoch){secret.value=json.token;issuedId=json.id;secretPanel.hidden=false;text('tokenCopyStatus','Secret ready to copy.');notice='Token issued. Copy its secret now.';}
        else notice='A token was issued while Tokens was closed. Its secret was cleared; revoke it and issue another if needed.';
      }).catch(function(error){needsRefresh=true;failed(error,'Could not confirm token issuance; refresh the list before trying again');}).finally(function(){busy='';update();});
    }
    function revoke(id) {
      if(busy)return; var item=tokens.find(function(t){return t.id===id;}); if(!item || item.revoked)return;
      if(!window.confirm('Revoke token '+id+' for '+item.principal_id+'? This cannot be undone.'))return;
      busy='revoke:'+id;failure='';notice='';update();
      options.request('?id='+encodeURIComponent(id),{method:'DELETE'}).then(function(json){
        var next=metadata(json), target=next.find(function(t){return t.id===id;});
        if(!target || !target.revoked)throw new Error('Unconfirmed revocation');
        tokens=next;loaded=true;stale=false;if(issuedId===id)clearSecret();renderList();notice='Token revoked.';
      }).catch(function(error){failed(error,'Could not confirm token revocation; refresh to check its status');}).finally(function(){busy='';update();});
    }
    function edited(event) {touched.add(event.target);update();}
    fields.addEventListener('input',edited);fields.addEventListener('change',edited);
    fields.addEventListener('focusout',function(event){if(event.target===principal || event.target===expiry){touched.add(event.target);update();}});
    search.addEventListener('input',updateRows);filter.addEventListener('change',updateRows);
    issue.addEventListener('click',issueToken);refresh.addEventListener('click',load);
    wrap.addEventListener('click',function(event){var button=event.target.closest('[data-revoke-token]');if(button)revoke(button.dataset.revokeToken);});
    document.getElementById('dismissTokenSecret').addEventListener('click',clearSecret);
    document.getElementById('revealTokenSecret').addEventListener('click',function(){
      var reveal=secret.type==='password';secret.type=reveal?'text':'password';
      text('revealTokenSecret',reveal?'Hide':'Reveal').setAttribute('aria-pressed',String(reveal));
    });
    document.getElementById('copyTokenSecret').addEventListener('click',async function(){
      if(!secret.value)return;
      try {await navigator.clipboard.writeText(secret.value);text('tokenCopyStatus','Token copied.');}
      catch(_error){text('tokenCopyStatus','Copy unavailable. Reveal and select the token to copy manually.');secret.focus();secret.select();}
    });
    root.addEventListener('pagehide',clearSecret);
    function show(value) {
      visible=value;if(timer){clearInterval(timer);timer=null;}
      if(value){updateRows();timer=setInterval(updateRows,1000);}else clearSecret();
    }
    update();
    return {load:load,show:show};
  }
  root.TrinityAdminTokens={create:create};
})(window);
