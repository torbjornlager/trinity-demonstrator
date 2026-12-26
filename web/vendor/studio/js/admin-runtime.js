/* Aggregate Runtime charts. Sampling never replaces the operator's session
   lists or action controls. Chart controls also stay mounted across samples. */
(function(root) {
  'use strict';
  // Labels are fixed UI strings. Keep the actual count when a limit is
  // lowered below current use, even though the visual bar stops at 100%.
  function usage(label, used, limit, detail, bytes) {
    var box = document.createElement('div');
    box.className = 'runtime-usage';
    function line(tag, text) {
      var element = document.createElement(tag);
      element.textContent = text;
      box.appendChild(element);
    }
    function amount(n) {
      if (!bytes || n < 1024) return n.toLocaleString() + (bytes ? ' B' : '');
      var mib = n >= 1048576;
      return (n / (mib ? 1048576 : 1024)).toLocaleString(undefined,{maximumFractionDigits:1}) + (mib ? ' MiB' : ' KiB');
    }
    line('span', label);
    if (!Number.isFinite(used) || used < 0) {
      line('b', 'Unavailable');
      if (limit > 0) line('small', 'Limit ' + amount(limit));
      return box.outerHTML;
    }
    var suffix = limit === 0 ? (bytes ? 'Rotation off' : 'Unlimited') : 'Limit unavailable';
    line('b', amount(used) + (limit > 0 ? ' / ' + amount(limit) : ' · ' + suffix));
    if (limit > 0) {
      var percentage = used / limit * 100;
      var bar = document.createElement('div');
      bar.className = 'usage-track';
      bar.setAttribute('aria-hidden','true');
      var fill = document.createElement('div');
      fill.style.width = Math.min(100,percentage) + '%';
      bar.appendChild(fill);
      box.appendChild(bar);
      box.classList.toggle('at-limit', used >= limit);
      var pct = percentage > 0 && percentage < 1 ? '<1' : Math.floor(percentage);
      detail = pct + '% used' + (detail ? ' · ' + detail : '');
    }
    if (detail) line('small',detail);
    return box.outerHTML;
  }

  function showCapacity(values) {
    var box = document.getElementById('resourceUsage');
    if (!values || [values.actors_live, values.cache_entries, values.limit_log_bytes].every(function(n){return n === undefined;})) {
      box.hidden = true;
      box.replaceChildren();
      return;
    }
    box.hidden = false;
    box.innerHTML = usage('Actor slots', values.actors_live + values.actors_reserved, values.limit_max_actors,
      values.actors_live + ' live · ' + values.actors_reserved + ' pending') +
      usage('Continuation cache', values.cache_entries, values.limit_cache_entries, 'Entries on this node') +
      usage('Interaction log', values.log_bytes, values.limit_log_bytes, 'Current file', true);
  }

  root.TrinityRuntimeMetrics = {usage: usage, create: function() {
    var groups = [
      {name:'Process resources', fields:[['process_resident_bytes','Resident memory'],['threads','Prolog threads']]},
      {name:'Traffic and sessions', fields:[['requests_total','Requests since restart'],['errors_total','Execution errors since restart'],['active_sessions','HTTP sessions'],['active_ws_connections','WebSockets'],['active_ws_actors','WebSocket actors'],['recent_errors','Errors in retained log']]},
      {name:'Actor tracing', fields:[['trace_subscriptions','Trace subscriptions'],['trace_actor_memberships','Actor memberships'],['trace_forwarded','Forwarding entries'],['trace_remote_children','Remote children']]}
    ];
    var grid = document.getElementById('metricsGrid');
    var panel = document.getElementById('metricsPanel');
    var status = document.getElementById('metricsStatus');
    var automatic = document.getElementById('metricsAuto');
    var range = document.getElementById('metricsWindow');
    var clear = document.getElementById('metricsClear');
    var history = [], cards = [], selected = null, timer, controller, active = false;
    var state = 'loading', notice = '', lastUptime;
    var period = 5000, retention = 15 * 60000;

    function clock(time) { return new Date(time).toLocaleTimeString(); }
    function format(key, value, compact) {
      if (value === undefined) return '—';
      if (key === 'process_resident_bytes') return (value / 1048576).toFixed(1) + ' MiB';
      return compact && value >= 10000 ? new Intl.NumberFormat(undefined,{notation:'compact',maximumFractionDigits:1}).format(value) : value.toLocaleString();
    }
    function parse(text) {
      var values = Object.create(null);
      text.split(/\r?\n/).forEach(function(line) {
        var match = /^web_prolog_(\w+)\s+(\S+)$/.exec(line);
        if (match && Number.isFinite(Number(match[2]))) values[match[1]] = Number(match[2]);
      });
      if (values.threads === undefined) throw new Error('Missing metrics');
      return values;
    }
    function visible() {
      if (!history.length) return [];
      var end = history[history.length - 1].time;
      return history.filter(function(row) { return row.time >= end - Number(range.value) * 60000; });
    }
    function inspect(card, index) {
      var rows = visible();
      if (!rows.length) return;
      index = Math.max(0, Math.min(rows.length - 1, index));
      selected = {key:card.key, time:rows[index].time};
      render();
    }
    function createCards() {
      grid.replaceChildren(); cards = [];
      groups.forEach(function(group) {
        var section = document.createElement('section');section.className = 'metric-group';
        var heading = document.createElement('h4');heading.className = 'metric-group-title';heading.textContent = group.name;
        var list = document.createElement('div');list.className = 'metric-cards';
        section.append(heading,list);grid.append(section);
        group.fields.forEach(function(field) {
          var key = field[0], counter = key.endsWith('_total');
          var node = document.createElement('div');node.className = 'metric';node.dataset.metric = key;
          node.innerHTML = '<div class="metric-header"><span class="metric-label"></span><span class="metric-kind"></span></div>' +
            '<b></b><div class="metric-context"></div><div class="metric-plot"><div class="metric-scale"><span></span><span>0</span></div>' +
            '<div class="metric-chart" tabindex="0" role="slider" aria-valuemin="0"><svg viewBox="0 0 300 80" preserveAspectRatio="none" role="img"></svg></div></div>' +
            '<div class="metric-time"><span></span><span></span></div><div class="metric-reading"></div>';
          node.querySelector('.metric-label').textContent = field[1];
          node.querySelector('.metric-kind').textContent = counter ? 'Counter' : 'Gauge';
          var card = {key:key, label:field[1], counter:counter, node:node,
            value:node.querySelector('b'), context:node.querySelector('.metric-context'), peak:node.querySelector('.metric-scale span'),
            chart:node.querySelector('.metric-chart'), svg:node.querySelector('svg'), times:node.querySelectorAll('.metric-time span'), reading:node.querySelector('.metric-reading')};
          card.chart.setAttribute('aria-label','Inspect '+field[1]+' samples');
          card.chart.setAttribute('aria-description','Use Left and Right Arrow, Home or End to inspect retained samples.');
          card.chart.addEventListener('keydown', function(event) {
            var rows = visible(), index = selected && selected.key === key ? nearest(rows,selected.time) : rows.length - 1;
            if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') index--;
            else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') index++;
            else if (event.key === 'Home') index = 0;
            else if (event.key === 'End') index = rows.length - 1;
            else return;
            event.preventDefault();inspect(card,index);
          });
          card.chart.addEventListener('focus', function() { if (!selected || selected.key !== key) inspect(card,visible().length-1); });
          card.chart.addEventListener('blur', function() { if (selected && selected.key === key) {selected=null;render();} });
          card.chart.addEventListener('pointermove', function(event) {
            if (event.pointerType === 'touch') return;
            var rows=visible(), box=card.svg.getBoundingClientRect();
            if (!rows.length || !box.width) return;
            var ratio=Math.max(0,Math.min(1,(event.clientX-box.left)/box.width));
            inspect(card,nearest(rows,rows[0].time+ratio*(rows[rows.length-1].time-rows[0].time)));
          });
          card.chart.addEventListener('pointerleave', function() { if (document.activeElement !== card.chart) {selected=null;render();} });
          list.append(node);cards.push(card);
        });
      });
    }
    function nearest(rows,time) {
      var index=0;
      rows.forEach(function(row,i) {if(Math.abs(row.time-time)<Math.abs(rows[index].time-time)) index=i;});
      return index;
    }
    function empty(title,message) {
      grid.replaceChildren();cards=[];selected=null;
      var node=document.createElement('div');node.className='metrics-empty';
      var strong=document.createElement('strong');strong.textContent=title;
      node.append(strong,document.createTextNode(message));grid.append(node);
    }
    function render() {
      clear.disabled=!history.length;
      panel.classList.toggle('is-paused',!automatic.checked);
      panel.classList.toggle('is-stale',state==='error' && history.length>0);
      if (!history.length) {
        showCapacity(null);
        if (state==='denied') {grid.replaceChildren();cards=[];status.textContent='Admin access required.';}
        else {
          empty(state==='error'?'Metrics unavailable':'No samples yet',state==='error'?'Refresh to try again.':'Enable live sampling or refresh the snapshot to begin.');
          status.textContent=state==='error'?'Metrics unavailable.':(!automatic.checked?'Paused · No samples yet':'Waiting for the first sample…');
        }
        return;
      }
      if (!cards.length) createCards();
      var rows=visible(), first=rows[0], last=rows[rows.length-1], span=Math.max(last.time-first.time,period);
      cards.forEach(function(card) {
        var key=card.key, peak=0, hasValue=false, path='', dots='', previous;
        rows.forEach(function(row) {if(row.values[key]!==undefined){hasValue=true;peak=Math.max(peak,row.values[key]);}});
        var width=Math.max(100,card.chart.clientWidth || 300), height=card.svg.clientHeight || 80;
        var scaleMax=peak || (key==='process_resident_bytes'?1048576:1);
        card.svg.setAttribute('viewBox','0 0 '+width+' '+height);
        function x(row){return (3+(width-6)*(row.time-first.time)/span).toFixed(2);}
        function y(value){return (height-6-(height-12)*value/scaleMax).toFixed(2);}
        rows.forEach(function(row) {
          var value=row.values[key];
          if(value===undefined){previous=null;return;}
          var gap=!previous || row.time-previous>period*2;
          path+=(gap?'M':'L')+x(row)+' '+y(value);
          if(gap || row===last) dots+='<circle cx="'+x(row)+'" cy="'+y(value)+'" r="2.5"/>';
          previous=row.time;
        });
        var value=last.values[key], startValue=first.values[key];
        card.value.textContent=format(key,value);
        card.peak.textContent=hasValue?format(key,scaleMax,true):'—';
        card.context.textContent=value===undefined?'Unavailable in the latest sample':card.counter && rows.length>1 && startValue!==undefined && value>=startValue ?
          '+'+format(key,value-startValue)+' in view · since restart' : card.counter?'Since node restart':'Latest sample · peak '+format(key,hasValue?peak:undefined);
        var chosen=selected && selected.key===key, index=chosen?nearest(rows,selected.time):rows.length-1, point=rows[index], pointValue=point.values[key];
        var marker=chosen?'<path d="M'+x(point)+' 3V'+(height-3)+'" stroke="var(--muted)" stroke-dasharray="2 3"/>':'';
        if(chosen && pointValue!==undefined) marker+='<circle cx="'+x(point)+'" cy="'+y(pointValue)+'" r="3"/>';
        card.svg.innerHTML='<path d="M3 6H'+(width-3)+'M3 '+(height/2)+'H'+(width-3)+'M3 '+(height-6)+'H'+(width-3)+'" stroke="var(--line)" fill="none" stroke-dasharray="2 3"/>'+
          '<path d="'+path+'" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/>'+dots+marker;
        card.svg.setAttribute('aria-label',card.label+': '+format(key,value)+', visible peak '+format(key,hasValue?peak:undefined));
        card.chart.setAttribute('aria-valuemax',String(rows.length-1));
        card.chart.setAttribute('aria-valuenow',String(index));
        card.chart.setAttribute('aria-valuetext',clock(point.time)+': '+format(key,pointValue));
        card.chart.dataset.sampleIndex=String(index);
        card.times[0].textContent=clock(first.time);card.times[1].textContent=clock(last.time);
        card.reading.textContent=(chosen?clock(point.time)+' · '+format(key,pointValue):'');
        card.node.classList.toggle('is-inspecting',!!chosen);
      });
      status.textContent=state==='error'?'Metrics unavailable. Last sample at '+clock(last.time)+'.':
        (notice?notice+' · ':'')+(automatic.checked?'Live':'Paused')+' · Sampled '+clock(first.time)+' – '+clock(last.time)+' · '+rows.length+(rows.length===1?' sample':' samples');
    }
    function refresh() {
      clearTimeout(timer);
      if(!active || document.hidden || controller) return;
      var current=controller=new AbortController();
      var timeout=setTimeout(function(){current.abort();},10000);
      (window.TrinityAdminAccess ? TrinityAdminAccess.request('/admin/metrics',{cache:'no-store',signal:current.signal}) : fetch('/admin/metrics',{cache:'no-store',signal:current.signal})).then(function(response){
        if(!response.ok) throw Object.assign(new Error(),{status:response.status});
        return response.text();
      }).then(function(text){
        if(current!==controller) return;
        var values=parse(text),time=Date.now(),last=history[history.length-1];
        var restarted=lastUptime!==undefined && values.uptime_seconds!==undefined && values.uptime_seconds<lastUptime;
        if(restarted || last && time<last.time){history=[];selected=null;notice=restarted?'Node restarted; history reset':'Clock changed; history reset';}
        else notice='';
        if(values.uptime_seconds!==undefined) lastUptime=values.uptime_seconds;
        history.push({time:time,values:values});
        while(history.length>181 || time-history[0].time>retention) history.shift();
        state='live';showCapacity(values);render();
      }).catch(function(error){
        if(current!==controller) return;
        if(error.status===401 || error.status===403){history=[];selected=null;lastUptime=undefined;automatic.checked=false;state='denied';}
        else state='error';
        render();
      }).finally(function(){
        clearTimeout(timeout);
        if(current!==controller) return;
        controller=null;
        if(active && automatic.checked && !document.hidden) timer=setTimeout(refresh,period);
      });
    }
    function sync(){
      clearTimeout(timer);
      if(active && automatic.checked && !document.hidden) refresh();
      else if(controller){controller.abort();controller=null;}
      render();
    }
    automatic.addEventListener('change',sync);
    document.addEventListener('visibilitychange',sync);
    range.addEventListener('change',function(){selected=null;render();});
    clear.addEventListener('click',function(){history=[];selected=null;lastUptime=undefined;notice='';state='loading';render();if(automatic.checked) refresh();});
    var measuredWidth;
    new ResizeObserver(function(){
      var width=grid.clientWidth;
      if(width!==measuredWidth){measuredWidth=width;render();}
    }).observe(grid);
    render();
    return {show:function(visible){active=visible;sync();},refresh:refresh};
  }};
})(window);
