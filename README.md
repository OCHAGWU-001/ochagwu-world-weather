# OCHAGWU World Weather 🌍

Live weather for **cities, towns and local areas worldwide** — search any
place on Earth, or browse **244 countries → 2,567 major cities** offline.
Plain-language preparation advice before you head out, wherever you are.

![OCHAGWU World Weather UI preview](screenshot.png)

## What's new in v1.7 🎄

- **Christmas seasonal theme** — from **1 to 27 December** the app wears
  festive green/red/gold colours with gently falling snow and a greeting
  banner (countdown to Christmas, "Merry Christmas!" on the 25th, Boxing
  Day on the 26th). It switches itself **off automatically on 28 December**
  (3 days after Christmas) and returns every December — no update needed.
  Decoration only: forecasts, alerts and settings are unchanged, and snow
  respects your reduced-motion setting. Same theme on Android and Windows.

## Features

- **Search any place on Earth** — Open-Meteo Geocoding (free, no key) finds
  cities, towns and local areas, with region + country disambiguation
- **Browse by country** — tap a country, see its major cities (capital
  first), tap a city; bundled data works offline
- **Current conditions** — temperature, feels-like, humidity, wind (speed +
  compass direction + gusts), pressure, dew point (with comfort label),
  visibility, cloud cover, rain now, UV index, sunrise/sunset + daylight
  length, and moon phase/illumination (calculated on device, labelled)
- **🌡️ Two-source temperature check (v1.5)** — Open-Meteo vs **MET Norway**
  side by side: both temperatures, the signed difference and the average,
  with model update time. If the second source is unreachable the app says
  so and carries on with Open-Meteo alone
- **🌧️ Rain outlook — next 4 hours (v1.5)** — 15-minute rain bars (mm) with
  a plain-language start time; labelled a model estimate (interpolated from
  hourly data in many regions)
- **🍃 Air quality (v1.5)** — EU + US AQI with labels, PM2.5, PM10 and dust
  (modelled CAMS estimate via Open-Meteo, not a street sensor)
- **⭐ Favourite places (v1.5)** — save up to 12 places on device, one tap
  to switch
- **⚠️ In-app severe-weather banner (v1.5)** — thunderstorm, heavy
  rain/snow, extreme heat/cold, humidity, wind, UV and dust warnings shown
  in the app, not only as notifications
- **Next 24 hours** — temperature graph (original SVG) plus hourly cards:
  temperature, feels-like, condition, rain chance, rain mm and gusts
- **7-day forecast** — daily high/low with temperature range bars, rain
  chance, feels-like range, rain total (mm), max gusts and UV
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

