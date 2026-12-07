const homeDistrict = document.getElementById('homeDistrict');
const homeWeatherMeta = document.getElementById('homeWeatherMeta');
const homeSprayBadge = document.getElementById('homeSprayBadge');
const homeSprayWindows = document.getElementById('homeSprayWindows');
const quickForm = document.getElementById('quickTriageForm');
const quickMessage = document.getElementById('quickMessage');

function statusLabel(status) {
  if (status === 'avoid') return 'Avoid';
  if (status === 'caution') return 'Caution';
  return 'Safe';
}

function statusClass(status) {
  if (status === 'avoid') return 'badge-critical';
  if (status === 'caution') return 'badge-warning';
  return 'badge-ok';
}

async function loadHomeWeather(districtId) {
  if (!homeWeatherMeta) return;
  homeWeatherMeta.textContent = 'Fetching live weather...';
  const res = await fetch(`/api/weather/${encodeURIComponent(districtId)}`);
  const data = await res.json();
  const w = data.weather;
  if (!w) return;

  homeWeatherMeta.textContent = `${w.temperatureC}°C · Rain ${w.rainProbabilityPct}% · Wind ${w.windSpeedKmh} km/h (${w.source})`;

  const nowStatus = w.hourlyWindows?.[0]?.status || (w.rainProbabilityPct >= 60 ? 'avoid' : 'safe');
  if (homeSprayBadge) {
    homeSprayBadge.className = `badge ${statusClass(nowStatus)}`;
    homeSprayBadge.textContent =
      nowStatus === 'avoid'
        ? 'Do Not Spray Now'
        : nowStatus === 'caution'
          ? 'Spray With Caution'
          : 'Safe Spray Window';
  }

  if (homeSprayWindows && Array.isArray(w.hourlyWindows)) {
    homeSprayWindows.textContent = '';
    for (const slot of w.hourlyWindows) {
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
}

async function initHome() {
  if (!homeDistrict) return;
  const res = await fetch('/api/districts');
  const data = await res.json();
  homeDistrict.textContent = '';
  for (const d of data.districts || []) {
    const opt = document.createElement('option');
    opt.value = d.id;
    opt.textContent = `${d.name}, ${d.state}`;
    homeDistrict.appendChild(opt);
  }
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
  if (msg) url.searchParams.set('q', msg);
  window.location.href = url.toString();
});

initHome();
