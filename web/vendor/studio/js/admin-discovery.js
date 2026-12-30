/* The N0 workspace uses the same session and request helper as Studio Admin. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const prefs = WPClient.preferences.create();
  function appearance() {
    WPClient.preferences.apply(document, prefs.resolvedTheme(), prefs.ui());
    $('adminTheme').querySelectorAll('button').forEach(button =>
      button.setAttribute('aria-pressed', String(button.dataset.theme === prefs.theme())));
  }
  $('adminTheme').onclick = event => {
    const button = event.target.closest('button');
    if (button) { prefs.setTheme(button.dataset.theme); appearance(); }
  };
  prefs.onSystemChange(appearance);
  window.addEventListener('storage', appearance);
  appearance();
  $('openHub').href = window.TRINITY_ADMIN_ACCESS.studio;

  let current, catalog, editing, working = false, probeTimer;
  const dialog = $('editor'), form = $('siteForm');
  function notice(message, error = false) {
    $('notice').classList.toggle('error', error);
    $('notice').textContent = message;
  }
  async function request(area, data) {
    const options = data ? {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)} : {};
    const response = await TrinityAdminAccess.request('/admin/' + area, options);
    if (!response.ok) {
      if (response.status === 409) throw Error(area === 'sites'
        ? 'The catalog changed. Copy any unsaved edits, then cancel and refresh before editing again.'
        : 'The registration changed or is curated. Refresh the register.');
      if (response.status === 400) throw Error('Check the fields and enter a valid HTTP or HTTPS website.');
      throw Error(data ? 'The change could not be confirmed. Refresh before trying again.' : 'Unable to load this list. Try Refresh.');
    }
    return response.json();
  }
  async function run(task) {
    if (working) return;
    working = true;
    notice('');
    $('formError').textContent = '';
    $('siteForm').inert = true;
    document.querySelector('main').inert = true;
    try { await task(); }
    catch (error) {
      if (dialog.open) $('formError').textContent = error.message;
      else notice(error.message, true);
    } finally {
      working = false;
      document.querySelectorAll('main, #siteForm').forEach(el => { el.inert = false; });
    }
  }
  function add(parent, tag, text, cls) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    el.textContent = text;
    parent.append(el);
    return el;
  }
  function item(list, name, subtitle, category, status) {
    const row = add(list, 'div', '', 'entry');
    const info = add(row, 'div', '', 'detail');
    add(info, 'strong', name);
    add(info, 'span', category, 'badge');
    if (status) add(info, 'span', status, 'badge ' + status);
    add(info, 'small', subtitle);
    return add(row, 'div', '', 'actions');
  }
  function button(parent, text, name, handler, danger) {
    const el = add(parent, 'button', text, danger ? 'button danger' : 'button');
    el.setAttribute('aria-label', text + ' ' + name);
    el.onclick = handler;
  }
  async function loadNodes() {
    const {rows} = await request('register');
    $('nodeCount').textContent = rows.length;
    $('nodes').replaceChildren();
    for (const row of rows) {
      const seen = row.lastSeen ? 'Last seen ' + new Date(row.lastSeen * 1000).toLocaleString() : 'No successful probe yet';
      const actions = item($('nodes'), row.id, row.url + ' · ' + seen, row.tier, row.status);
      button(actions, 'Probe', row.id, () => manage(row, 'probe'));
      if (row.tier === 'registered') {
        button(actions, 'Remove', row.id, () => {
          if (confirm('Remove ' + row.url + ' from the register? It can be nominated again.')) manage(row, 'deregister');
        }, true);
      }
    }
  }
  function manage(row, action) {
    run(async () => {
      const reply = await request('register', {action, id:row.id, registration:row.registration});
      if (reply.result === 'queued') {
        notice('Probe queued for ' + row.id + '.');
        clearTimeout(probeTimer);
        probeTimer = setTimeout(() => { if (current === 'register') run(loadNodes); }, 3000);
      } else {
        await loadNodes();
        notice('Removed ' + row.id + ' from the register.');
      }
    });
  }
  function renderCatalog(doc) {
    catalog = doc;
    const query = $('filter').value.toLowerCase().trim();
    const rows = doc.sites.filter(site => (site.name + ' ' + site.place).toLowerCase().includes(query));
    $('siteCount').textContent = query ? rows.length + ' of ' + doc.sites.length : rows.length;
    $('addSite').disabled = false;
    $('catalog').replaceChildren();
    if (!rows.length) add($('catalog'), 'div', query ? 'No matching sites.' : 'No sites published.', 'entry');
    for (const row of rows) {
      const actions = item($('catalog'), row.name, row.place, row.kind === 'dev' ? 'Prolog' : 'Other LP system');
      button(actions, 'Edit', row.name, () => edit(row));
      button(actions, 'Delete', row.name, () => {
        if (confirm('Delete ' + row.name + ' in ' + row.place + ' from the globe?')) {
          publish({action:'delete', id:row.id, revision:doc.revision}, 'Deleted ' + row.name + '.');
        }
      }, true);
    }
  }
  function edit(row) {
    editing = {id:row && row.id, revision:catalog.revision};
    $('editorTitle').textContent = row ? 'Edit development site' : 'Add development site';
    $('formError').textContent = '';
    form.reset();
    if (row) for (const field of form.elements) if (field.name) field.value = row[field.name];
    dialog.showModal();
  }
  function publish(data, message) {
    run(async () => {
      const doc = await request('sites', data);
      if (dialog.open) dialog.close();
      if (data.action !== 'delete') $('filter').value = '';
      renderCatalog(doc);
      notice(message);
    });
  }
  dialog.oncancel = event => { if (working) event.preventDefault(); };
  $('cancel').onclick = () => dialog.close();
  form.onsubmit = event => {
    event.preventDefault();
    const site = Object.fromEntries(new FormData(form));
    for (const key of Object.keys(site)) site[key] = site[key].trim();
    site.lat = Number(site.lat);
    site.lng = Number(site.lng);
    publish({...editing, action:editing.id ? 'edit' : 'add', site}, 'Published ' + site.name + '.');
  };
  $('addSite').onclick = () => edit();
  $('filter').oninput = () => { if (catalog) renderCatalog(catalog); };
  async function loadSites() { renderCatalog(await request('sites')); }
  $('refreshNodes').onclick = () => run(loadNodes);
  $('refreshSites').onclick = () => run(loadSites);
  const tabs = Array.from(document.querySelectorAll('[role=tab]'));
  function select(area) {
    if (working) return;
    current = area;
    for (const tab of tabs) {
      const active = tab.getAttribute('aria-controls') === area;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      $(tab.getAttribute('aria-controls')).hidden = !active;
    }
    history.replaceState(null, '', '#' + area);
    run(area === 'sites' ? loadSites : loadNodes);
  }
  tabs.forEach((tab, i) => {
    tab.onclick = () => select(tab.getAttribute('aria-controls'));
    tab.onkeydown = event => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
      event.preventDefault();
      const next = tabs[event.key === 'Home' ? 0 : event.key === 'End' ? 1 : 1-i];
      next.click();
      next.focus();
    };
  });
  select(location.hash === '#sites' ? 'sites' : 'register');
})();
