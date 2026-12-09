import { populateDistricts } from './location.js';

const homeDistrict = /** @type {HTMLSelectElement | null} */ (
  document.getElementById('homeDistrict')
);
const homeWeatherMeta = document.getElementById('homeWeatherMeta');
const homeSprayBadge = document.getElementById('homeSprayBadge');
const homeSprayWindows = document.getElementById('homeSprayWindows');
const quickForm = /** @type {HTMLFormElement | null} */ (
  document.getElementById('quickTriageForm')
);
const quickMessage = /** @type {HTMLTextAreaElement | null} */ (
  document.getElementById('quickMessage')
);

/** @param {string} status */
function statusLabel(status) {
  if (status === 'avoid') {
    return 'Avoid';
  }
  if (status === 'caution') {
    return 'Caution';
  }
  return 'Safe';
}

/** @param {string} status */
function statusClass(status) {
  if (status === 'avoid') {
    return 'badge-critical';
  }
  if (status === 'caution') {
    return 'badge-warning';
  }
  return 'badge-ok';
}

const RAIN_AVOID_PCT = 60;

/** @type {Record<string, string>} */
const SPRAY_BADGE_LABELS = {
  avoid: 'Do Not Spray Now',
  caution: 'Spray With Caution',
  safe: 'Safe Spray Window',
};

/** @param {string} nowStatus */
function renderSprayBadge(nowStatus) {
  if (!homeSprayBadge) {
    return;
  }
  homeSprayBadge.className = `badge ${statusClass(nowStatus)}`;
  homeSprayBadge.textContent = SPRAY_BADGE_LABELS[nowStatus] || 'Safe Spray Window';
}

/** @param {import('./types.js').WeatherData['hourlyWindows']} slots */
function renderHomeWindows(slots) {
  if (!homeSprayWindows || !Array.isArray(slots)) {
    return;
  }
  homeSprayWindows.textContent = '';
  for (const slot of slots) {
    const pill = document.createElement('div');
    pill.className = `window-pill window-${slot.status}`;
    const time = document.createElement('strong');
    time.textContent = slot.timeLabel;
    const meta = document.createElement('span');
    meta.textContent = `${statusLabel(slot.status)} · ${slot.rainPct}% rain · ${slot.windKmh} km/h`;
    pill.appendChild(time);
    pill.appendChild(meta);
    homeSprayWindows.appendChild(pill);
  }
}

/** @param {string} districtId */
async function loadHomeWeather(districtId) {
  if (!homeWeatherMeta) {
    return;
  }
  homeWeatherMeta.textContent = 'Fetching live weather...';
  const res = await fetch(`/api/weather/${encodeURIComponent(districtId)}`);
  const data = /** @type {{ weather?: import('./types.js').WeatherData }} */ (await res.json());
  const w = data.weather;
  if (!w) {
    return;
  }

  homeWeatherMeta.textContent = `${w.temperatureC}°C · Rain ${w.rainProbabilityPct}% · Wind ${w.windSpeedKmh} km/h (${w.source})`;

  const fallbackStatus = w.rainProbabilityPct >= RAIN_AVOID_PCT ? 'avoid' : 'safe';
  renderSprayBadge(w.hourlyWindows?.[0]?.status || fallbackStatus);
  renderHomeWindows(w.hourlyWindows);
}

async function initHome() {
  if (!homeDistrict) {
    return;
  }
  const res = await fetch('/api/districts');
  const data = /** @type {{ districts?: Array<{ id: string, name: string, state: string }> }} */ (
    await res.json()
  );
  populateDistricts(homeDistrict, data.districts || []);
  if (homeDistrict.value) {
    await loadHomeWeather(homeDistrict.value);
  }
}

homeDistrict?.addEventListener('change', () => loadHomeWeather(homeDistrict.value));

quickForm?.addEventListener('submit', (e) => {
  e.preventDefault();
  const dist = homeDistrict?.value || 'nadia';
  const msg = quickMessage?.value.trim() || '';
  const url = new URL('/app', window.location.origin);
  url.searchParams.set('district', dist);
  if (msg) {
    url.searchParams.set('q', msg);
  }
  window.location.href = url.toString();
});

initHome();
