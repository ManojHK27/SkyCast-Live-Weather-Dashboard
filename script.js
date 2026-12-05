const API = {
  openMeteoGeo: "https://geocoding-api.open-meteo.com/v1/search",
  photonGeo: "https://photon.komoot.io/api/",
  nominatimSearch: "https://nominatim.openstreetmap.org/search",
  nominatimReverse: "https://nominatim.openstreetmap.org/reverse",
  forecast: "https://api.open-meteo.com/v1/forecast"
};

const DEFAULT_PLACES = [
  { name: "Malavalli", type: "Town", hierarchy: "Mandya District, Karnataka, India", region: "Karnataka, India", latitude: 12.385, longitude: 77.058 },
  { name: "Halgur", type: "Village", hierarchy: "Malavalli Taluk, Mandya, Karnataka, India", region: "Karnataka, India", latitude: 12.2995, longitude: 77.1292 },
  { name: "Bengaluru", type: "City", hierarchy: "Bengaluru Urban, Karnataka, India", region: "Karnataka, India", latitude: 12.9716, longitude: 77.5946 },
  { name: "London", type: "City", hierarchy: "Greater London, United Kingdom", region: "United Kingdom", latitude: 51.5072, longitude: -0.1276 },
  { name: "Tokyo", type: "Metropolis", hierarchy: "Kanto, Japan", region: "Japan", latitude: 35.6762, longitude: 139.6503 }
];

const form = document.getElementById("search-form");
const cityInput = document.getElementById("city-input");
const searchButton = document.getElementById("search-button");
const geoButton = document.getElementById("geo-button");
const savePlaceBtn = document.getElementById("save-place-btn");
const saveStar = document.getElementById("save-star");
const statusElement = document.getElementById("status");
const weatherContent = document.getElementById("weather-content");
const skeletonLoader = document.getElementById("skeleton-loader");
const forecastGrid = document.getElementById("forecast-grid");
const hourlyStrip = document.getElementById("hourly-strip");
const savedPlacesContainer = document.getElementById("saved-places");
const acDropdown = document.getElementById("autocomplete-list");

let currentUnit = localStorage.getItem("skycast-unit") || "C";
let lastPayload = null;
let acDebounce = null;
let acItems = [];
let acSelectedIndex = -1;

// Leaflet Map Instances
let map = null;
let marker = null;
let streetLayer = null;
let satelliteLayer = null;

const weatherDescriptions = {
  0: { label: "Clear sky", icon: "☀️", theme: "clear-day" },
  1: { label: "Mainly clear", icon: "🌤️", theme: "clear-day" },
  2: { label: "Partly cloudy", icon: "⛅", theme: "cloudy" },
  3: { label: "Overcast", icon: "☁️", theme: "cloudy" },
  45: { label: "Foggy", icon: "🌫️", theme: "cloudy" },
  48: { label: "Depositing rime fog", icon: "🌫️", theme: "cloudy" },
  51: { label: "Light drizzle", icon: "🌦️", theme: "rain" },
  53: { label: "Moderate drizzle", icon: "🌦️", theme: "rain" },
  55: { label: "Dense drizzle", icon: "🌧️", theme: "rain" },
  56: { label: "Freezing drizzle", icon: "🌨️", theme: "rain" },
  57: { label: "Dense freezing drizzle", icon: "🌨️", theme: "rain" },
  61: { label: "Slight rain", icon: "🌦️", theme: "rain" },
  63: { label: "Moderate rain", icon: "🌧️", theme: "rain" },
  65: { label: "Heavy rain", icon: "🌧️", theme: "rain" },
  66: { label: "Freezing rain", icon: "🌨️", theme: "rain" },
  67: { label: "Heavy freezing rain", icon: "🌨️", theme: "rain" },
  71: { label: "Slight snow", icon: "❄️", theme: "cloudy" },
  73: { label: "Moderate snow", icon: "❄️", theme: "cloudy" },
  75: { label: "Heavy snow", icon: "❄️", theme: "cloudy" },
  77: { label: "Snow grains", icon: "❄️", theme: "cloudy" },
  80: { label: "Rain showers", icon: "🌦️", theme: "rain" },
  81: { label: "Moderate showers", icon: "🌧️", theme: "rain" },
  82: { label: "Violent showers", icon: "⛈️", theme: "rain" },
  85: { label: "Snow showers", icon: "🌨️", theme: "cloudy" },
  86: { label: "Heavy snow showers", icon: "🌨️", theme: "cloudy" },
  95: { label: "Thunderstorm", icon: "⛈️", theme: "rain" },
  96: { label: "Thunderstorm with hail", icon: "⛈️", theme: "rain" },
  99: { label: "Severe thunderstorm", icon: "⛈️", theme: "rain" }
};

