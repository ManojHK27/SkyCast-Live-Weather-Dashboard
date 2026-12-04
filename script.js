const API = {
  geocoding: "https://geocoding-api.open-meteo.com/v1/search",
  forecast: "https://api.open-meteo.com/v1/forecast",
  nominatimSearch: "https://nominatim.openstreetmap.org/search",
  nominatimReverse: "https://nominatim.openstreetmap.org/reverse"
};

const form = document.getElementById("search-form");
const cityInput = document.getElementById("city-input");
const searchButton = document.getElementById("search-button");
const geoButton = document.getElementById("geo-button");
const statusElement = document.getElementById("status");
const weatherContent = document.getElementById("weather-content");
const welcomeState = document.getElementById("welcome-state");
const skeletonLoader = document.getElementById("skeleton-loader");
const forecastGrid = document.getElementById("forecast-grid");
const recentContainer = document.getElementById("recent-searches");

let currentUnit = localStorage.getItem("skycast-unit") || "C";
let lastWeatherPayload = null;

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
  const base = weatherDescriptions[code] || { label: "Unknown", icon: "🌡️", theme: "default" };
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
  searchButton.innerHTML = isLoading ? "Searching…" : 'Search <span aria-hidden="true">→</span>';
  skeletonLoader.hidden = !isLoading;
  if (isLoading) {
    weatherContent.hidden = true;
    welcomeState.hidden = true;
  }
}

function saveRecentCity(cityName) {
  let recents = JSON.parse(localStorage.getItem("skycast-recents") || "[]");
  recents = [cityName, ...recents.filter(c => c.toLowerCase() !== cityName.toLowerCase())].slice(0, 4);
  localStorage.setItem("skycast-recents", JSON.stringify(recents));
  localStorage.setItem("skycast-last-city", cityName);
  renderRecentChips();
}

function renderRecentChips() {
  const recents = JSON.parse(localStorage.getItem("skycast-recents") || "[]");
  recentContainer.replaceChildren();
  recents.forEach(city => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "recent-chip";
    btn.textContent = city;
    btn.addEventListener("click", () => {
      cityInput.value = city;
      searchWeather(city);
    });
    recentContainer.appendChild(btn);
  });
}

async function findCity(name) {
  const parts = name.split(",").map(p => p.trim()).filter(Boolean);
  const firstPart = parts[0];
  const normalized = firstPart.toLowerCase();

  const aliases = {
    halaguru: ["Halgur", "Halagur"],
    halagur: ["Halgur", "Halaguru"],
    halgur: ["Halgur", "Halaguru"]
  };

  const searchNames = [...new Set([name, firstPart, ...(aliases[normalized] || [])])];

  for (const searchName of searchNames) {
    const params = new URLSearchParams({
      name: searchName,
      count: "10",
      language: "en",
      format: "json"
    });

    const response = await fetch(`${API.geocoding}?${params.toString()}`);
    if (!response.ok) throw new Error("Geocoding service unavailable. Please try again.");

    const data = await response.json();
    if (Array.isArray(data.results) && data.results.length > 0) {
      const city = data.results.find(r => r.name.toLowerCase() === normalized) || data.results[0];
      return {
        name: city.name,
        region: [city.admin1, city.country].filter(Boolean).join(", "),
        latitude: city.latitude,
        longitude: city.longitude
      };
    }
  }

  // Fallback to Nominatim for smaller villages/towns
  const fallbackQueries = [
    name,
    `${firstPart}, ${parts.slice(1).join(", ")}, Karnataka, India`,
    ...(aliases[normalized] || []).map(a => `${a}, ${parts.slice(1).join(", ")}, Karnataka, India`)
  ];

  for (const query of [...new Set(fallbackQueries)]) {
    const params = new URLSearchParams({
      q: query,
      format: "jsonv2",
      limit: "1",
      addressdetails: "1"
    });

    const response = await fetch(`${API.nominatimSearch}?${params.toString()}`, {
      headers: { Accept: "application/json" }
    });
    if (!response.ok) throw new Error("Location fallback service unavailable.");

    const results = await response.json();
    if (Array.isArray(results) && results.length > 0) {
      const place = results[0];
      const addr = place.address || {};
      const placeName = addr.village || addr.town || addr.city || addr.hamlet || firstPart;
      return {
        name: placeName,
        region: [addr.state, addr.country].filter(Boolean).join(", "),
        latitude: Number(place.lat),
        longitude: Number(place.lon)
      };
    }
  }

  throw new Error("City not found. Try checking the spelling or adding the state/country.");
}

async function getWeather(latitude, longitude) {
  const params = new URLSearchParams({
    latitude,
    longitude,
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,is_day,weather_code,wind_speed_10m",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,uv_index_max,precipitation_probability_max",
    forecast_days: "5",
    timezone: "auto"
  });

  const response = await fetch(`${API.forecast}?${params.toString()}`);
  if (!response.ok) throw new Error("Could not load weather forecast. Please try again.");
  return response.json();
}

function formatDay(dateString, options = { weekday: "short" }) {
  return new Date(`${dateString}T12:00:00`).toLocaleDateString(undefined, options);
}