- Weather + geocoding + air quality: [Open-Meteo](https://open-meteo.com) — free, **no API key**
- Second-source check: **Data from [MET Norway](https://api.met.no)**
  (Locationforecast 2.0 compact, CC BY 4.0, free, no API key; identifying
  User-Agent sent by the Android app, coordinates rounded to 4 decimals,
  responses cached ≥30 min per MET terms; no Yr branding used)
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
`com.isaac.ochagwuworldweather`, version 1.7 (versionCode 8, minSdk 24, targetSdk 36). A ready APK is in
`builds/ochagwu-world-weather-v1.7.apk`.

## Tests

```bash
node tests/test_core.js   # 43 tests: dataset, geocoding, parsing, alerts, night, landmarks, widget, layout,
# MET Norway second source, comparison/averaging/failure, air quality, moon, rain outlook, graph, favourites,
# Christmas theme date gate (Dec 1-27 on, auto-off Dec 28), plus edge-case boundaries for advice thresholds,
# compass sectors, moon phase, daylight length (polar day/night) and the seasonal gate's exact instants
```

## Roadmap

- Rain alerts / notifications in the Android build
- Air-quality (AQI) panel per place


## Landmark photos 📸

Tap a country/state/city/LGA and see its most recognisable monument or beautiful place as a hero banner, with thumbnails in the lists. Images come from **Wikipedia / Wikimedia Commons** (free licences, no key), curated for major places (Eiffel Tower, Zuma Rock, Lekki-Ikoyi Bridge, Makurdi's River Benue bridges…). Where no free photo exists, the app shows a generated **“Welcome to …” signboard graphic** instead of a wrong or copyrighted photo. Attribution + article link appear on every photo; image URLs are cached for offline use.

## Widget, split-screen, floating, tablets & foldables (v1.4) 🪟

- **Android home-screen widget** — long-press home screen → Widgets →
  *World Weather*: selected place, temperature, condition icon, H/L and
  rain chance, resizable (about 3×2 up to 4×3), tap opens the app. It
  updates whenever a forecast loads in the app and on the system's
  30-minute widget refresh.
- **Split-screen / multi-window** — `resizeableActivity` + full
  `configChanges`, so the app runs in a split half without restarting;
  the layout adapts live as you drag the divider.
- **Floating window (user-enabled only)** — tap **⧉ Float** in the app to
  open it in a freeform floating window that stays fully tappable and
  usable. The app never floats on its own: minimizing/Home does nothing
  special (picture-in-picture was removed in v1.4 after user feedback).
  On devices without freeform support the app says so in-app and
  split-screen from Recents still works.
- **Tablets & foldable/flip phones** — responsive CSS breakpoints
  (mini ≤340px floating/split half, phone, foldable/unfolded, tablet,
  desktop) with wider multi-column layouts on large screens.

## Windows version 🪟

A real single-file Windows app, `OchagwuWorldWeather.exe` (x64, ~2.8 MB,
resources embedded — no installer, just double-click; Windows may show a
SmartScreen prompt for unsigned apps: *More info → Run anyway*).
Same worldwide weather app in a desktop window, plus:

- **📌 Widget mode** button — shrinks to a small 360×480
  **always-on-top floating widget**; press again for the full window
- **System tray** icon showing your place + temperature, with
  widget-mode / open / quit menu

Build it yourself: `cd windows && bash build-windows.sh`
(Neutralinojs shell; downloads its binaries, embeds the web app).
Source: `windows/neutralino.config.json`, `desktop.js`.


## Google Play readiness (utility app)

Prepared to Play standard; **not yet published** — publishing, the developer
account and any payment need Isaac's own approval/steps (below).

- **Package / version:** `com.isaac.ochagwuworldweather`, versionName 1.7,
  versionCode 8, minSdk 24, **targetSdk 36** (Android 16 — Play requirement
  for new apps since 31 Aug 2026). Code compiles against the android-34 jar
  locally (no API 35/36-only APIs); install the android-36 platform and
  verify on an Android 16 device (edge-to-edge safe areas are in the CSS)
  before submitting.
- **Signing:** the APK from `android/build-apk.sh` is debug-signed for
  sideloading only. Play needs an **AAB** signed with a private release
  keystore + Play App Signing. The release keystore must be created and
  backed up by Isaac and **never** committed to this repo or shared in chat
  (`debug.keystore` is git-ignored).
- **Icon:** adaptive icon (foreground/background, round variant) + legacy
  mipmaps. A 512×512 Play listing icon still needs exporting.
- **Privacy policy:** draft in [`PRIVACY.md`](PRIVACY.md) — must be hosted
  at a public URL and linked in Play Console.
- **Data safety (draft answers):** no account, no ads, no analytics, no
  device-location permission; the coordinates of the place the user picks
  are sent to Open-Meteo / MET Norway (and USGS/GDACS/Wikimedia if those
  features are used) to fetch data; favourites/settings/cache stay on
  device. Declare "approximate location shared for app functionality" only
  as Play's form requires for user-entered place coordinates — confirm
  wording in Play Console at submission.
- **Permissions (minimal):** INTERNET + ACCESS_NETWORK_STATE (forecasts),
  POST_NOTIFICATIONS (opt-in alerts only, runtime-requested),
  RECEIVE_BOOT_COMPLETED (reschedule opt-in alerts). No location, contacts,
  storage or exact-alarm permission.
- **Content rating:** general-audience weather utility, no UGC/chat/ads/
  purchases — expect Everyone; questionnaire still to complete in Console.
- **Accessibility:** labelled controls, keyboard focus outlines,
  reduced-motion support, responsive phone/tablet/foldable layouts.
- **Store listing gaps:** 512×512 icon, feature graphic (1024×500),
  phone screenshots (have UI screenshot; need Play-size set), short/full
  description, category (Weather), contact email, privacy-policy URL.
- **Isaac-only steps:** create/verify the Play Console developer account
  (identity verification + one-time $25 fee — approval needed before any
  payment), create + back up the release keystore, host the privacy
  policy, complete data-safety/content-rating forms, closed testing if
  Play requires it for new personal accounts.


Built by **Isaac Ochagwu Ijachi** 🇳🇬 — part of the daily GitHub app builds
(Dec 2026): vanilla JS, shared core logic, Node tests, Android APK.
Worldwide sister app of [Naija Weather](https://github.com/OCHAGWU-001/naija-weather).
