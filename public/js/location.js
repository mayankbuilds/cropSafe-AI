/**
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag
 * @param {string} [className]
 * @param {string} [text]
 * @returns {HTMLElementTagNameMap[K]}
 */
export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

/**
 * Render live weather and 9-hour spray windows into the workspace banner.
 * @param {HTMLElement | null} weatherBanner
 * @param {import('./types.js').WeatherData | undefined} w
 */
export function renderWeatherBanner(weatherBanner, w) {
  if (!weatherBanner || !w) {
    return;
  }
  weatherBanner.textContent = '';
  weatherBanner.appendChild(
    document.createTextNode(
      `Live Weather (${w.districtName}, ${w.state}): ${w.temperatureC}°C · ` +
        `Rain ${w.rainProbabilityPct}% · Wind ${w.windSpeedKmh} km/h (${w.source})`,
    ),
  );
  if (!Array.isArray(w.hourlyWindows) || w.hourlyWindows.length === 0) {
    return;
  }
  const row = el('div', 'spray-windows');
  for (const slot of w.hourlyWindows) {
    const pill = el('div', `window-pill window-${slot.status}`);
    pill.appendChild(el('strong', '', `${slot.timeLabel}: ${slot.status.toUpperCase()}`));
    pill.appendChild(el('span', '', `${slot.rainPct}% rain · ${slot.windKmh} km/h`));
    row.appendChild(pill);
  }
  weatherBanner.appendChild(row);
}

/**
 * Fetch live weather for a preset district ID.
 * @param {HTMLElement | null} weatherBanner
 * @param {string} districtId
 */
export async function refreshWeather(weatherBanner, districtId) {
  if (!weatherBanner) {
    return;
  }
  weatherBanner.textContent = 'Fetching live weather...';
  const res = await fetch(`/api/weather/${encodeURIComponent(districtId)}`);
  const data = /** @type {{ weather?: import('./types.js').WeatherData }} */ (await res.json());
  renderWeatherBanner(weatherBanner, data.weather);
}

/**
 * @typedef {{ districtSelect: HTMLSelectElement | null, weatherBanner: HTMLElement | null, locationSearchInput: HTMLInputElement | null, locationSearchBtn: HTMLButtonElement | null, gpsLocationBtn: HTMLButtonElement | null, locationResults: HTMLElement | null, state: import('./types.js').AppState }} LocationContext
 */

/**
 * @param {import('./types.js').CustomLocation} loc
 * @param {LocationContext} ctx
 */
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
  if (districtSelect) {
    let opt = /** @type {HTMLOptionElement | null} */ (
      districtSelect.querySelector('option[data-custom="true"]')
    );
    if (!opt) {
      opt = document.createElement('option');
      opt.setAttribute('data-custom', 'true');
      districtSelect.prepend(opt);
    }
    opt.value = 'custom';
    opt.textContent = `${state.customLocation.name}, ${state.customLocation.state} (Custom)`;
    districtSelect.value = 'custom';
  }
  if (locationResults) {
    locationResults.textContent = '';
  }

  if (weatherBanner) {
    weatherBanner.textContent = `Fetching live weather for ${state.customLocation.name}...`;
  }
  const q = new URLSearchParams({
    lat: String(state.customLocation.latitude),
    lon: String(state.customLocation.longitude),
    name: state.customLocation.name,
    state: state.customLocation.state || 'India',
  });
  const res = await fetch(`/api/weather/coords?${q.toString()}`);
  const data = /** @type {{ weather?: import('./types.js').WeatherData }} */ (await res.json());
  renderWeatherBanner(weatherBanner, data.weather);
}

/**
 * @param {HTMLSelectElement | null} selectEl
 * @param {Array<{ id: string, name: string, state: string }>} districts
 */
export function populateDistricts(selectEl, districts) {
  if (!selectEl) {
    return;
  }
  selectEl.textContent = '';
  for (const d of districts) {
    const opt = document.createElement('option');
    opt.value = d.id;
    opt.textContent = `${d.name}, ${d.state}`;
    selectEl.appendChild(opt);
  }
}

/** @param {LocationContext} ctx */
async function searchLocations(ctx) {
  const { locationSearchInput, locationResults } = ctx;
  if (!locationSearchInput || !locationResults) {
    return;
  }
  const query = locationSearchInput.value.trim();
  if (query.length < 2) {
    locationResults.textContent = 'Enter at least 2 characters to search.';
    return;
  }
  locationResults.textContent = 'Searching Indian cities & villages...';
  const res = await fetch(`/api/locations/search?q=${encodeURIComponent(query)}`);
  const data = /** @type {{ locations?: import('./types.js').CustomLocation[] }} */ (
    await res.json()
  );
  const locs = data.locations || [];
  locationResults.textContent = '';
  if (locs.length === 0) {
    locationResults.textContent = 'No matching location found.';
    return;
  }
  for (const loc of locs) {
    const btn = el('button', 'btn', `${loc.name}, ${loc.state || 'India'}`);
    btn.type = 'button';
    btn.addEventListener('click', () => selectCustomLocation(loc, ctx));
    locationResults.appendChild(btn);
  }
}

const GPS_TIMEOUT_MS = 8000;

/** @param {LocationContext} ctx */
function bindGpsButton(ctx) {
  const { gpsLocationBtn, locationResults } = ctx;
  gpsLocationBtn?.addEventListener('click', () => {
    if (!navigator.geolocation) {
      if (locationResults) {
        locationResults.textContent = 'GPS is unavailable in this browser.';
      }
      return;
    }
    if (locationResults) {
      locationResults.textContent = 'Reading GPS coordinates...';
    }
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
        if (locationResults) {
          locationResults.textContent = 'GPS permission denied or unavailable.';
        }
      },
      { timeout: GPS_TIMEOUT_MS },
    );
  });
}

/**
 * Wire district dropdown, Indian city/village search, and GPS geolocation controls.
 * @param {LocationContext} ctx
 */
export function bindLocationControls(ctx) {
  const { districtSelect, weatherBanner, locationSearchInput, locationSearchBtn, state } = ctx;
  districtSelect?.addEventListener('change', () => {
    if (districtSelect.value !== 'custom') {
      state.customLocation = null;
    }
    refreshWeather(weatherBanner, districtSelect.value);
  });
  locationSearchBtn?.addEventListener('click', () => searchLocations(ctx));
  locationSearchInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      searchLocations(ctx);
    }
  });
  bindGpsButton(ctx);
}
