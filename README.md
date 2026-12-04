# SkyCast — Live Weather Dashboard

A responsive weather dashboard built with **HTML, CSS and vanilla JavaScript**. It uses the free Open-Meteo Geocoding and Forecast APIs, so no API key or backend is required.

## Features
- Search for cities worldwide.
- Current temperature, condition, today's high and low.
- Five-day forecast with weather condition icons/labels.
- `fetch()` with `async/await` and JSON parsing.
- Loading, empty-input, invalid-input, city-not-found and network error states.
- Search button is disabled while requests are running.
- Dynamic forecast cards are created with DOM methods and `textContent`.
- Last searched city is remembered using `localStorage`.
- Responsive layout for mobile, tablet and desktop.

## Project files
- `index.html` — page structure and accessible form.
- `style.css` — responsive dashboard design.
- `script.js` — API requests, validation, error handling and rendering.

## Run locally
1. Download or clone this repository.
2. Open the project folder in VS Code.
3. Install the **Live Server** extension.
4. Right-click `index.html` and choose **Open with Live Server**.
5. Search for a city such as Bengaluru, London or Tokyo.

You can also open `index.html` directly in a modern browser, but Live Server is recommended.

## APIs used
- Geocoding: `https://geocoding-api.open-meteo.com/v1/search`
- Forecast: `https://api.open-meteo.com/v1/forecast`

Open-Meteo API documentation: https://open-meteo.com/en/docs

## Error handling
The application checks `response.ok` before parsing JSON. Empty and invalid input is rejected before making a request. If the geocoding API returns no result, the user sees a “City not found” message. API failures and network errors are caught and displayed in the status area. The search button is disabled during loading to prevent repeated submissions.

## Publish with GitHub Pages
1. Push the project files to a GitHub repository.
2. Open the repository on GitHub.
3. Go to **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Select branch `main` and folder `/ (root)`, then click **Save**.
6. Wait for the deployment to finish. Your site URL will appear in the Pages section.

## Suggested manual tests
- Search `Bengaluru` — current conditions and five forecast days should appear.
- Search `London` — the location and forecast should update.
- Submit an empty field — an input message should appear.
- Search a made-up city — “City not found” should appear.
- Turn off internet and search — a network message should appear.
- Refresh the page — the last searched city should be restored.


## Location search note
The geocoding service uses indexed place names and prefix matching, so some small villages or alternate spellings may not be listed. The app includes a spelling fallback for `Halaguru` / `Halagur` and tries a Karnataka-qualified India search. For other small localities, try the official spelling or add the taluk/district/state. Weather is fetched for the returned geographic coordinates, not for every individual street or house.


## Improved village and locality search
Open-Meteo remains the primary geocoding service. If it does not contain a small village/locality, the app makes a one-time fallback search using OpenStreetMap Nominatim when the user submits the form (not on every keystroke). This helps with alternate spellings and smaller settlements. The footer includes OpenStreetMap attribution.

The public Nominatim service has a strict usage policy: do not use it for autocomplete or high-volume requests, and keep requests to at most one per second. For a high-traffic production application, use a geocoding provider or a self-hosted service with an appropriate usage agreement.
