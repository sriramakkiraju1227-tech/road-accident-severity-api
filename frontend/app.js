const form = document.querySelector('#prediction-form');
const submitButton = form.querySelector('.submit-button');
const stateSelect = document.querySelector('#state');
const apiStatus = document.querySelector('#api-status');
const resultEmpty = document.querySelector('#result-empty');
const resultContent = document.querySelector('#result-content');
const errorMessage = document.querySelector('#error-message');

const filePreview = location.protocol === 'file:';
if (filePreview) {
  const liveLink = document.createElement('a');
  liveLink.href = 'http://127.0.0.1:8877/';
  liveLink.textContent = 'Open live dashboard';
  apiStatus.replaceChildren(liveLink);
  document.querySelector('.masthead a').href = 'https://road-accident-severity-api.onrender.com/docs';
}

form.addEventListener('invalid', (event) => {
  const section = event.target.closest('details');
  if (section) section.open = true;
}, true);

async function checkApi() {
  try {
    const response = await fetch('/health');
    const data = await response.json();
    if (!response.ok || data.status !== 'ready') throw new Error('Model is not ready');
    apiStatus.className = 'status ready';
    apiStatus.innerHTML = '<i></i> API ready';
  } catch {
    apiStatus.className = 'status failed';
    apiStatus.innerHTML = '<i></i> API unavailable';
  }
}

function numericValue(value) {
  return value.trim() === '' ? null : Number(value);
}

function makePayload() {
  const data = new FormData(form);
  const payload = {
    start_time: data.get('start_time'),
    start_lat: Number(data.get('start_lat')),
    start_lng: Number(data.get('start_lng')),
    state: stateSelect.value,
    weather_condition: data.get('weather_condition'),
    sunrise_sunset: data.get('sunrise_sunset'),
    temperature_f: numericValue(data.get('temperature_f')),
    humidity_pct: numericValue(data.get('humidity_pct')),
    pressure_in: numericValue(data.get('pressure_in')),
    visibility_mi: numericValue(data.get('visibility_mi')),
    wind_speed_mph: numericValue(data.get('wind_speed_mph')),
    precipitation_in: numericValue(data.get('precipitation_in')),
  };
  for (const checkbox of form.querySelectorAll('.check-grid input[type="checkbox"][name]')) {
    payload[checkbox.name] = checkbox.checked;
  }
  return payload;
}

function showError(message) {
  resultEmpty.classList.add('hidden');
  resultContent.classList.add('hidden');
  errorMessage.textContent = message;
  errorMessage.classList.remove('hidden');
}

let predictionMap;
let predictionMarker;

function showPredictionMap(payload, street) {
  const lat = payload.start_lat;
  const lon = payload.start_lng;
  document.querySelector('#map-link').href =
    'https://www.openstreetmap.org/?mlat=' + lat + '&mlon=' + lon + '#map=17/' + lat + '/' + lon;
  const stateName = stateSelect.selectedOptions[0].textContent.replace(/ \([A-Z]{2}\)$/, '');
  const place = street ? street + ', ' + stateName : stateName;
  document.querySelector('#map-caption').textContent =
    place + ' · ' + lat.toFixed(5) + ', ' + lon.toFixed(5);
  const status = document.querySelector('#map-status');
  if (!window.L) {
    status.textContent = 'Map controls could not load. Use the map link below.';
    return;
  }
  if (!predictionMap) {
    predictionMap = L.map('road-map', {scrollWheelZoom: false});
    const attribution = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>';
    const satellite = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: 'Imagery: Esri, Vantor, Earthstar Geographics, and the GIS User Community'
    });
    const streets = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution, maxZoom: 19
    });
    L.control.layers({Satellite: satellite, Streets: streets}).addTo(predictionMap);
    satellite.on('tileerror', () => {
      status.textContent = 'Some satellite imagery could not load. Select Streets in the map layers menu to see the road map.';
    });
    predictionMap.on('baselayerchange', () => { status.textContent = ''; });
    satellite.addTo(predictionMap);
    predictionMarker = L.circleMarker([lat, lon], {
      radius: 9, color: '#fff', weight: 3, fillColor: '#663ac6', fillOpacity: 1
    }).addTo(predictionMap);
  }
  predictionMap.invalidateSize();
  predictionMap.setView([lat, lon], 17, {animate: false});
  const label = document.createElement('span');
  label.textContent = place;
  predictionMarker.setLatLng([lat, lon]).addTo(predictionMap).bindTooltip(label).openTooltip();

}