function getWeatherInfo(code, isDay = 1) {
  const base = weatherDescriptions[code] || { label: "Atmospheric", icon: "🌡️", theme: "default" };
  if (!isDay) {
    return {
      label: base.label,
      icon: code === 0 || code === 1 ? "🌙" : base.icon,
      theme: "night"
    };
  }
  return base;
}

function formatTemp(celsius) {
  if (currentUnit === "F") {
    return Math.round((celsius * 9) / 5 + 32);
  }
  return Math.round(celsius);
}

function setStatus(message, type = "") {
  statusElement.textContent = message;
  statusElement.className = `status ${type}`.trim();
}

function setLoading(isLoading) {
  searchButton.disabled = isLoading;
  geoButton.disabled = isLoading;
  if (isLoading && !lastPayload) {
    skeletonLoader.hidden = false;
    weatherContent.hidden = true;
  } else if (!isLoading) {
    skeletonLoader.hidden = true;
    weatherContent.hidden = false;
  }
}

/* =========================================================
   INTERACTIVE LEAFLET MAP (ALL VILLAGES, STREETS & SATELLITE)
   ========================================================= */
function initMap(lat = 12.385, lon = 77.058) {
  if (map || typeof L === "undefined") return;

  map = L.map("weather-map", {
    center: [lat, lon],
    zoom: 12,
    zoomControl: true
  });

  // High-detail Village & Street Layer (CartoDB Voyager)
  streetLayer = L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png", {
    attribution: '&copy; OpenStreetMap &copy; CARTO',
    maxZoom: 19
  });

  // Esri World Imagery Satellite Layer
  satelliteLayer = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
    attribution: 'Tiles &copy; Esri',
    maxZoom: 18
  });

  streetLayer.addTo(map);

  const radarIcon = L.divIcon({
    className: "custom-radar-marker",
    html: `<div class="radar-pin-wrap"><div class="radar-pin-ring"></div><div class="radar-pin-core"></div></div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14]
  });

  marker = L.marker([lat, lon], { icon: radarIcon, draggable: true }).addTo(map);

  // Click anywhere on map -> Reverse geocode village & load weather
  map.on("click", (e) => {
    inspectCoordinates(e.latlng.lat, e.latlng.lng, true);
  });

  // Drag pin -> Reverse geocode village & load weather
  marker.on("dragend", () => {
    const pos = marker.getLatLng();
    inspectCoordinates(pos.lat, pos.lng, false);
  });
}

function updateMapFocus(place, weather = null, fly = true) {
  if (!map) initMap(place.latitude, place.longitude);
  if (!map || !marker) return;

  const latLng = [place.latitude, place.longitude];
  marker.setLatLng(latLng);

  const tempStr = weather
    ? ` · <strong>${formatTemp(weather.current.temperature_2m)}°${currentUnit}</strong>`
    : "";
  const elevStr = weather && typeof weather.elevation === "number"
    ? `<br><span style="color:#38bdf8;font-size:10.5px;">⛰ ${Math.round(weather.elevation)}m ASL</span>`
    : "";

  marker
    .bindPopup(
      `<strong>${place.name}</strong>${tempStr}<br><span style="color:#94a3b8;font-size:11px;">${place.hierarchy || place.region}</span>${elevStr}`
    )
    .openPopup();

  if (fly) {
    const zoomLevel = ["Village", "Hamlet", "Suburb", "Locality"].includes(place.type) ? 13 : 11;
    map.flyTo(latLng, zoomLevel, { duration: 1.1 });
  }
  setTimeout(() => map.invalidateSize(), 150);
}

// Map Layer Switcher
document.querySelectorAll(".layer-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!map) return;
    document.querySelectorAll(".layer-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");

    if (btn.dataset.layer === "satellite") {
      if (map.hasLayer(streetLayer)) map.removeLayer(streetLayer);
      satelliteLayer.addTo(map);
    } else {
      if (map.hasLayer(satelliteLayer)) map.removeLayer(satelliteLayer);
      streetLayer.addTo(map);
    }
  });
});

/* =========================================================
   UNIVERSAL MULTI-SOURCE GEOCODING (ALL VILLAGES & CITIES)
   ========================================================= */
function formatPhotonFeature(feat) {
  const p = feat.properties || {};
  const [lon, lat] = feat.geometry.coordinates;
  const name = p.name || p.city || p.town || p.village || p.locality || "Unknown Place";
  const typeRaw = p.osm_value || p.type || "Locality";
  const type = typeRaw.charAt(0).toUpperCase() + typeRaw.slice(1);
  const hierarchyParts = [p.county || p.district, p.state, p.country].filter(
    (v, idx, arr) => v && v !== name && arr.indexOf(v) === idx
  );

  return {
    name,
    type,
    hierarchy: hierarchyParts.join(" · ") || p.country || "Global Coordinate",
    region: [p.state, p.country].filter(Boolean).join(", ") || "Global",
    latitude: lat,
    longitude: lon
  };
}

async function fetchAutocompleteSuggestions(query) {
  const clean = query.trim();
  if (clean.length < 2) {
    hideAutocomplete();
    return;
  }

  try {
    // Query Photon (OpenStreetMap villages/hamlets/towns) + Open-Meteo in parallel
    const photonUrl = `${API.photonGeo}?q=${encodeURIComponent(clean)}&limit=6&lang=en`;
    const omUrl = `${API.openMeteoGeo}?name=${encodeURIComponent(clean)}&count=5&language=en&format=json`;

    const [photonRes, omRes] = await Promise.allSettled([fetch(photonUrl), fetch(omUrl)]);

    const combined = [];
    const seenKeys = new Set();

    if (photonRes.status === "fulfilled" && photonRes.value.ok) {
      const pData = await photonRes.value.json();
      (pData.features || []).forEach((f) => {
        const item = formatPhotonFeature(f);
        const key = `${item.name.toLowerCase()}-${item.latitude.toFixed(1)}-${item.longitude.toFixed(1)}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          combined.push(item);
        }
      });
    }

    if (omRes.status === "fulfilled" && omRes.value.ok) {
      const oData = await omRes.value.json();
      (oData.results || []).forEach((r) => {
        const key = `${r.name.toLowerCase()}-${r.latitude.toFixed(1)}-${r.longitude.toFixed(1)}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          const hierarchyParts = [r.admin3, r.admin2, r.admin1, r.country].filter(
            (v, idx, arr) => v && v !== r.name && arr.indexOf(v) === idx
          );
          combined.push({
            name: r.name,
            type: r.population && r.population < 25000 ? "Village / Town" : "City",
            hierarchy: hierarchyParts.join(" · "),
            region: [r.admin1, r.country].filter(Boolean).join(", "),
            latitude: r.latitude,
            longitude: r.longitude
          });
        }
      });
    }

    renderAutocomplete(combined.slice(0, 7));
  } catch {
    hideAutocomplete();
  }
}

function renderAutocomplete(items) {
  acItems = items;
  acSelectedIndex = -1;
  acDropdown.replaceChildren();

  if (!items.length) {
    hideAutocomplete();
    return;
  }

  items.forEach((place, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ac-item";
    btn.setAttribute("role", "option");
    btn.id = `ac-opt-${idx}`;

    const main = document.createElement("div");
    main.className = "ac-main";

    const title = document.createElement("span");
    title.className = "ac-title";
    title.textContent = place.name;

    const sub = document.createElement("span");
    sub.className = "ac-sub";
    sub.textContent = place.hierarchy;

    main.append(title, sub);

    const badge = document.createElement("span");
    badge.className = "ac-badge";
    badge.textContent = place.type;

    btn.append(main, badge);
    btn.addEventListener("click", () => {
      hideAutocomplete();
      cityInput.value = place.name;
      loadPlaceWeather(place, true);
    });

    acDropdown.appendChild(btn);
  });

  acDropdown.hidden = false;
  cityInput.setAttribute("aria-expanded", "true");
}

function updateAutocompleteHighlight() {
  const buttons = acDropdown.querySelectorAll(".ac-item");
  buttons.forEach((btn, idx) => {
    const isSelected = idx === acSelectedIndex;
    btn.classList.toggle("active", isSelected);
    if (isSelected) btn.scrollIntoView({ block: "nearest" });
  });
}

function hideAutocomplete() {
  acDropdown.hidden = true;
  cityInput.setAttribute("aria-expanded", "false");
  acItems = [];
  acSelectedIndex = -1;
}

async function resolvePlaceByText(query) {
  const clean = query.trim();
  const normalized = clean.split(",")[0].trim().toLowerCase();

  const aliases = {
    halaguru: "Halgur, Mandya, Karnataka",
    halagur: "Halgur, Mandya, Karnataka",
    halgur: "Halgur, Mandya, Karnataka"
  };
  const effectiveQuery = aliases[normalized] || clean;

  // 1. Try Photon first (best global coverage of villages, hamlets, panchayats)
  const photonRes = await fetch(`${API.photonGeo}?q=${encodeURIComponent(effectiveQuery)}&limit=1&lang=en`);
  if (photonRes.ok) {
    const pData = await photonRes.json();
    if (Array.isArray(pData.features) && pData.features.length > 0) {
      return formatPhotonFeature(pData.features[0]);
    }
  }

  // 2. Try Open-Meteo Geocoding
  const omParams = new URLSearchParams({
    name: clean.split(",")[0].trim(),
    count: "5",
    language: "en",
    format: "json"
  });
  const omRes = await fetch(`${API.openMeteoGeo}?${omParams.toString()}`);
  if (omRes.ok) {
    const oData = await omRes.json();
    if (Array.isArray(oData.results) && oData.results.length > 0) {
      const r = oData.results[0];
      return {
        name: r.name,
        type: "Locality",
        hierarchy: [r.admin2, r.admin1, r.country].filter(Boolean).join(" · "),
        region: [r.admin1, r.country].filter(Boolean).join(", "),
        latitude: r.latitude,
        longitude: r.longitude
      };
    }
  }

  // 3. Fallback to OpenStreetMap Nominatim
  const nomParams = new URLSearchParams({
    q: effectiveQuery,
    format: "jsonv2",
    limit: "1",
    addressdetails: "1"
  });
  const nomRes = await fetch(`${API.nominatimSearch}?${nomParams.toString()}`, {
    headers: { Accept: "application/json" }
  });
  if (nomRes.ok) {
    const results = await nomRes.json();
    if (Array.isArray(results) && results.length > 0) {
      const place = results[0];
      const addr = place.address || {};
      const name = addr.village || addr.hamlet || addr.town || addr.city || clean.split(",")[0].trim();
      return {
        name,
        type: addr.village || addr.hamlet ? "Village" : "Locality",
        hierarchy: [addr.county || addr.state_district, addr.state, addr.country].filter(Boolean).join(" · "),
        region: [addr.state, addr.country].filter(Boolean).join(", "),
        latitude: Number(place.lat),
        longitude: Number(place.lon)
      };
    }
  }

  throw new Error(`Could not locate "${clean}". Try adding district or state name, or click directly on the map.`);
}

async function reverseGeocodeCoordinates(lat, lon) {
  // Primary: Nominatim reverse geocoding for accurate village / hamlet / district names
  try {
    const nomUrl = `${API.nominatimReverse}?lat=${lat}&lon=${lon}&format=jsonv2&zoom=14&addressdetails=1`;
    const res = await fetch(nomUrl, { headers: { Accept: "application/json" } });
    if (res.ok) {
      const data = await res.json();
      const addr = data.address || {};
      const name =
        addr.village ||
        addr.hamlet ||
        addr.suburb ||
        addr.town ||
        addr.city ||
        addr.county ||
        `Pin (${lat.toFixed(3)}°, ${lon.toFixed(3)}°)`;
      const type = addr.village || addr.hamlet ? "Village" : addr.town ? "Town" : "Map Coordinate";
      const hierarchy = [addr.county || addr.state_district, addr.state, addr.country]
        .filter((v, i, a) => v && v !== name && a.indexOf(v) === i)
        .join(" · ");

      return {
        name,
        type,
        hierarchy: hierarchy || `${lat.toFixed(4)}° N, ${lon.toFixed(4)}° E`,
        region: [addr.state, addr.country].filter(Boolean).join(", ") || "Pinned Location",
        latitude: lat,
        longitude: lon
      };
    }
  } catch {
    // Fall through to Photon
  }

  // Secondary: Photon reverse geocoding
  try {
    const res = await fetch(`https://photon.komoot.io/reverse?lon=${lon}&lat=${lat}&lang=en`);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.features) && data.features.length > 0) {
        const formatted = formatPhotonFeature(data.features[0]);
        formatted.latitude = lat;
        formatted.longitude = lon;
        return formatted;
      }
    }
  } catch {
    // Fall through to raw coordinates
  }

  return {
    name: `Pinned Point (${lat.toFixed(3)}°, ${lon.toFixed(3)}°)`,
    type: "Coordinate",
    hierarchy: `Latitude ${lat.toFixed(4)} · Longitude ${lon.toFixed(4)}`,
    region: "Custom Map Pin",
    latitude: lat,
    longitude: lon
  };
}

