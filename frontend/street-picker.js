// State files contain [street name, latitude, longitude] rows from the local CSV.
(() => {
  const directory = new URL('streets/', document.currentScript.src);
  const form = document.querySelector('#prediction-form');
  const state = form.elements.state;
  const query = document.querySelector('#street-query');
  const choice = document.querySelector('#street-choice');
  const count = document.querySelector('#street-count');
  const limit = 100;
  let rows = [];
  let activeState = '';
  let script;

  function showMatches() {
    const term = query.value.trim().toLowerCase();
    choice.replaceChildren(new Option('Choose a street', ''));
    for (const [index, row] of rows.entries()) {
      const name = row[0];
      if (!name.toLowerCase().includes(term)) continue;
      choice.add(new Option(name, String(index)));
      if (choice.options.length > limit) break;
    }
    choice.disabled = choice.options.length === 1;
    count.textContent = choice.disabled ? 'No streets found.' : '';
  }

  window.loadStreetList = (code, records) => {
    if (code !== activeState) return;
    rows = records;
    showMatches();
  };

  function loadState() {
    if (state.value === activeState) return;
    activeState = state.value;
    count.textContent = 'Loading streets…';
    script?.remove();
    script = document.createElement('script');
    script.src = new URL(activeState + '.js', directory).href;
    const requested = activeState;
    script.onerror = () => {
      if (requested !== activeState) return;
      activeState = '';
      count.textContent = 'Street list unavailable. Refresh to retry or enter coordinates below.';
    };
    document.head.append(script);
  }

  function clearPicker() {
    activeState = '';
    rows = [];
    query.value = '';
    choice.replaceChildren(new Option('Choose a street', ''));
    choice.disabled = true;
    loadState();
  }
  state.addEventListener('change', () => {
    form.elements.start_lat.value = '';
    form.elements.start_lng.value = '';
    clearPicker();
  });
  query.addEventListener('input', showMatches);
  choice.addEventListener('change', () => {
    if (choice.value === '') return;
    const [, lat, lng] = rows[Number(choice.value)];
    form.elements.start_lat.value = lat;
    form.elements.start_lng.value = lng;
  });
  for (const input of [form.elements.start_lat, form.elements.start_lng]) {
    input.addEventListener('input', () => { choice.value = ''; });
  }
  form.addEventListener('reset', () => queueMicrotask(clearPicker));
  clearPicker();
})();

