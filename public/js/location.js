export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Render live weather and 9-hour spray windows into the workspace banner. */
export function renderWeatherBanner(weatherBanner, w) {
  if (!w) return;
  weatherBanner.textContent = '';
  weatherBanner.appendChild(
    document.createTextNode(
      `Live Weather (${w.districtName}, ${w.state}): ${w.temperatureC}°C · ` +
        `Rain ${w.rainProbabilityPct}% · Wind ${w.windSpeedKmh} km/h (${w.source})`,
    ),
  );
  if (!Array.isArray(w.hourlyWindows) || w.hourlyWindows.length === 0) return;
  const row = el('div', 'spray-windows');
  for (const slot of w.hourlyWindows) {
    const pill = el('div', `window-pill window-${slot.status}`);
    pill.appendChild(el('strong', '', `${slot.timeLabel}: ${slot.status.toUpperCase()}`));
    pill.appendChild(el('span', '', `${slot.rainPct}% rain · ${slot.windKmh} km/h`));
    row.appendChild(pill);
  }
  weatherBanner.appendChild(row);
}

/** Fetch live weather for a preset district ID. */
export async function refreshWeather(weatherBanner, districtId) {
  weatherBanner.textContent = 'Fetching live weather...';
  const res = await fetch(`/api/weather/${encodeURIComponent(districtId)}`);
  const data = await res.json();
  renderWeatherBanner(weatherBanner, data.weather);
}

async function selectCustomLocation(
  loc,
  { districtSelect, weatherBanner, locationResults, state },
) {
  state.customLocation = {
    name: loc.name,
    state: loc.state || 'India',
    latitude: Number(loc.latitude),
    longitude: Number(loc.longitude),
  };
  let opt = districtSelect.querySelector('option[data-custom="true"]');
  if (!opt) {
    opt = document.createElement('option');
    opt.setAttribute('data-custom', 'true');
    districtSelect.prepend(opt);
  }
  opt.value = 'custom';
  opt.textContent = `${state.customLocation.name}, ${state.customLocation.state} (Custom)`;
  districtSelect.value = 'custom';
  if (locationResults) locationResults.textContent = '';

  weatherBanner.textContent = `Fetching live weather for ${state.customLocation.name}...`;
  const q = new URLSearchParams({
    lat: String(state.customLocation.latitude),
    lon: String(state.customLocation.longitude),
    name: state.customLocation.name,
    state: state.customLocation.state,
  });
  const res = await fetch(`/api/weather/coords?${q.toString()}`);
  const data = await res.json();
  renderWeatherBanner(weatherBanner, data.weather);
}

async function searchLocations(ctx) {
  const { locationSearchInput, locationResults } = ctx;
  if (!locationSearchInput || !locationResults) return;
  const query = locationSearchInput.value.trim();
  if (query.length < 2) {
    locationResults.textContent = 'Enter at least 2 characters to search.';
    return;
  }
  locationResults.textContent = 'Searching Indian cities & villages...';
  const res = await fetch(`/api/locations/search?q=${encodeURIComponent(query)}`);
  const data = await res.json();
  const locs = data.locations || [];
  locationResults.textContent = '';
  if (locs.length === 0) {
    locationResults.textContent = 'No matching location found.';
    return;
  }
  for (const loc of locs) {
    const btn = el('button', 'btn', `${loc.name}, ${loc.state}`);
    btn.type = 'button';
    btn.addEventListener('click', () => selectCustomLocation(loc, ctx));
    locationResults.appendChild(btn);
  }
}

/** Wire district dropdown, Indian city/village search, and GPS geolocation controls. */
export function bindLocationControls(ctx) {
  const {
    districtSelect,
    weatherBanner,
    locationSearchInput,
    locationSearchBtn,
    gpsLocationBtn,
    locationResults,
    state,
  } = ctx;
  districtSelect.addEventListener('change', () => {
    if (districtSelect.value !== 'custom') state.customLocation = null;
    refreshWeather(weatherBanner, districtSelect.value);
  });
  if (locationSearchBtn) locationSearchBtn.addEventListener('click', () => searchLocations(ctx));
  if (locationSearchInput) {
    locationSearchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        searchLocations(ctx);
      }
    });
  }
  if (gpsLocationBtn) {
    gpsLocationBtn.addEventListener('click', () => {
      if (!navigator.geolocation) {
        if (locationResults) locationResults.textContent = 'GPS is unavailable in this browser.';
        return;
      }
      if (locationResults) locationResults.textContent = 'Reading GPS coordinates...';
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          selectCustomLocation(
            {
              name: 'My GPS Location',
              state: 'India',
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
            },
            ctx,
          ),
        () => {
          if (locationResults)
            locationResults.textContent = 'GPS permission denied or unavailable.';
        },
        { timeout: 8000 },
      );
    });
  }
}