/* =========================================================
   METEOROLOGICAL TELEMETRY FETCH & RENDER
   ========================================================= */
async function getWeather(latitude, longitude) {
  const params = new URLSearchParams({
    latitude,
    longitude,
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,is_day,weather_code,wind_speed_10m,wind_direction_10m,surface_pressure,cloud_cover",
    hourly: "temperature_2m,weather_code,precipitation_probability,is_day",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,uv_index_max,precipitation_probability_max,sunrise,sunset",
    forecast_days: "5",
    timezone: "auto"
  });

  const response = await fetch(`${API.forecast}?${params.toString()}`);
  if (!response.ok) throw new Error("Meteorological feed temporarily unavailable.");
  return response.json();
}

function formatDay(dateString, options = { weekday: "short" }) {
  return new Date(`${dateString}T12:00:00`).toLocaleDateString(undefined, options);
}

function renderSolarArc(sunriseIso, sunsetIso, currentIso) {
  const sunriseEl = document.getElementById("sunrise-time");
  const sunsetEl = document.getElementById("sunset-time");
  const durationEl = document.getElementById("daylight-duration");
  const progressPath = document.getElementById("solar-progress-path");
  const sunMarker = document.getElementById("sun-marker");
  const sunGlow = document.getElementById("sun-marker-glow");

  if (!sunriseIso || !sunsetIso) return;

  const srTime = sunriseIso.split("T")[1] || "06:00";
  const ssTime = sunsetIso.split("T")[1] || "18:00";
  sunriseEl.textContent = srTime;
  sunsetEl.textContent = ssTime;

  const srDate = new Date(sunriseIso);
  const ssDate = new Date(sunsetIso);
  const nowDate = new Date(currentIso);

  const totalMs = Math.max(ssDate - srDate, 1);
  const totalMins = Math.round(totalMs / 60000);
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  durationEl.textContent = `${hrs}h ${mins}m daylight`;

  const ratio = Math.min(Math.max((nowDate - srDate) / totalMs, 0), 1);

  // Arc math: semi-ellipse from (26, 95) to (234, 95), center (130, 95), rx=104, ry=82
  const angle = Math.PI * (1 - ratio);
  const sunX = 130 + 104 * Math.cos(angle);
  const sunY = 95 - 82 * Math.sin(angle);

  sunMarker.setAttribute("cx", sunX.toFixed(1));
  sunMarker.setAttribute("cy", sunY.toFixed(1));
  sunGlow.setAttribute("cx", sunX.toFixed(1));
  sunGlow.setAttribute("cy", sunY.toFixed(1));

  const arcLength = 295;
  progressPath.setAttribute("stroke-dashoffset", (arcLength * (1 - ratio)).toFixed(1));
}