function trafficExplanation(level) {
  const descriptions = {
    1: 'Traffic may keep moving with little delay.',
    2: 'Traffic may slow down, with some delay for drivers.',
    3: 'Traffic may slow considerably, with longer delays for drivers.',
    4: 'Traffic may be heavily disrupted. This is the highest impact level on the scale.'
  };
  return descriptions[level] ?? 'Traffic impact information is unavailable.';
}

const impactLevels = {1: 'Low', 2: 'Moderate', 3: 'High', 4: 'Very high'};

function showResult(data) {
  errorMessage.classList.add('hidden');
  resultEmpty.classList.add('hidden');
  resultContent.classList.remove('hidden');
  const predicted = Number(data.predicted_severity);
  resultContent.dataset.severity = predicted;
  document.querySelector('#severity-number').textContent = 'Class ' + predicted + ' · ' + impactLevels[predicted] + ' traffic impact';
  document.querySelector('#model-name').textContent = data.model || 'Unavailable';
  document.querySelector('#severity-meaning').textContent = trafficExplanation(predicted);
  const chart = document.querySelector('#probabilities');
  chart.replaceChildren();
  if (!data.severity_probabilities) {
    chart.textContent = 'Class probabilities unavailable.';
    return;
  }
  for (const severity of [1, 2, 3, 4]) {
    const score = data.severity_probabilities[severity];
    const available = Number.isFinite(score) && score >= 0 && score <= 1;
    const percent = available ? score * 100 : 0;
    const column = document.createElement('div');
    column.className = 'score-column' + (severity === predicted ? ' predicted' : '');
    column.dataset.severity = severity;
    const label = severity === predicted ? ' ✓' : '';
    column.innerHTML = `<div class="bar-space"><div class="score-bar" style="height:${percent}%">
      <b>${available ? percent.toFixed(1) + '%' : 'N/A'}</b></div></div>
      <span>Class ${severity}${label}<br>${impactLevels[severity]}</span>`;
    chart.append(column);
  }
}

async function fetchPrediction(payload) {
  const response = await fetch('/predict', {
    method: 'POST',
    headers: {'Content-Type':'application/json', 'Accept':'application/json'},
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) {
    const detail = typeof data.detail === 'string' ? data.detail : 'The API could not process these inputs.';
    throw new Error(detail);
  }
  return data;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (filePreview) {
    showError('Select Open live dashboard above to run a prediction.');
    document.querySelector('#result-panel').scrollIntoView({block: 'nearest'});
    return;
  }
  errorMessage.classList.add('hidden');
  submitButton.disabled = true;
  document.querySelector('#reset-button').disabled = true;
  submitButton.querySelector('span:first-child').textContent = 'Getting estimate…';
  try {
    const payload = makePayload();
    const data = await fetchPrediction(payload);
    prepareComparison(payload, data);
    showResult(data);
    form.dispatchEvent(new CustomEvent("assessment-ready", {detail: payload}));

  } catch (error) {
    showError(`${error.message} Check the API status and input values, then try again.`);
  } finally {
    document.querySelector('#result-panel').scrollIntoView({block: 'nearest'});
    document.querySelector('#reset-button').disabled = false;
    submitButton.disabled = false;
    submitButton.querySelector('span:first-child').textContent = 'Estimate severity';
  }
});

document.querySelector('#reset-button').addEventListener('click', () => {
  form.reset();
  errorMessage.classList.add('hidden');
  resultContent.classList.add('hidden');
  resultEmpty.classList.remove('hidden');
});

if (!filePreview) checkApi();

// Keep the overview cards in sync with the record being edited.
function updateOverview() {
  updateCardScenes(stateSelect.value, form.elements.weather_condition.value, form.elements.sunrise_sunset.value);
  const selectedState = stateSelect.selectedOptions[0].textContent;
  document.querySelector('#location-summary').textContent = selectedState;
  document.querySelector('#weather-summary').textContent =
    form.elements.weather_condition.value + ' · ' + form.elements.sunrise_sunset.value;
}

form.addEventListener('input', updateOverview);
form.addEventListener('reset', () => requestAnimationFrame(updateOverview));
document.querySelectorAll('.shortcuts a').forEach(link => {
  link.addEventListener('click', () => {
    const target = document.querySelector(link.hash);
    if (target instanceof HTMLDetailsElement) target.open = true;
  });
});
updateOverview();


