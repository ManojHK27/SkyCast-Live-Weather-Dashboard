# SkyCast Atmos·Geo — Hyper-Local Meteorological & Geospatial Intelligence

A responsive, atmospheric Bento-grid weather and terrain intelligence web application built with **HTML5, CSS3, Vanilla JavaScript, and Leaflet.js**. Designed to resolve **every village, panchayat, hamlet, town, and megacity worldwide**, it lets you search with live keyboard-accessible autocomplete or click/drag a radar pin anywhere on an interactive Street & Satellite map—with zero API keys or backend required.

## Key Features
- **Interactive Global Village & Terrain Map (Leaflet.js)**:
  - Toggle seamlessly between **Street / Village** (CartoDB Voyager / OpenStreetMap) and **Satellite** (Esri World Imagery) layers.
  - Click anywhere on the map or drag the pulsing radar pin to reverse-geocode exact village, hamlet, or terrain coordinates and load live weather telemetry.
- **Universal Multi-Source Geocoding & Autocomplete**:
  - Combines **Photon (OpenStreetMap)**, **Open-Meteo Geocoding**, and **Nominatim** to locate small rural settlements as well as major cities.
  - Includes real-time debounced suggestions with full keyboard navigation (`↑`, `↓`, `Enter`, `Esc`) and regional spelling normalization (e.g., `Halgur` / `Halaguru`).
- **Adaptive Atmospheric Bento-Grid UI/UX**:
  - Dynamic sky gradients and ambient lighting orbs that automatically adapt to live weather conditions and day/night cycles (`Clear Day`, `Night`, `Rain`, `Cloudy`).
  - Displays current temperature, apparent ("feels like") temperature, high/low, humidity, live **Wind Vector Compass**, UV index, surface pressure (hPa), cloud cover, and elevation above sea level (ASL).
- **Solar Horizon & Multi-Scale Outlooks**:
  - Live **Solar Horizon Arc** tracking sunrise, sunset, daylight duration, and current sun position.
  - Scrollable **24-Hour Thermal & Rain Trajectory** strip.
  - **5-Day Extended Outlook** with relative daily thermal range bars and precipitation probabilities.
- **Pinned Places, Recent History & Unit Persistence**:
  - Pin favorite villages or cities (`★`) and revisit recent searches (`↺`) stored locally via `localStorage`.
  - Instant `°C` / `°F` temperature unit conversion and browser GPS geolocation detection.

## Project Structure
- `index.html` — Complete self-contained application (semantic Bento-grid markup, embedded atmospheric CSS themes, Leaflet map setup, and multi-source geocoding/weather logic).
- `README.md` — Project documentation, architecture overview, and deployment guide.

## APIs & Map Tiles Used
- **Weather & Elevation Telemetry**: [Open-Meteo Forecast API](https://open-meteo.com/en/docs)
- **Primary Village/City Search & Autocomplete**: [Photon Geocoding API](https://photon.komoot.io/) & [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api)
- **Reverse Geocoding & Fallback Search**: [OpenStreetMap Nominatim](https://nominatim.org/)
- **Interactive Map Tiles**: [CartoDB Voyager](https://carto.com/) (Street/Village) & [Esri World Imagery](https://www.esri.com/) (Satellite) via [Leaflet.js](https://leafletjs.com/)

## How to Run Locally
1. Save `index.html` and `README.md` in your project folder.
2. Open `index.html` directly in any modern web browser, or right-click `index.html` in VS Code and select **Open with Live Server**.
3. No build step, Node.js server, or API keys are needed.

## Deploy with GitHub Pages / Vercel
- **GitHub Pages**: Push `index.html` and `README.md` to a GitHub repository, open **Settings → Pages**, select the `main` branch and `/ (root)` folder, and click **Save**.
- **Vercel**: Import the GitHub repository into Vercel and deploy with default static settings (`Output Directory: ./`).


## vercel link
https://skycast-atmos-geo.vercel.app