function renderHourlyStrip(hourly, currentIso) {
  hourlyStrip.replaceChildren();
  const currentHourPrefix = currentIso.slice(0, 13);
  let startIndex = hourly.time.findIndex((t) => t.startsWith(currentHourPrefix));
  if (startIndex < 0) startIndex = 0;

  const sliceEnd = Math.min(startIndex + 24, hourly.time.length);
  for (let i = startIndex; i < sliceEnd; i++) {
    const timeStr = hourly.time[i].split("T")[1] || "00:00";
    const info = getWeatherInfo(hourly.weather_code[i], hourly.is_day[i]);
    const temp = formatTemp(hourly.temperature_2m[i]);
    const rainProb = hourly.precipitation_probability?.[i] ?? 0;

    const pill = document.createElement("div");
    pill.className = `hour-pill ${i === startIndex ? "now" : ""}`.trim();
    pill.setAttribute("role", "listitem");

    const tEl = document.createElement("div");
    tEl.className = "hour-time";
    tEl.textContent = i === startIndex ? "NOW" : timeStr;

    const iconEl = document.createElement("div");
    iconEl.className = "hour-icon";
    iconEl.textContent = info.icon;

    const tempEl = document.createElement("div");
    tempEl.className = "hour-temp";
    tempEl.textContent = `${temp}°`;

    const rainEl = document.createElement("div");
    rainEl.className = "hour-rain";
    rainEl.textContent = `💧${rainProb}%`;

    pill.append(tEl, iconEl, tempEl, rainEl);
    hourlyStrip.appendChild(pill);
  }
}

