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
    function row(event) {
      const details = document.createElement('details');
      const summary = append(details, 'summary', '');
      summary.className = 'activity-columns';
      const action = event.action || event.route || event.event_type;
      const duration = Number.isFinite(event.duration_ms) ? event.duration_ms + ' ms' : '—';
      const values = [timestamp(event.at), action && label(action), event.principal, event.transport, event.status, duration];
      values.forEach((value, i) => {
        const cell = append(summary, 'span', value || '—');
        cell.title = cell.textContent;
        if (i === 4) cell.dataset.status = value;
      });
      const dl = append(details, 'dl', '');
      for (const [key, value] of Object.entries(event)) {
        append(dl, 'dt', label(key));
        append(dl, 'dd', text(value));
      }
      return details;
    }
    function render() {
      const query = ui('Search').value.trim().toLowerCase();
      const selected = filters.map(([id,key]) => [key,ui(id).value]);
      const matches = events.filter(e =>
        selected.every(([key,value]) => !value || e[key] === value) &&
        (!query || Object.values(e).some(v => {
          const raw = text(v).toLowerCase();
          return raw.includes(query) || label(raw).includes(query);
        })));
      const size = Number(ui('Size').value), start = page * size;
      const rows = matches.slice(start, start + size);
      ui('Rows').replaceChildren(...rows.map(row));
      if (!rows.length) append(ui('Rows'), 'p', events.length ?
        'No matching events. Try clearing the filters.' : 'No events retained on this node.');
      ui('Count').textContent = (rows.length ? (start + 1) + '–' + (start + rows.length) : '0') +
        ' of ' + matches.length + ' matching · ' + events.length + ' retained';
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
      try {
        const result = await request('/admin/activity', {cache:'no-store'});
        if (generation !== current) return;
        if (!Array.isArray(result?.events)) throw new Error('Invalid snapshot');
        events = result.events;
        const oldest = events[events.length - 1];
        ui('Window').textContent = (oldest ? 'Oldest ' + timestamp(oldest.at) + ' · ' : '') +
          'Updated ' + new Date().toLocaleTimeString();
        options();
        first();
      } catch (error) {
        if (generation !== current) return;
        events = [];
        options();
        first();
        ui('Window').textContent = '';
        ui('Rows').replaceChildren();
        ui('Count').textContent = 'Could not load events. Check Admin access and refresh.';
      } finally {
        if (generation === current) ui('Refresh').disabled = false;
      }
    }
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