function refreshLocationMap() {
  const latitude = form.elements.start_lat;
  const longitude = form.elements.start_lng;
  const link = document.querySelector('#map-link');
  if (!latitude.value || !longitude.value || !latitude.validity.valid || !longitude.validity.valid) {
    predictionMarker?.remove();
    predictionMap?.setView([39.5, -98.35], 4);
    link.hidden = true;
    document.querySelector('#map-caption').textContent = 'Choose a street or enter coordinates to place the marker.';
    return;
  }
  link.hidden = false;
  const choice = document.querySelector('#street-choice');
  showPredictionMap({
    start_lat: latitude.valueAsNumber,
    start_lng: longitude.valueAsNumber,
    state: stateSelect.value
  }, choice.value ? choice.selectedOptions[0].textContent : '');
}

form.addEventListener('change', event => {
  if (event.target.matches('#state, #street-choice, [name="start_lat"], [name="start_lng"]')) refreshLocationMap();
});
form.addEventListener('reset', () => requestAnimationFrame(refreshLocationMap));
refreshLocationMap();

const scenarioForm = document.querySelector('#scenario-form');
const scenarioTable = document.querySelector('#scenario-table');
const scenarioMessage = document.querySelector('#scenario-message');
const scenarioFields = document.querySelector('#scenario-fields');
const weatherFields = document.querySelector('#weather select').closest('label').parentElement;
scenarioFields.append(weatherFields.cloneNode(true));
let originalScenario;
let comparisonVersion = 0;

function clearComparison() {
  comparisonVersion++;
  scenarioTable.hidden = true;
  scenarioMessage.textContent = '';
  scenarioForm.querySelector('button').disabled = false;
}

function prepareComparison(payload, result) {
  clearComparison();
  originalScenario = {payload, result};
  for (const field of scenarioFields.querySelectorAll('[name]')) {
    field.value = payload[field.name] ?? '';
  }
  document.querySelector('#scenario-compare').open = false;
}

scenarioForm.addEventListener('input', clearComparison);
form.addEventListener('reset', clearComparison);
scenarioForm.addEventListener('submit', async event => {
  event.preventDefault();
  clearComparison();
  const version = comparisonVersion;
  const {payload, result} = originalScenario;
  const alternate = {...payload};
  const fields = [...scenarioFields.querySelectorAll('[name]')];
  for (const field of fields) {
    alternate[field.name] = field.type === 'number' ? numericValue(field.value) : field.value;
  }
  const changes = fields.filter(field => alternate[field.name] !== payload[field.name]);
  if (!changes.length) {
    scenarioMessage.textContent = 'Change at least one weather or light setting for scenario B.';
    return;
  }
  scenarioForm.querySelector('button').disabled = true;
  scenarioMessage.textContent = 'Getting the second estimate…';
  try {
    const second = await fetchPrediction(alternate);
    if (version !== comparisonVersion) return;
    const body = scenarioTable.tBodies[0];
    body.replaceChildren();
    function row(label, first, next) {
      const tr = body.insertRow();
      const th = document.createElement('th');
      th.scope = 'row';
      th.textContent = label;
      tr.append(th);
      tr.insertCell().textContent = first ?? 'Unknown';
      tr.insertCell().textContent = next ?? 'Unknown';
    }
    for (const field of changes) {
      row(field.closest('label').firstChild.textContent.trim(), payload[field.name], alternate[field.name]);
    }
    row('Predicted severity', 'Class ' + result.predicted_severity, 'Class ' + second.predicted_severity);
    row('What drivers might experience', trafficExplanation(result.predicted_severity), trafficExplanation(second.predicted_severity));
    row('Selected model', result.model, second.model);
    for (const level of [1, 2, 3, 4]) {
      const percent = value => Number.isFinite(value) ? (value * 100).toFixed(1) + '%' : 'Unavailable';
      row('Class ' + level + ' probability', percent(result.severity_probabilities?.[level]), percent(second.severity_probabilities?.[level]));
    }
    scenarioTable.hidden = false;
    scenarioMessage.textContent = '';
  } catch (error) {
    if (version === comparisonVersion) scenarioMessage.textContent = error.message;
  } finally {
    if (version === comparisonVersion) scenarioForm.querySelector('button').disabled = false;
  }
});
