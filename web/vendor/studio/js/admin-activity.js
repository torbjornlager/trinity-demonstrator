/* A fixed snapshot keeps filtering and pagination independent of new writes. */
window.TrinityAdminActivity = {
  create(request) {
    const ui = name => document.getElementById('activity' + name);
    const filters = [
      ['Type', 'event_type', 'All types'],
      ['Transport', 'transport', 'All transports'],
      ['Status', 'status', 'All statuses']
    ];
    let events = [], page = 0, visible = false, generation = 0;
    const label = value => String(value).replace(/_/g, ' ');
    const text = value => typeof value === 'object' ? JSON.stringify(value) : String(value);
    function timestamp(at) {
      return at && at.replace('T', ' ').replace(/Z$/, '');
    }
    function append(parent, tag, value) {
      const node = document.createElement(tag);
      node.textContent = value;
      parent.append(node);
      return node;
    }
    function options() {
      for (const [id, key, all] of filters) {
        const select = ui(id), previous = select.value;
        const values = [...new Set(events.map(e => e[key]).filter(Boolean))].sort();
        select.replaceChildren(new Option(all, ''));
        for (const value of values) select.add(new Option(label(value), value));
        if (previous && !values.includes(previous)) select.add(new Option(label(previous), previous));
        select.value = previous;
      }
    }
    const locationName = e => e.city ? [e.city,e.country].filter(Boolean).join(', ') : '';
    function originLabel(event) {
      if (event.city) return locationName(event);
      // History omits peer addresses. Never infer a city from the server.
      if (event.event_type !== 'request' || !event.peer) return '';
      const ip = String(event.peer).split(',').pop().trim().toLowerCase().replace(/^::ffff:/, '');
      if (ip === '::1' || /^127\./.test(ip)) return 'Loopback';
      if (/^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|169\.254\.|f[cd][0-9a-f]{2}:|fe[89ab][0-9a-f]:)/.test(ip)) {
        return 'Private network';
      }
      return '';
    }
    function row(event) {
      const details = document.createElement('details');
      const summary = append(details, 'summary', '');
      summary.className = 'activity-columns';
      const action = (event.source_node ? event.source_node + ' · ' : '') +
        (event.action || event.route || event.event_type);
      const duration = Number.isFinite(event.duration_ms) ? event.duration_ms + ' ms' : '—';
      const values = [timestamp(event.at), action && label(action), event.principal, originLabel(event), event.transport, event.status, duration];
      values.forEach((value, i) => {
        const cell = append(summary, 'span', value || '—');
        cell.title = cell.textContent;
        if (i === 5) cell.dataset.status = value;
      });
      const dl = append(details, 'dl', '');
      for (const [key, value] of Object.entries(event)) {
        append(dl, 'dt', label(key));
        append(dl, 'dd', text(value));
      }
      return details;
    }
    let historical = false, asOf = 0, available = false;
    const nodeKey = document.createElement('div');
    nodeKey.id = 'activityNodeKey';
    ui('Bars').before(nodeKey);
    const colours = {N1:'#3478dc', N2:'#e58a18', N3:'#129981', N4:'#9959ca'};
    const seconds = e => e.ts ?? Date.parse(e.at) / 1000;
    let unavailable = [];
    function stats(matches, start) {
      const requests = matches.filter(e => e.event_type === 'request');
      const times = requests.map(e => e.duration_ms).filter(Number.isFinite).sort((a,b) => a-b);
      const p95 = times[Math.ceil(times.length * 0.95) - 1];
      const totals = ui('Totals');
      totals.replaceChildren();
      function metric(name, value) {
        const cell = append(totals, 'div', name);
        append(cell, 'b', value);
      }
      metric('Requests', requests.length);
      metric('Successful', requests.filter(e => e.status === 'success').length);
      metric('Prolog failures', requests.filter(e => e.status === 'failure').length);
      metric('Errors / timeouts', requests.filter(e => ['error','timeout'].includes(e.status)).length);
      metric('Denied / limited', requests.filter(e => ['denied','limited'].includes(e.status)).length);
      metric('Duration · p95', times.length ? p95 + ' ms' : '—');
      metric('Admin changes', matches.filter(e => e.event_type === 'admin').length);

      const places = new Map();
      for (const e of requests) {
        const name = locationName(e);
        if (name) places.set(name, (places.get(name) || 0) + 1);
      }
      const origins = ui('Places');
      origins.hidden = !places.size;
      origins.replaceChildren();
      if (places.size) {
        append(origins, 'strong', 'Top cities');
        for (const [name,n] of [...places].sort((a,b) => b[1]-a[1]).slice(0,5)) {
          const button = append(origins, 'button', name + ' · ' + n);
          button.className = 'button';
          button.type = 'button';
          button.onclick = () => { ui('Search').value = name; first(); };
        }
      }
      const bins = Array(24).fill(0);
      const series = new Map();
      if (combined) for (const id of nodes) {
        const name = id.toUpperCase();
        if (!unavailable.includes(name)) series.set(name, Array(bins.length).fill(0));
      }
      const span = Math.max(1, asOf - start);
      for (const e of requests) {
        const index = Math.floor((seconds(e) - start) / span * bins.length);
        const slot = Math.max(0, Math.min(index, bins.length - 1));
        bins[slot]++;
        if (series.has(e.source_node)) series.get(e.source_node)[slot]++;
      }
      const peak = Math.max(1, ...bins);
      const chart = ui('Bars'), axis = ui('Axis'), caption = ui('Bucket');
      const legend = '24 intervals · ' + (requests.length ? 'Peak ' + peak : 'No requests');
      const date = t => new Date(t * 1000).toISOString().slice(5,19).replace('T',' ');
      caption.textContent = legend;
      chart.classList.toggle('stacked', combined);
      nodeKey.replaceChildren();
      for (const [name, counts] of series) {
        const item = append(nodeKey, 'span', name + ' · ' + counts.reduce((a,b) => a+b, 0));
        item.style.setProperty('--swatch', colours[name] || 'var(--accent)');
      }
      chart.replaceChildren();
      bins.forEach((count,i) => {
        const bar = append(chart, 'span', '');
        const from = start + i * span / bins.length;
        const breakdown = [];
        for (const [name, counts] of series) {
          breakdown.push(name + ' ' + counts[i]);
          if (!counts[i]) continue;
          const part = append(bar, 'i', '');
          part.style.height = (counts[i] / peak * 100) + '%';
          part.style.background = colours[name] || 'var(--accent)';
        }
        const description = date(from) + ' – ' + date(from + span / bins.length) + ' UTC · ' + count +
          ' requests' + (combined ? '  ·  ' + breakdown.join(' / ') : '');
        bar.tabIndex = 0;
        bar.setAttribute('role','img');
        bar.setAttribute('aria-label',description);
        bar.onclick = bar.onmouseenter = bar.onfocus = () => { caption.textContent = description; };
        bar.onmouseleave = bar.onblur = () => { caption.textContent = legend; };
        bar.style.setProperty('--height', (count / peak * 100) + '%');
      });
      axis.replaceChildren();
      append(axis, 'span', date(start));
      append(axis, 'span', date(asOf) + ' UTC');
    }
    function isActorLifecycle(event) {
      return event.resource_kind === 'ws_actor' &&
        (event.event_type === 'activity_start' || event.event_type === 'activity_end');
    }
    function render() {
      const hours = Number(ui('Range').value);
      const oldest = events.length ? seconds(events.at(-1)) : asOf;
      const startTime = historical && hours ? asOf - hours * 3600 : Math.min(asOf - 1, oldest);
      ui('Stats').hidden = historical ? !available : !combined || !asOf;
      ui('Stats').setAttribute('aria-label', historical ? 'Filtered history' : 'Retained activity');
      const query = ui('Search').value.trim().toLowerCase();
      const selected = filters.map(([id,key]) => [key,ui(id).value]);
      const hideActors = !historical && !ui('ShowActors').checked;
      const hidden = hideActors ? events.filter(isActorLifecycle).length : 0;
      const matches = events.filter(e =>
        (!hideActors || !isActorLifecycle(e)) &&
        (!historical || (e.ts >= startTime && e.ts <= asOf)) &&
        selected.every(([key,value]) => !value || e[key] === value) &&
        (!query || originLabel(e).toLowerCase().includes(query) || Object.values(e).some(v => {
          const raw = text(v).toLowerCase();
          return raw.includes(query) || label(raw).includes(query);
        })));
      if (!ui('Stats').hidden) stats(matches, startTime);
      const size = Number(ui('Size').value), start = page * size;
      const rows = matches.slice(start, start + size);
      ui('Rows').replaceChildren(...rows.map(row));
      if (!rows.length) append(ui('Rows'), 'p', hidden ?
        'No matching events shown. Enable “Show actor lifecycle events” or adjust the filters.' : events.length ?
        'No matching events. Try clearing the filters.' : 'No events retained.');
      ui('Count').textContent = (rows.length ? (start + 1) + '–' + (start + rows.length) : '0') +
        ' of ' + matches.length + ' matching · ' + events.length + ' retained' +
        (hidden ? ' · ' + hidden + ' actor lifecycle events hidden' : '');
      ui('Page').textContent = rows.length ? 'Page ' + (page + 1) + ' of ' + Math.ceil(matches.length / size) : '';
      ui('Prev').disabled = !page;
      ui('Next').disabled = start + size >= matches.length;
      schedule();
    }
    function first() { page = 0; render(); }
    let combined = false, nodes = [];
    async function setupScope() {
      if (!window.TRINITY_ADMIN_ACCESS) return;
      nodes = await TrinityAdminAccess.activityNodes();
      if (nodes.length < 2) return;
      const scope = document.createElement('select');
      scope.id = 'activityScope';
      scope.setAttribute('aria-label', 'Activity scope');
      scope.add(new Option('This node · ' + window.TRINITY_ADMIN_ACCESS.node.toUpperCase(), 'current'));
      scope.add(new Option('All nodes (' + nodes.length + ')', 'all'));
      ui('Memory').parentElement.before(scope);
      scope.onchange = () => {
        combined = scope.value === 'all';
        resetSnapshot();
      };
      if (new URLSearchParams(location.search).get('activity') === 'all') {
        scope.value = 'all';
        combined = true;
      }
    }
    const scopeReady = setupScope().catch(() => {}); // Session loss is handled by Admin access.

    async function snapshot(path) {
      await scopeReady;
      if (!combined) return request(path, {cache:'no-store'});
      const results = await Promise.allSettled(nodes.map(async node => {
        const response = await TrinityAdminAccess.request(path, {}, node);
        if (!response.ok) throw new Error('Unavailable');
        const data = await response.json();
        if (!Array.isArray(data?.events) || !data.history) throw new Error('Invalid snapshot');
        return data;
      }));
      const merged = {events:[], as_of:0, skipped:0,
        history:{enabled:false, city_lookup:false, write_failures:0}};
      const missing = [], disabled = [];
      results.forEach((result, i) => {
        const name = nodes[i].toUpperCase();
        if (result.status === 'rejected') return missing.push(name);
        const data = result.value;
        if (!data.history.enabled) disabled.push(name);
        merged.history.enabled ||= data.history.enabled;
        merged.history.city_lookup ||= data.history.city_lookup;
        merged.history.write_failures += data.history.write_failures || 0;
        merged.skipped += data.skipped || 0;
        merged.as_of = Math.max(merged.as_of, data.as_of || 0);
        for (const event of data.events) merged.events.push({...event, source_node:name});
      });
      if (missing.length === nodes.length) throw new Error('No nodes available');
      merged.events.sort(historical ? (a,b) => b.ts - a.ts : (a,b) => b.at.localeCompare(a.at));
      merged.unavailable = historical ? missing.concat(disabled) : missing;
      merged.coverage = (nodes.length - missing.length) + '/' + nodes.length + ' nodes · ' +
        (missing.length ? 'Unavailable ' + missing.join(', ') + ' · ' : '') +
        (disabled.length ? 'History off on ' + disabled.join(', ') + ' · ' : '');
      return merged;
    }
    const auto = document.createElement('select');
    auto.id = 'activityAutoRefresh';
    auto.autocomplete = 'off';
    auto.add(new Option('Off', '0'));
    for (const seconds of [5, 15, 30, 60]) {
      auto.add(new Option(seconds + ' s', String(seconds)));
    }
    const labelAuto = document.createElement('label');
    labelAuto.className = 'activity-auto';
    labelAuto.append('Auto-refresh ', auto);
    const paused = append(labelAuto, 'span', '');
    ui('Refresh').before(labelAuto);
    let timer;
    function reading() {
      return page > 0 || !!ui('Rows').querySelector('details[open]');
    }
    function schedule() {
      clearTimeout(timer);
      paused.textContent = '';
      if (!visible || document.hidden || !Number(auto.value)) return;
      if (reading()) {
        paused.textContent = ' · Paused while browsing';
        return;
      }
      if (!ui('Refresh').disabled) {
        timer = setTimeout(() => refreshIfVisible(true), Number(auto.value) * 1000);
      }
    }
    auto.onchange = schedule;
    document.addEventListener('visibilitychange', schedule);
    ui('Rows').addEventListener('toggle', schedule, true);

    async function refreshIfVisible(automatic = false) {
      if (!visible) return;
      clearTimeout(timer);
      const current = ++generation;
      ui('Refresh').disabled = true;
      if (!automatic) {
        ui('Count').textContent = 'Loading events…';
        ui('Note').textContent = '';
      }
      const skip = () => generation !== current ||
        (automatic && (document.hidden || reading() || !Number(auto.value)));
      try {
        const result = await snapshot('/admin/activity' + (historical ? '?source=history' : ''));
        if (skip()) return;
        if (!Array.isArray(result?.events) || (historical && !result.history)) throw new Error('Invalid snapshot');
        unavailable = result.unavailable || [];
        events = result.events;
        ui('Geo').hidden = !result.history?.city_lookup && !events.some(e => e.city);
        asOf = result.as_of || Date.now()/1000;
        available = !!result.history?.enabled;
        const failures = result.history?.write_failures || 0;
        const note = historical
          ? (available ? 'Saved summaries · UTC · No IP addresses stored' :
             'History is off. Set WP_ACTIVITY_DIR to a private, persistent directory and restart the node.')
          : 'Cleared on restart · History ' + (available ? 'on.' : 'off.');
        ui('Note').textContent = (result.coverage || '') + note + (failures ? ' · ' + failures + ' writes failed since startup' : '') +
          (result.skipped ? ' · ' + result.skipped + ' unreadable records skipped' : '');
        const oldest = events[events.length - 1];
        ui('Window').textContent = (oldest ? 'Oldest ' + timestamp(oldest.at) + ' · ' : '') +
          'Updated ' + (historical ? new Date(asOf * 1000).toISOString().slice(11,19) + ' UTC' : new Date().toLocaleTimeString());
        options();
        first();
      } catch (error) {
        if (skip()) return;
        if (automatic) {
          ui('Note').textContent = 'Refresh failed. Showing the last snapshot. Retrying…';
          return;
        }
        asOf = 0;
        events = [];
        available = false;
        options();
        first();
        ui('Window').textContent = '';
        ui('Rows').replaceChildren();
        ui('Count').textContent = 'Could not load events. Check Admin access and refresh.';
      } finally {
        if (generation === current) {
          ui('Refresh').disabled = false;
          schedule();
        }
      }
    }
    function source(history) {
      if (historical === history) return;
      historical = history;
      ui('History').setAttribute('aria-pressed', String(history));
      ui('Memory').setAttribute('aria-pressed', String(!history));
      ui('Period').hidden = !history;
      ui('Lifecycle').hidden = history;
      resetSnapshot();
    }
    function resetSnapshot() {
      asOf = 0;
      ui('Geo').hidden = true;
      ui('Stats').hidden = true;
      ui('Window').textContent = '';
      events = [];
      available = false;
      options();
      first();
      refreshIfVisible();
    }
    ui('Memory').onclick = () => source(false);
    ui('History').onclick = () => source(true);
    ui('ShowActors').onchange = first;
    ui('Range').onchange = first;
    ui('Search').oninput = first;
    for (const [id] of filters) ui(id).onchange = first;
    ui('Clear').onclick = () => {
      ui('Search').value = '';
      for (const [id] of filters) ui(id).value = '';
      first();
    };
    ui('Size').onchange = first;
    function changePage(delta) {
      page += delta;
      render();
      ui('Rows').querySelector('summary')?.focus({preventScroll:true});
      ui('Count').scrollIntoView({block:'start'});
    }
    ui('Prev').onclick = () => changePage(-1);
    ui('Next').onclick = () => changePage(1);
    ui('Refresh').onclick = () => refreshIfVisible();
    options();
    return {refreshIfVisible, show(active) {
      visible = active;
      if (active) refreshIfVisible();
      else { generation++; schedule(); }
    }};
  }
};