function renderForecast(daily) {
  forecastGrid.replaceChildren();

  const weekMin = Math.min(...daily.temperature_2m_min);
  const weekMax = Math.max(...daily.temperature_2m_max);
  const totalSpan = Math.max(weekMax - weekMin, 1);

  daily.time.forEach((date, index) => {
    const info = getWeatherInfo(daily.weather_code[index], 1);
    const minC = daily.temperature_2m_min[index];
    const maxC = daily.temperature_2m_max[index];
    const precip = daily.precipitation_probability_max?.[index] ?? 0;

    const leftPct = ((minC - weekMin) / totalSpan) * 100;
    const widthPct = Math.max(((maxC - minC) / totalSpan) * 100, 14);

    const card = document.createElement("article");
    card.className = "forecast-card";

    const day = document.createElement("p");
    day.className = "forecast-day";
    day.textContent = index === 0 ? "Today" : formatDay(date, { weekday: "short" });

    const subdate = document.createElement("p");
    subdate.className = "forecast-subdate";
    subdate.textContent = formatDay(date, { day: "numeric", month: "short" });

    const icon = document.createElement("div");
    icon.className = "forecast-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = info.icon;

    const condition = document.createElement("p");
    condition.className = "forecast-condition";
    condition.textContent = info.label;

    const precipBadge = document.createElement("span");
    precipBadge.className = "precip-tag";
    precipBadge.textContent = `💧 ${precip}%`;

    const barWrap = document.createElement("div");
    barWrap.className = "temp-bar-wrap";

    const low = document.createElement("span");
    low.className = "temp-low";
    low.textContent = `${formatTemp(minC)}°`;

    const track = document.createElement("div");
    track.className = "temp-track";

    const fill = document.createElement("div");
    fill.className = "temp-fill";
    fill.style.left = `${leftPct}%`;
    fill.style.width = `${widthPct}%`;
    track.appendChild(fill);

    const high = document.createElement("span");
    high.className = "temp-high";
    high.textContent = `${formatTemp(maxC)}°`;

    barWrap.append(low, track, high);
    card.append(day, subdate, icon, condition, precipBadge, barWrap);
    forecastGrid.appendChild(card);
  });
}

