(() => {
  async function api(path = '', method = 'GET', body) {
    const response = await fetch('/assessments' + path, {
      method, headers: {'Content-Type': 'application/json'},
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    if (!response.ok) throw new Error('Assessment request failed (HTTP ' + response.status + ').');
    return response.json();
  }

  const save = document.querySelector('#save-case');
  if (save) {
    let inputs;
    const message = document.querySelector('#save-message');
    document.querySelector('#prediction-form').addEventListener('assessment-ready', event => {
      inputs = event.detail;
      message.textContent = '';
      save.disabled = false;
      save.textContent = 'Save assessment';
    });
    save.onclick = async () => {
      if (!inputs) return;
      const submitted = inputs;
      save.disabled = true;
      message.textContent = '';
      try {
        const result = await api('', 'POST', submitted);
        if (inputs === submitted) save.textContent = 'Saved as case ' + result.id;
      } catch (error) {
        if (inputs === submitted) { save.disabled = false; message.textContent = error.message; }
      }
    };
    return;
  }

  const list = document.querySelector('#case-list');
  const message = document.querySelector('#review-message');
  const reload = document.querySelector('#load-cases');
  const stateFilter = document.querySelector('#saved-state');
  function filterCases() {
    for (const card of list.children) {
      card.hidden = Boolean(stateFilter.value && card.dataset.state !== stateFilter.value);
    }
  }
  function updateStates() {
    const present = new Set(Array.from(list.children, card => card.dataset.state));
    for (const option of stateFilter.options) {
      option.hidden = Boolean(option.value && !present.has(option.value));
      option.disabled = option.hidden;
    }
    if (!present.has(stateFilter.value)) stateFilter.value = '';
    filterCases();
  }
  stateFilter.addEventListener('change', filterCases);
  const levels = ['Low', 'Moderate', 'High', 'Very high'];
  const labels = {start_time:'Local date and time', start_lat:'Latitude', start_lng:'Longitude',
    sunrise_sunset:'Day or night', temperature_f:'Temperature (°F)', humidity_pct:'Humidity (%)',
    pressure_in:'Pressure (in)', visibility_mi:'Visibility (mi)', wind_speed_mph:'Wind speed (mph)',
    precipitation_in:'Precipitation (in)'};

  function element(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }

  function showFields(item, title, fields) {
    item.append(element('h3', title));
    const grid = document.createElement('dl');
    for (const [key, value] of fields) {
      const pair = document.createElement('div');
      pair.append(element('dt', key), element('dd', value));
      grid.append(pair);
    }
    item.append(grid);
  }

  function caseCard(record) {
    const item = document.createElement('li');
    const header = document.createElement('div');
    header.className = 'case-summary';
    header.dataset.severity = record.severity;
    header.append(element('h2','Case ' + record.id), element('span','Class ' + record.severity + ' · ' + levels[record.severity - 1]));
    item.dataset.state = String(record.inputs.state || '').trim().toUpperCase();
    const model = document.createElement('p');
    model.className = 'saved-model';
    model.append(element('span','Prediction model'), element('strong', record.model));
    item.append(header, model);
    const fields = Object.entries(record.inputs).map(([key, value]) => {
      const label = labels[key] ?? (key[0].toUpperCase() + key.slice(1)).replaceAll('_',' ');
      const display = typeof value === 'boolean' ? (value ? 'Yes' : 'No') : value ?? 'Unknown';
      return [label, display];
    });
    showFields(item, 'Prediction inputs', fields);
    item.append(element('h3', 'Class probabilities'));
    const scores = document.createElement('dl');
    scores.className = 'saved-scores';
    for (const [level, score] of Object.entries(record.class_scores ?? {})) {
      const tile = document.createElement('div');
      tile.dataset.severity = level;
      const predicted = Number(level) === Number(record.severity);
      tile.classList.toggle('is-predicted', predicted);
      const title = element('dt', 'Class ' + level + ' · ' + levels[Number(level) - 1]);
      const percent = 100 * score;
      const value = element('dd', percent.toFixed(1) + '%');
      if (predicted) value.append(element('small', 'Predicted'));
      const track = document.createElement('i');
      track.setAttribute('aria-hidden', 'true');
      track.style.setProperty('--score', percent + '%');
      value.append(track);
      tile.append(title, value);
      scores.append(tile);
    }
    item.append(scores);
    const actions = document.createElement('div');
    actions.className = 'saved-case-footer';
    const remove = element('button','Delete');
    remove.type = 'button';
    remove.setAttribute('aria-label','Delete case ' + record.id);
    remove.onclick = async () => {
      if (!confirm('Delete saved case ' + record.id + '?')) return;
      remove.disabled = true;
      try { await api('/' + record.id,'DELETE'); item.remove(); updateStates(); if (!list.children.length) message.textContent = 'No saved assessments in this browser yet.'; }
      catch (error) { message.textContent = error.message; remove.disabled = false; }
    };
    actions.append(remove);
    item.append(actions);
    return item;
  }

  async function refresh() {
    reload.disabled = true;
    stateFilter.disabled = true;
    message.textContent = 'Loading saved assessments…';
    try {
      const cases = await api();
      list.replaceChildren();
      let failed = 0;
      for (const row of cases) {
        try { list.append(caseCard(await api('/' + row.id))); }
        catch { failed++; list.append(element('li','Case ' + row.id + ' · Details unavailable.')); }
      }
      updateStates();
      message.textContent = failed ? 'Some details could not load. Select Refresh to retry.' :
        cases.length ? '' : 'No saved assessments in this browser yet.';
    } catch (error) { message.textContent = error.message; }
    finally { reload.disabled = false; stateFilter.disabled = false; }
  }
  reload.onclick = refresh;
  refresh();
})();
