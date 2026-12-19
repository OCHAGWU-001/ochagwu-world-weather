# OCHAGWU World Weather 🌍

Live weather for **cities, towns and local areas worldwide** — search any
place on Earth, or browse **244 countries → 2,567 major cities** offline.
Plain-language preparation advice before you head out, wherever you are.

![OCHAGWU World Weather UI preview](screenshot.png)

## Features

- **Search any place on Earth** — Open-Meteo Geocoding (free, no key) finds
  cities, towns and local areas, with region + country disambiguation
- **Browse by country** — tap a country, see its major cities (capital
  first), tap a city; bundled data works offline
- **Current conditions** — temperature, feels-like, humidity, wind (speed +
  compass direction), pressure, UV index, sunrise/sunset
- **Next 24 hours** — hourly temperature, condition icon and rain chance
- **7-day forecast** — daily high/low with temperature range bars and rain chance
- **Advice engine** — umbrella, heat, cold/snow, UV, wind and thunderstorm
  tips in plain language
- **Local timezone per place** — times shown in the place's own timezone
  (`timezone=auto`); search "°C / °F" toggle, remembered on device
- **Day/night theme** follows the place's actual day/night state
- **Offline cache** — the last forecast for each place is kept on the device
  and shown (clearly labelled) when the network or API is unavailable

## Notifications (opt-in — off unless you enable)

- 🌅 **Sunrise "Good morning"** — today's weather + how to prepare, at the
  selected place's local sunrise
- 🌙 **"Good night" at 9pm local** — overnight low, tomorrow's high and rain
  chance in the selected place's timezone, with interactive tips: extreme
  cold → cover up properly, warm clothing/blanket, use a heater; hot night
  → AC or fan to cool off, light clothing, hydrate; rain/storm → close
  windows, secure items, umbrella for morning; dust, humidity and wind
  tips too. Separate opt-in toggle, rescheduled daily
- ⚠️ **Extreme weather** — thunderstorm, heavy rain/snow, extreme heat/cold,
  very high humidity, dangerous wind, extreme UV, heavy dust / poor air
  (checked every 3 hours, deduped so you are never spammed)
- 🌍 **Earthquakes** — USGS feed, near you (≤1,000 km) or major (M7+)
- 🌀🌋 **Hurricanes / typhoons & volcanoes** — GDACS feed, near you
  (≤1,500 km) or major (Orange/Red alert level)

Android 13+ asks for notification permission only when you tap
"Enable notifications". Honest limits: alerts depend on the free
Open-Meteo, USGS and GDACS feeds and your connection; they support, and
never replace, official local warnings.

## Data

- Weather + geocoding: [Open-Meteo](https://open-meteo.com) — free, **no API key**
- Countries/capitals: dr5hn/countries-states-cities-database (ODbL)
- Bundled cities/coordinates/population/timezones: GeoNames `cities15000`
  (CC BY 4.0), top 15 per country by population, capital first —
  244 countries, 2,567 cities in `world-data.js`
- Earthquakes: USGS GeoJSON feed · Storms/volcanoes: GDACS RSS

## Run it

Open `index.html` in a browser (no build step), or install the Android APK.

## Android

WebView wrapper (same app) in `android/`; build with `android/build-apk.sh`
(needs JDK 17 + Android SDK build-tools 34). Package
`com.isaac.ochagwuworldweather`, version 1.1. A ready APK is in
`builds/ochagwu-world-weather-v1.1.apk`.

## Tests

```bash
node tests/test_core.js   # 19 tests: dataset, geocoding, parsing, alerts, night summary, relevance
```

## Roadmap

- Favourite places + home-screen widget
- Rain alerts / notifications in the Android build
- Air-quality (AQI) panel per place


## Landmark photos 📸

Tap a country/state/city/LGA and see its most recognisable monument or beautiful place as a hero banner, with thumbnails in the lists. Images come from **Wikipedia / Wikimedia Commons** (free licences, no key), curated for major places (Eiffel Tower, Zuma Rock, Lekki-Ikoyi Bridge, Makurdi's River Benue bridges…). Where no free photo exists, the app shows a generated **“Welcome to …” signboard graphic** instead of a wrong or copyrighted photo. Attribution + article link appear on every photo; image URLs are cached for offline use.

Built by **Isaac Ochagwu Ijachi** 🇳🇬 — part of the daily GitHub app builds
(Dec 2026): vanilla JS, shared core logic, Node tests, Android APK.
Worldwide sister app of [Naija Weather](https://github.com/OCHAGWU-001/naija-weather).