function renderDashboard(place, weather, flyMap = true) {
  lastPayload = { place, weather };
  const current = weather.current;
  const daily = weather.daily;
  const info = getWeatherInfo(current.weather_code, current.is_day);

  document.body.setAttribute("data-theme", info.theme);

  // Header & Geospatial Metadata
  document.getElementById("place-type-badge").textContent = place.type || "LOCALITY";
  document.getElementById("region-label").textContent = place.region || "GLOBAL";
  document.getElementById("location-name").textContent = place.name;
  document.getElementById("admin-hierarchy").textContent = place.hierarchy || place.region;

  const latDir = place.latitude >= 0 ? "N" : "S";
  const lonDir = place.longitude >= 0 ? "E" : "W";
  document.getElementById("coords-pill").textContent =
    `${Math.abs(place.latitude).toFixed(4)}° ${latDir}, ${Math.abs(place.longitude).toFixed(4)}° ${lonDir}`;
  document.getElementById("elevation-pill").textContent = `⛰ ${Math.round(weather.elevation || 0)}m ASL`;
  document.getElementById("timezone-pill").textContent = weather.timezone || "UTC";

  // Hero Card
  document.getElementById("current-date").textContent = formatDay(current.time.slice(0, 10), {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  });
  document.getElementById("day-night-badge").textContent = current.is_day ? "DAYTIME" : "NIGHTTIME";
  document.getElementById("current-icon").textContent = info.icon;
  document.getElementById("current-temperature").textContent = formatTemp(current.temperature_2m);
  document.querySelector(".unit-symbol").textContent = `°${currentUnit}`;
  document.getElementById("current-description").textContent = info.label;
  document.getElementById("feels-like").textContent = `${formatTemp(current.apparent_temperature)}°${currentUnit}`;
  document.getElementById("updated-time").textContent = current.time.split("T")[1] || "--:--";

  document.getElementById("today-high").textContent = `${formatTemp(daily.temperature_2m_max[0])}°`;
  document.getElementById("today-low").textContent = `${formatTemp(daily.temperature_2m_min[0])}°`;
  document.getElementById("current-humidity").textContent = `${current.relative_humidity_2m}%`;
  document.getElementById("current-wind").textContent = `${Math.round(current.wind_speed_10m)} km/h`;
  document.getElementById("wind-arrow").style.transform = `rotate(${current.wind_direction_10m || 0}deg)`;
  document.getElementById("today-uv").textContent = daily.uv_index_max[0].toFixed(1);
  document.getElementById("current-pressure").textContent = `${Math.round(current.surface_pressure || 1013)} hPa`;
  document.getElementById("current-cloud").textContent = `${current.cloud_cover ?? 0}%`;

  renderSolarArc(daily.sunrise?.[0], daily.sunset?.[0], current.time);
  renderHourlyStrip(weather.hourly, current.time);
  renderForecast(daily);
  updatePinButtonState(place);
  updateMapFocus(place, weather, flyMap);
}

