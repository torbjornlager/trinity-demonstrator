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
        if (values.includes(previous)) select.value = previous;
      }
    }
    const locationName = e => e.city ? [e.city,e.country].filter(Boolean).join(', ') : '';
    function row(event) {
      const details = document.createElement('details');
      const summary = append(details, 'summary', '');
      summary.className = 'activity-columns';
      const action = event.action || event.route || event.event_type;
      const duration = Number.isFinite(event.duration_ms) ? event.duration_ms + ' ms' : '—';
      const values = [timestamp(event.at), action && label(action), event.principal, locationName(event), event.transport, event.status, duration];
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
      const span = Math.max(1, asOf - start);
      for (const e of requests) {
        const index = Math.floor((e.ts - start) / span * bins.length);
        bins[Math.min(index, bins.length-1)]++;
      }
      const peak = Math.max(1, ...bins);
      const chart = ui('Bars'), axis = ui('Axis'), caption = ui('Bucket');
      const legend = '24 intervals · ' + (requests.length ? 'Peak ' + peak : 'No requests');
      const date = t => new Date(t * 1000).toISOString().slice(5,19).replace('T',' ');
      caption.textContent = legend;
      chart.replaceChildren();
      bins.forEach((count,i) => {
        const bar = append(chart, 'span', '');
        const from = start + i * span / bins.length;
        const description = date(from) + ' – ' + date(from + span / bins.length) + ' UTC · ' + count;
        bar.tabIndex = 0;
        bar.setAttribute('role','img');
        bar.setAttribute('aria-label',description + ' requests');
        bar.onmouseenter = bar.onfocus = () => { caption.textContent = description; };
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
      const startTime = hours ? asOf - hours * 3600 : Math.min(asOf - 1, events.at(-1)?.ts ?? asOf);
      ui('Stats').hidden = !historical || !available;
      const query = ui('Search').value.trim().toLowerCase();
      const selected = filters.map(([id,key]) => [key,ui(id).value]);
      const hideActors = !historical && !ui('ShowActors').checked;
      const hidden = hideActors ? events.filter(isActorLifecycle).length : 0;
      const matches = events.filter(e =>
        (!hideActors || !isActorLifecycle(e)) &&
        (!historical || (e.ts >= startTime && e.ts <= asOf)) &&
        selected.every(([key,value]) => !value || e[key] === value) &&
        (!query || locationName(e).toLowerCase().includes(query) || Object.values(e).some(v => {
          const raw = text(v).toLowerCase();
          return raw.includes(query) || label(raw).includes(query);
        })));
      if (!ui('Stats').hidden) stats(matches, startTime);
      const size = Number(ui('Size').value), start = page * size;
      const rows = matches.slice(start, start + size);
      ui('Rows').replaceChildren(...rows.map(row));
      if (!rows.length) append(ui('Rows'), 'p', hidden ?
        'No matching events shown. Enable “Show actor lifecycle events” or adjust the filters.' : events.length ?
        'No matching events. Try clearing the filters.' : 'No events retained on this node.');
      ui('Count').textContent = (rows.length ? (start + 1) + '–' + (start + rows.length) : '0') +
        ' of ' + matches.length + ' matching · ' + events.length + ' retained' +
        (hidden ? ' · ' + hidden + ' actor lifecycle events hidden' : '');
      ui('Page').textContent = rows.length ? 'Page ' + (page + 1) + ' of ' + Math.ceil(matches.length / size) : '';
      ui('Prev').disabled = !page;
      ui('Next').disabled = start + size >= matches.length;
    }
    function first() { page = 0; render(); }
    async function refreshIfVisible() {
      if (!visible) return;
      const current = ++generation;
      ui('Refresh').disabled = true;
      ui('Count').textContent = 'Loading events…';
      ui('Note').textContent = '';
      try {
        const result = await request('/admin/activity' + (historical ? '?source=history' : ''), {cache:'no-store'});
        if (generation !== current) return;
        if (!Array.isArray(result?.events) || (historical && !result.history)) throw new Error('Invalid snapshot');
        events = result.events;
        ui('Geo').hidden = !result.history?.city_lookup && !events.some(e => e.city);
        asOf = result.as_of || Date.now()/1000;
        available = !!result.history?.enabled;
        const failures = result.history?.write_failures || 0;
        const note = historical
          ? (available ? 'Saved summaries · UTC · filters apply to all statistics' :
             'History is off. Set WP_ACTIVITY_DIR to a private, persistent directory and restart the node.')
          : 'Restart clears these events. History is ' + (available ? 'on.' : 'off.');
        ui('Note').textContent = note + (failures ? ' · ' + failures + ' writes failed since startup' : '') +
          (result.skipped ? ' · ' + result.skipped + ' unreadable records skipped' : '');
        const oldest = events[events.length - 1];
        ui('Window').textContent = (oldest ? 'Oldest ' + timestamp(oldest.at) + ' · ' : '') +
          'Updated ' + (historical ? new Date(asOf * 1000).toISOString().slice(11,19) + ' UTC' : new Date().toLocaleTimeString());
        options();
        first();
      } catch (error) {
        if (generation !== current) return;
        events = [];
        available = false;
        options();
        first();
        ui('Window').textContent = '';
        ui('Rows').replaceChildren();
        ui('Count').textContent = 'Could not load events. Check Admin access and refresh.';
      } finally {
        if (generation === current) ui('Refresh').disabled = false;
      }
    }
    function source(history) {
      if (historical === history) return;
      historical = history;
      ui('History').setAttribute('aria-pressed', String(history));
      ui('Memory').setAttribute('aria-pressed', String(!history));
      ui('Period').hidden = !history;
      ui('Lifecycle').hidden = history;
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
    ui('Refresh').onclick = refreshIfVisible;
    options();
    return {refreshIfVisible, show(active) {
      visible = active;
      if (active) refreshIfVisible();
      else generation++;
    }};
  }
};