function renderDashboard(city, weather) {
  lastWeatherPayload = { city, weather };
  const current = weather.current;
  const daily = weather.daily;
  const info = getWeatherInfo(current.weather_code, current.is_day);

  // Apply dynamic atmospheric theme
  document.body.setAttribute("data-theme", info.theme);

  document.getElementById("region-label").textContent = city.region || "CURRENT CONDITIONS";
  document.getElementById("location-name").textContent = city.name;
  document.getElementById("current-date").textContent = formatDay(current.time.slice(0, 10), {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  });
  document.getElementById("timezone-label").textContent = weather.timezone || "Local time";

  document.getElementById("current-icon").textContent = info.icon;
  document.getElementById("current-description").textContent = info.label;
  document.getElementById("day-night-badge").textContent = current.is_day ? "Daytime" : "Nighttime";
  document.getElementById("current-temperature").textContent = formatTemp(current.temperature_2m);
  document.querySelector(".unit-symbol").textContent = `°${currentUnit}`;

  document.getElementById("feels-like").textContent = `${formatTemp(current.apparent_temperature)}°${currentUnit}`;
  document.getElementById("updated-time").textContent = current.time.split("T")[1] || "--:--";

  document.getElementById("today-high").textContent = `${formatTemp(daily.temperature_2m_max[0])}°`;
  document.getElementById("today-low").textContent = `${formatTemp(daily.temperature_2m_min[0])}°`;
  document.getElementById("current-humidity").textContent = `${current.relative_humidity_2m}%`;
  document.getElementById("current-wind").textContent = `${Math.round(current.wind_speed_10m)} km/h`;
  document.getElementById("today-uv").textContent = daily.uv_index_max[0].toFixed(1);

  renderForecast(daily);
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

async function searchWeather(cityName) {
  const cleanName = cityName.trim();

  if (!cleanName) {
    setStatus("Please enter a city name before searching.", "error");
    cityInput.focus();
    return;
  }

  if (!/^[\p{L}\p{M} .,'-]+$/u.test(cleanName)) {
    setStatus("Please enter a valid city name using letters only.", "error");
    cityInput.focus();
    return;
  }

  setLoading(true);
  setStatus(`Fetching live forecast for "${cleanName}"…`);

  try {
    const city = await findCity(cleanName);
    const weather = await getWeather(city.latitude, city.longitude);

    renderDashboard(city, weather);
    saveRecentCity(city.name);

    weatherContent.hidden = false;
    setStatus(`Showing live weather for ${city.name}.`, "success");
  } catch (error) {
    const isNetworkError = error instanceof TypeError;
    setStatus(
      isNetworkError
        ? "Network problem. Please check your internet connection."
        : error.message,
      "error"
    );
    if (!lastWeatherPayload) welcomeState.hidden = false;
  } finally {
    setLoading(false);
  }
}

// Geolocation Handler
geoButton.addEventListener("click", () => {
  if (!navigator.geolocation) {
    setStatus("Geolocation is not supported by your browser.", "error");
    return;
  }

  setLoading(true);
  setStatus("Detecting your current location…");

  navigator.geolocation.getCurrentPosition(
    async ({ coords }) => {
      try {
        const params = new URLSearchParams({
          lat: coords.latitude,
          lon: coords.longitude,
          format: "jsonv2"
        });
        const revRes = await fetch(`${API.nominatimReverse}?${params.toString()}`);
        const revData = revRes.ok ? await revRes.json() : {};
        const addr = revData.address || {};
        const cityName = addr.city || addr.town || addr.village || "Your Location";
        const region = [addr.state, addr.country].filter(Boolean).join(", ");

        const city = {
          name: cityName,
          region,
          latitude: coords.latitude,
          longitude: coords.longitude
        };

        const weather = await getWeather(city.latitude, city.longitude);
        cityInput.value = city.name;
        renderDashboard(city, weather);
        saveRecentCity(city.name);

        weatherContent.hidden = false;
        setStatus(`Location detected: ${city.name}.`, "success");
      } catch (err) {
        setStatus("Unable to retrieve weather for your GPS coordinates.", "error");
      } finally {
        setLoading(false);
      }
    },
    () => {
      setLoading(false);
      setStatus("Location permission denied. Please search manually.", "error");
    }
  );
});

// Unit Toggle (°C / °F)
document.querySelectorAll(".unit-btn").forEach(btn => {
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

    document.querySelectorAll(".unit-btn").forEach(b => {
      const isMatch = b.dataset.unit === currentUnit;
      b.classList.toggle("active", isMatch);
      b.setAttribute("aria-pressed", String(isMatch));
    });

    if (lastWeatherPayload) {
      renderDashboard(lastWeatherPayload.city, lastWeatherPayload.weather);
    }
  });
});

form.addEventListener("submit", e => {
  e.preventDefault();
  searchWeather(cityInput.value);
});

document.querySelectorAll(".city-chip").forEach(button => {
  button.addEventListener("click", () => {
    cityInput.value = button.dataset.city;
    searchWeather(button.dataset.city);
  });
});

// Initialize recent searches & restore last city
renderRecentChips();
const savedCity = localStorage.getItem("skycast-last-city");
if (savedCity) {
  cityInput.value = savedCity;
  searchWeather(savedCity);
}