/* =========================================================
   PINNED PLACES & RECENT HISTORY
   ========================================================= */
function getPinnedPlaces() {
  return JSON.parse(localStorage.getItem("skycast-pinned-places") || "[]");
}

function getRecentPlaces() {
  return JSON.parse(localStorage.getItem("skycast-recent-places") || "[]");
}

function saveRecentPlace(place) {
  let recents = getRecentPlaces();
  recents = [place, ...recents.filter((p) => p.name.toLowerCase() !== place.name.toLowerCase())].slice(0, 4);
  localStorage.setItem("skycast-recent-places", JSON.stringify(recents));
  localStorage.setItem("skycast-last-place", JSON.stringify(place));
  renderSavedChips();
}

function isPlacePinned(place) {
  return getPinnedPlaces().some(
    (p) => p.name.toLowerCase() === place.name.toLowerCase() && Math.abs(p.latitude - place.latitude) < 0.05
  );
}

function updatePinButtonState(place) {
  savePlaceBtn.hidden = false;
  const pinned = isPlacePinned(place);
  savePlaceBtn.classList.toggle("pinned", pinned);
  saveStar.textContent = pinned ? "★" : "☆";
}

savePlaceBtn.addEventListener("click", () => {
  if (!lastPayload) return;
  const { place } = lastPayload;
  let pinned = getPinnedPlaces();

  if (isPlacePinned(place)) {
    pinned = pinned.filter((p) => !(p.name.toLowerCase() === place.name.toLowerCase() && Math.abs(p.latitude - place.latitude) < 0.05));
    setStatus(`Unpinned ${place.name}.`);
  } else {
    pinned = [place, ...pinned].slice(0, 6);
    setStatus(`Pinned ${place.name} for instant one-tap access.`, "success");
  }

  localStorage.setItem("skycast-pinned-places", JSON.stringify(pinned));
  updatePinButtonState(place);
  renderSavedChips();
});

function renderSavedChips() {
  savedPlacesContainer.replaceChildren();
  const pinned = getPinnedPlaces();
  const recents = getRecentPlaces();

  const seen = new Set();
  const merged = [];

  pinned.forEach((p) => {
    const key = p.name.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      merged.push({ ...p, _tag: "★ " });
    }
  });

  recents.forEach((p) => {
    const key = p.name.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      merged.push({ ...p, _tag: "↺ " });
    }
  });

  DEFAULT_PLACES.forEach((p) => {
    const key = p.name.toLowerCase();
    if (!seen.has(key) && merged.length < 7) {
      seen.add(key);
      merged.push({ ...p, _tag: "" });
    }
  });

  merged.forEach((place) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `place-chip ${place._tag === "★ " ? "pinned-chip" : ""}`.trim();
    btn.textContent = `${place._tag}${place.name}`;
    btn.addEventListener("click", () => {
      cityInput.value = place.name;
      loadPlaceWeather(place, true);
    });
    savedPlacesContainer.appendChild(btn);
  });
}

/* =========================================================
   COORDINATE & SEARCH WORKFLOWS
   ========================================================= */
async function loadPlaceWeather(place, flyMap = true) {
  setLoading(true);
  setStatus(`Fetching live telemetry for ${place.name}…`);

  try {
    const weather = await getWeather(place.latitude, place.longitude);
    renderDashboard(place, weather, flyMap);
    saveRecentPlace(place);
    setStatus(`Live weather loaded for ${place.name} (${place.region}).`, "success");
  } catch (err) {
    setStatus(err.message || "Unable to fetch weather telemetry.", "error");
  } finally {
    setLoading(false);
  }
}

