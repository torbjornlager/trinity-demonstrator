/* Gateway-only session bootstrap. Local Admin keeps its existing fetch paths. */
(function(root){
 'use strict';
 var config=root.TRINITY_ADMIN_ACCESS, lost=false, csrf='', heartbeat=null, checking=false;
 var channel=config && root.BroadcastChannel ? new BroadcastChannel('trinity-admin-session') : null;
 function closed(reason){
  if(lost || !config)return;lost=true;csrf='';if(heartbeat)clearInterval(heartbeat);
  document.querySelectorAll('input,textarea').forEach(function(input){input.value='';input.disabled=true;});
  var page=document.querySelector('.page');if(page){page.hidden=true;page.inert=true;page.style.setProperty('display','none','important');}
  root.location.replace(config.signedOut+(reason==='logout-unconfirmed'?'&reason=logout-unconfirmed':''));
 }
 function endpoint(path){
  if(!config)return path;
  if(path==='/version')return config.apiBase+'/admin/version';
  if(!/^\/admin(?:[/?]|$)/.test(path))throw new Error('Unsupported Admin endpoint');
  return config.apiBase+path;
 }
 var activityNodes=[];
 var ready=!config?Promise.resolve():fetch(config.session,{credentials:'same-origin',cache:'no-store'}).then(function(response){
  if(!response.ok){closed();throw new Error('Admin session unavailable');}return response.json();
 }).then(async function(session){
  if(lost)return;csrf=session.csrf;
  if(typeof csrf!=='string' || !csrf){closed();throw new Error('Admin session unavailable');}
  if(document.readyState==='loading')await new Promise(function(resolve){document.addEventListener('DOMContentLoaded',resolve,{once:true});});
  if(lost)return;
  var actions=document.querySelector('.hero-actions'),bar=document.createElement('div');bar.className='admin-session';
  activityNodes=session.nodes.map(node=>node.id).filter(id=>id!=='n0');
  var account=document.createElement('span');account.className='admin-account';account.textContent='Signed in as '+session.account;bar.appendChild(account);
  var selector=document.createElement('select');selector.setAttribute('aria-label','Admin node');
  session.nodes.forEach(function(node){var option=document.createElement('option');option.value=node.href;option.textContent=node.label;option.selected=node.id===config.node;selector.appendChild(option);});
  selector.addEventListener('change',function(){root.location.assign(selector.value);});bar.appendChild(selector);
  var logout=document.createElement('button');logout.className='button';logout.type='button';logout.textContent='Sign out';
  logout.addEventListener('click',async function(){logout.disabled=true;if(channel)channel.postMessage('logout');document.querySelectorAll('input,textarea').forEach(function(input){input.value='';input.disabled=true;});try{
   var response=await fetch(config.logout,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'X-CSRFToken':csrf,'Content-Type':'application/json'},body:JSON.stringify({node:config.node})});
   if(!response.ok){closed('logout-unconfirmed');return;}var data=await response.json();csrf='';root.location.assign(data.logout);
  }catch(_error){closed('logout-unconfirmed');}});bar.appendChild(logout);actions.prepend(bar);
  var heading=document.querySelector('.hero h1');heading.appendChild(document.createTextNode(' · '+config.node.toUpperCase()));
  document.querySelectorAll('a[href="/admin/metrics"]').forEach(function(a){a.href=endpoint('/admin/metrics');});
  document.querySelectorAll('#openStudioButton').forEach(function(a){a.href=config.studio;a.textContent='Open Studio';a.target='_blank';a.rel='noopener noreferrer';});
  heartbeat=setInterval(checkAccess,30000);
 });
 // The bootstrap may reject before the controller installs its handlers.
 ready.catch(function(){});
 async function request(path,options,activityNode){
  if(!config)return fetch(path,options);
  await ready;if(lost){var error=new Error('Admin access ended');error.status=401;throw error;}
  var init=Object.assign({},options,{credentials:'same-origin',cache:'no-store'});
  if(!['GET','HEAD'].includes((init.method||'GET').toUpperCase()))init.headers=Object.assign({},init.headers,{'X-CSRFToken':csrf});
  var url=endpoint(path);
  if(activityNode!==undefined){
   if(!activityNodes.includes(activityNode) || init.method ||
      !['/admin/activity','/admin/activity?source=history'].includes(path))throw new Error('Invalid activity scope');
   url='/nodes/'+encodeURIComponent(activityNode)+path;
  }
  var response=await fetch(url,init);
  if(response.status===401 || response.status===403)closed();
  if(lost){var ended=new Error('Admin access ended');ended.status=401;throw ended;}
  return response;
 }
 function checkAccess(){if(!config || lost || checking || document.hidden)return;checking=true;request(config.node==='n0'?'/admin/register':'/admin/posture',{cache:'no-store'}).catch(function(){}).finally(function(){checking=false;});}
 if(config){root.addEventListener('focus',checkAccess);document.addEventListener('visibilitychange',checkAccess);root.addEventListener('pagehide',function(){csrf='';if(heartbeat)clearInterval(heartbeat);});root.addEventListener('pageshow',function(event){if(event.persisted)root.location.reload();});if(channel)channel.onmessage=function(event){if(event.data==='logout')closed();};}
 root.TrinityAdminAccess={activityNodes:async()=>{await ready;return activityNodes.slice();},request:request,locked:function(){return lost;},endpoint:endpoint};
})(window);