async function inspectCoordinates(lat, lon, flyMap = true) {
  setLoading(true);
  setStatus(`Identifying village/locality at ${lat.toFixed(4)}°, ${lon.toFixed(4)}°…`);

  try {
    const place = await reverseGeocodeCoordinates(lat, lon);
    cityInput.value = place.name;
    const weather = await getWeather(lat, lon);
    renderDashboard(place, weather, flyMap);
    saveRecentPlace(place);
    setStatus(`Inspected ${place.name} (${place.hierarchy}).`, "success");
  } catch (err) {
    setStatus("Could not load weather for those coordinates.", "error");
  } finally {
    setLoading(false);
  }
}

async function handleTextSearch(rawQuery) {
  const clean = rawQuery.trim();
  if (!clean) {
    setStatus("Enter a village, town, or city name—or tap any spot on the map.", "error");
    cityInput.focus();
    return;
  }

  hideAutocomplete();
  setLoading(true);
  setStatus(`Searching global village & city index for "${clean}"…`);

  try {
    const place = await resolvePlaceByText(clean);
    const weather = await getWeather(place.latitude, place.longitude);
    renderDashboard(place, weather, true);
    saveRecentPlace(place);
    setStatus(`Live weather loaded for ${place.name}.`, "success");
  } catch (error) {
    setStatus(
      error instanceof TypeError
        ? "Network error. Please check your internet connection."
        : error.message,
      "error"
    );
  } finally {
    setLoading(false);
  }
}

// Input & Keyboard Autocomplete Listeners
cityInput.addEventListener("input", (e) => {
  clearTimeout(acDebounce);
  acDebounce = setTimeout(() => fetchAutocompleteSuggestions(e.target.value), 260);
});

cityInput.addEventListener("keydown", (e) => {
  if (acDropdown.hidden || !acItems.length) return;

  if (e.key === "ArrowDown") {
    e.preventDefault();
    acSelectedIndex = (acSelectedIndex + 1) % acItems.length;
    updateAutocompleteHighlight();
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    acSelectedIndex = (acSelectedIndex - 1 + acItems.length) % acItems.length;
    updateAutocompleteHighlight();
  } else if (e.key === "Enter" && acSelectedIndex >= 0) {
    e.preventDefault();
    const chosen = acItems[acSelectedIndex];
    hideAutocomplete();
    cityInput.value = chosen.name;
    loadPlaceWeather(chosen, true);
  } else if (e.key === "Escape") {
    hideAutocomplete();
  }
});

document.addEventListener("click", (e) => {
  if (!e.target.closest(".search-panel")) hideAutocomplete();
});

form.addEventListener("submit", (e) => {
  e.preventDefault();
  handleTextSearch(cityInput.value);
});

// GPS Geolocation Button
geoButton.addEventListener("click", () => {
  if (!navigator.geolocation) {
    setStatus("Geolocation is not supported in this browser.", "error");
    return;
  }
  setStatus("Acquiring GPS coordinates…");
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => inspectCoordinates(coords.latitude, coords.longitude, true),
    () => setStatus("Location permission denied. Search manually or click the map.", "error")
  );
});

// Unit Toggle (°C / °F)
document.querySelectorAll(".unit-btn").forEach((btn) => {
  if (btn.dataset.unit === currentUnit) {
    btn.classList.add("active");
    btn.setAttribute("aria-pressed", "true");
  } else {
    btn.classList.remove("active");
    btn.setAttribute("aria-pressed", "false");
  }

  btn.addEventListener("click", () => {
    currentUnit = btn.dataset.unit;
    localStorage.setItem("skycast-unit", currentUnit);
    document.querySelectorAll(".unit-btn").forEach((b) => {
      const match = b.dataset.unit === currentUnit;
      b.classList.toggle("active", match);
      b.setAttribute("aria-pressed", String(match));
    });
    if (lastPayload) {
      renderDashboard(lastPayload.place, lastPayload.weather, false);
    }
  });
});

// Initial Boot
window.addEventListener("DOMContentLoaded", () => {
  renderSavedChips();
  const savedLast = JSON.parse(localStorage.getItem("skycast-last-place") || "null");
  const initialPlace = savedLast || DEFAULT_PLACES[0];
  initMap(initialPlace.latitude, initialPlace.longitude);
  loadPlaceWeather(initialPlace, true);
});
