// OCHAGWU World Weather core — pure logic shared by web UI, Android app and tests.
// Weather + geocoding: Open-Meteo (free, no API key) https://open-meteo.com
// Second-source check: MET Norway Locationforecast (free, no API key,
// CC BY 4.0 — "Data from MET Norway") https://api.met.no
// Bundled countries/major cities: world-data.js (dr5hn ODbL + GeoNames CC BY 4.0).
(function (root) {
  'use strict';

  var CODES = {
    0: ['Clear sky', '☀️', '🌙'], 1: ['Mainly clear', '🌤️', '🌙'],
    2: ['Partly cloudy', '⛅', '☁️'], 3: ['Overcast', '☁️', '☁️'],
    45: ['Fog', '🌫️', '🌫️'], 48: ['Rime fog', '🌫️', '🌫️'],
    51: ['Light drizzle', '🌦️', '🌦️'], 53: ['Drizzle', '🌦️', '🌦️'],
    55: ['Dense drizzle', '🌧️', '🌧️'], 56: ['Freezing drizzle', '🌧️', '🌧️'],
    57: ['Freezing drizzle', '🌧️', '🌧️'], 61: ['Light rain', '🌦️', '🌧️'],
    63: ['Rain', '🌧️', '🌧️'], 65: ['Heavy rain', '🌧️', '🌧️'],
    66: ['Freezing rain', '🌧️', '🌧️'], 67: ['Freezing rain', '🌧️', '🌧️'],
    71: ['Light snow', '🌨️', '🌨️'], 73: ['Snow', '🌨️', '🌨️'],
    75: ['Heavy snow', '❄️', '❄️'], 77: ['Snow grains', '🌨️', '🌨️'],
    80: ['Light showers', '🌦️', '🌧️'], 81: ['Showers', '🌧️', '🌧️'],
    82: ['Violent showers', '⛈️', '⛈️'], 85: ['Snow showers', '🌨️', '🌨️'],
    86: ['Snow showers', '🌨️', '🌨️'], 95: ['Thunderstorm', '⛈️', '⛈️'],
    96: ['Thunderstorm, hail', '⛈️', '⛈️'], 99: ['Thunderstorm, hail', '⛈️', '⛈️']
  };
  function describe(code, isDay) {
    var c = CODES[code] || ['Unknown', '🌡️', '🌡️'];
    return { label: c[0], icon: isDay === 0 ? c[2] : c[1] };
  }
  // Rain/drizzle/showers/thunderstorm only: snow showers (85, 86) used to
  // count as rain here (code >= 80), so night summaries warned of rain in snow.
  function isRainy(code) {
    return (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95;
  }
  function isSnowy(code) { return code >= 71 && code <= 77 || code === 85 || code === 86; }
  function toUnit(celsius, unit) {
    if (typeof celsius !== 'number' || !isFinite(celsius)) return null; /* Infinity must not display as a temperature */
    return unit === 'F' ? celsius * 9 / 5 + 32 : celsius;
  }
  function fmtTemp(celsius, unit) {
    var v = toUnit(celsius, unit);
    return v === null ? '—' : Math.round(v) + '°' + (unit === 'F' ? 'F' : 'C');
  }
  // One-decimal temperature (source comparison, where ~1-2° matters).
  function fmtTemp1(celsius, unit) {
    var v = toUnit(celsius, unit);
    return v === null ? '—' : v.toFixed(1) + '°' + (unit === 'F' ? 'F' : 'C');
  }
  // Signed temperature DIFFERENCE: scale only, no °F offset.
  function fmtDiff(diffCelsius, unit) {
    if (typeof diffCelsius !== 'number' || !isFinite(diffCelsius)) return '—';
    var v = unit === 'F' ? diffCelsius * 9 / 5 : diffCelsius;
    return (v > 0 ? '+' : '') + v.toFixed(1) + '°' + (unit === 'F' ? 'F' : 'C');
  }
  // Daylight length "11h 5m" from seconds; null when unknown. Rounds the
  // total to whole minutes first, so 11h59m40s reads "12h 0m", never
  // "11h 60m"; 0 (polar night) and 86400 (polar day) are real values.
  function fmtDaylight(sec) {
    if (typeof sec !== 'number' || !isFinite(sec) || sec < 0) return null;
    var mins = Math.round(sec / 60);
    return Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm';
  }

  // ---- Places: bundled countries -> major cities (world-data.js) ----
  function placesData() {
    if (typeof WorldPlaces !== 'undefined') return WorldPlaces.COUNTRIES;
    if (root.WorldPlaces) return root.WorldPlaces.COUNTRIES;
    try { return require('./world-data.js').COUNTRIES; } catch (e) { return []; }
  }
  function countries() { return placesData(); }
  function citiesOf(countryName) {
    var c = placesData().filter(function (x) { return x.name === countryName; })[0];
    if (!c) return [];
    return c.cities.map(function (x) {
      return { name: x[0], country: c.name, iso2: c.iso2, emoji: c.emoji,
        lat: x[1], lon: x[2], timezone: x[3], population: x[4] };
    });
  }
  function allCities() {
    var out = [];
    placesData().forEach(function (c) { out = out.concat(citiesOf(c.name)); });
    return out;
  }
  function searchBundled(query, limit) {
    var q = (query || '').trim().toLowerCase();
    if (!q) return [];
    return allCities().filter(function (c) {
      return c.name.toLowerCase().indexOf(q) !== -1 ||
        c.country.toLowerCase().indexOf(q) !== -1;
    }).sort(function (a, b) { return (b.population || 0) - (a.population || 0); })
      .slice(0, limit || 30);
  }
  function placeLabel(p) {
    return p.name + (p.admin1 ? ', ' + p.admin1 : '') +
      (p.country ? ', ' + p.country : '') + (p.emoji ? ' ' + p.emoji : '');
  }

  // ---- Open-Meteo geocoding: any city/town/local area on Earth ----
  function buildGeocodeUrl(query, count) {
    return 'https://geocoding-api.open-meteo.com/v1/search?name=' +
      encodeURIComponent(query) + '&count=' + (count || 10) +
      '&language=en&format=json';
  }
  function parseGeocode(data) {
    if (!data || !data.results) return [];
    return data.results.map(function (r) {
      return { name: r.name, country: r.country || '', iso2: r.country_code || '',
        admin1: r.admin1 || '', admin2: r.admin2 || '',
        lat: r.latitude, lon: r.longitude, timezone: r.timezone || '',
        population: r.population || null, emoji: flagEmoji(r.country_code) };
    }).filter(function (p) { return typeof p.lat === 'number' && typeof p.lon === 'number'; });
  }
  function flagEmoji(iso2) {
    if (!iso2 || iso2.length !== 2) return '🌍';
    return String.fromCodePoint.apply(null, iso2.toUpperCase().split('').map(function (ch) {
      return 127397 + ch.charCodeAt(0);
    }));
  }

  function buildUrl(place) {
    var q = [
      'latitude=' + place.lat, 'longitude=' + place.lon,
      'current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,surface_pressure,dew_point_2m,visibility,cloud_cover,precipitation,precipitation_probability',
      'hourly=temperature_2m,apparent_temperature,weather_code,precipitation_probability,precipitation,wind_gusts_10m,is_day',
      'daily=weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max,sunrise,sunset,daylight_duration,uv_index_max',
      'minutely_15=precipitation,weather_code', 'forecast_minutely_15=32',
      'timezone=auto', 'forecast_days=7'
    ];
    return 'https://api.open-meteo.com/v1/forecast?' + q.join('&');
  }
  function parseForecast(data, place) {
    if (!data || data.error) throw new Error((data && data.reason) || 'Weather service error');
    if (!data.current || !data.hourly || !data.daily) throw new Error('Incomplete forecast');
    var nowIso = data.current.time;
    var at = function (arr, i) { return arr && arr[i] !== undefined ? arr[i] : null; };
    var hourly = [];
    for (var i = 0; i < data.hourly.time.length && hourly.length < 24; i++) {
      if (data.hourly.time[i] >= nowIso) {
        hourly.push({ time: data.hourly.time[i], temp: data.hourly.temperature_2m[i],
          feelsLike: at(data.hourly.apparent_temperature, i),
          code: data.hourly.weather_code[i],
          rainChance: data.hourly.precipitation_probability[i],
          precipMm: at(data.hourly.precipitation, i),
          gustKph: at(data.hourly.wind_gusts_10m, i),
          isDay: data.hourly.is_day ? data.hourly.is_day[i] : 1 });
      }
    }
    var daily = data.daily.time.map(function (date, i) {
      return { date: date, code: data.daily.weather_code[i],
        max: data.daily.temperature_2m_max[i], min: data.daily.temperature_2m_min[i],
        feelsMax: at(data.daily.apparent_temperature_max, i),
        feelsMin: at(data.daily.apparent_temperature_min, i),
        rainChance: data.daily.precipitation_probability_max[i],
        precipSumMm: at(data.daily.precipitation_sum, i),
        windMaxKph: at(data.daily.wind_speed_10m_max, i),
        gustMaxKph: at(data.daily.wind_gusts_10m_max, i),
        daylightSec: at(data.daily.daylight_duration, i),
        sunrise: data.daily.sunrise[i], sunset: data.daily.sunset[i],
        uvMax: data.daily.uv_index_max ? data.daily.uv_index_max[i] : null };
    });
    // 15-minute precipitation (model data; interpolated to 15-min steps in
    // many regions — the UI labels it an estimate, never a street promise).
    var minutely = [];
    if (data.minutely_15 && data.minutely_15.time) {
      for (var j = 0; j < data.minutely_15.time.length; j++) {
        minutely.push({ time: data.minutely_15.time[j],
          precipMm: at(data.minutely_15.precipitation, j),
          code: at(data.minutely_15.weather_code, j) });
      }
    }
    var cur = data.current;
    return { city: place, timezone: data.timezone || place.timezone || '',
      fetchedAt: new Date().toISOString(),
      current: { time: cur.time, temp: cur.temperature_2m,
        feelsLike: cur.apparent_temperature,
        humidity: cur.relative_humidity_2m, isDay: cur.is_day,
        code: cur.weather_code, windKph: cur.wind_speed_10m,
        windDir: cur.wind_direction_10m, gustKph: cur.wind_gusts_10m != null ? cur.wind_gusts_10m : null,
        pressure: cur.surface_pressure,
        dewPoint: cur.dew_point_2m != null ? cur.dew_point_2m : null,
        visibilityM: cur.visibility != null ? cur.visibility : null,
        cloudCover: cur.cloud_cover != null ? cur.cloud_cover : null,
        precipMm: cur.precipitation != null ? cur.precipitation : null,
        precipChance: cur.precipitation_probability != null ? cur.precipitation_probability : null },
      hourly: hourly, daily: daily, minutely: minutely };
  }
  function compass(deg) {
    if (deg === null || deg === undefined || isNaN(deg) || !isFinite(deg)) return '—';
    var dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return dirs[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
  }
  function uvLabel(uv) {
    if (uv === null || uv === undefined || isNaN(uv) || !isFinite(uv) || uv < 0) return '—';
    if (uv < 3) return 'Low'; if (uv < 6) return 'Moderate';
    if (uv < 8) return 'High'; if (uv < 11) return 'Very high';
    return 'Extreme';
  }
  function advice(f) {
    var c = f.current, today = f.daily[0] || {}, tips = [];
    // Missing/non-finite readings must not trigger tips (null <= 0 is true,
    // so a null temperature used to read as "Freezing"); NaN compares false.
    var temp = (typeof c.temp === 'number' && isFinite(c.temp)) ? c.temp : NaN;
    var windKph = (typeof c.windKph === 'number' && isFinite(c.windKph)) ? c.windKph : NaN;
    if (c.code >= 95) tips.push('⛈️ Thunderstorm about — stay indoors if you can, avoid open fields and tall trees.');
    else if (isSnowy(c.code)) tips.push('❄️ Snow falling — warm layers, careful on icy roads and pavements.');
    else if (isRainy(c.code)) tips.push('☔ Rain is falling — carry an umbrella and expect slow traffic / flooded spots.');
    else if ((today.rainChance || 0) >= 60) tips.push('☔ High chance of rain today (' + today.rainChance + '%) — pack an umbrella.');
    else if ((today.rainChance || 0) >= 30) tips.push('🌦️ Some rain possible today (' + today.rainChance + '%) — an umbrella is a good idea.');
    if (temp >= 38) tips.push('🥵 Extreme heat — drink water often, rest in shade, avoid midday sun.');
    else if (temp >= 32) tips.push('☀️ Hot day — stay hydrated and use shade where you can.');
    if (temp <= 0) tips.push('🧊 Freezing — heavy coat, gloves and hat; watch for ice.');
    else if (temp <= 10) tips.push('🧥 Cold — a warm jacket will help.');
    else if (temp <= 18) tips.push('🧥 Cool — a light jacket will help.');
    if ((today.uvMax || 0) >= 8) tips.push('🧴 UV is ' + uvLabel(today.uvMax).toLowerCase() + ' today — sunscreen, cap and shade between 11am–3pm.');
    if (windKph >= 50) tips.push('💨 Dangerous wind (' + Math.round(windKph) + ' km/h) — secure loose items, be careful travelling.');
    else if (windKph >= 40) tips.push('💨 Strong wind (' + Math.round(windKph) + ' km/h) — secure loose items outdoors.');
    if (!tips.length) tips.push('✅ Fine weather — good day to be out and about.');
    return tips;
  }

  // ---- Alerts (opt-in notifications; same thresholds as Naija Weather v2) ----
  function buildAirUrl(place) {
    return 'https://air-quality-api.open-meteo.com/v1/air-quality?latitude=' + place.lat +
      '&longitude=' + place.lon +
      '&current=european_aqi,us_aqi,pm2_5,pm10,dust&timezone=auto';
  }
  // Modelled air quality (CAMS via Open-Meteo) — an estimate, not a sensor.
  function parseAir(data) {
    if (!data || !data.current) return null;
    var c = data.current, num = function (v) { return typeof v === 'number' ? v : null; };
    var air = { time: c.time || '', euAqi: num(c.european_aqi), usAqi: num(c.us_aqi),
      pm25: num(c.pm2_5), pm10: num(c.pm10), dust: num(c.dust) };
    return (air.euAqi === null && air.usAqi === null && air.pm25 === null) ? null : air;
  }
  function aqiLabelEU(v) {
    if (v === null || v === undefined || isNaN(v)) return '—';
    if (v <= 20) return 'Good'; if (v <= 40) return 'Fair';
    if (v <= 60) return 'Moderate'; if (v <= 80) return 'Poor';
    if (v <= 100) return 'Very poor'; return 'Extremely poor';
  }
  function aqiLabelUS(v) {
    if (v === null || v === undefined || isNaN(v)) return '—';
    if (v <= 50) return 'Good'; if (v <= 100) return 'Moderate';
    if (v <= 150) return 'Unhealthy for sensitive groups';
    if (v <= 200) return 'Unhealthy'; if (v <= 300) return 'Very unhealthy';
    return 'Hazardous';
  }
  function extremeAlerts(f, air) {
    var c = f.current, today = f.daily[0] || {}, out = [], where = f.city.name;
    if (c.code >= 95) out.push({ type: 'thunderstorm', title: '⛈️ Thunderstorm in ' + where, body: 'Thunderstorm now. Stay indoors if you can, avoid open fields and tall trees.' });
    else if (c.code === 65 || c.code === 66 || c.code === 67 || c.code === 82) out.push({ type: 'heavy-rain', title: '🌧️ Heavy rain in ' + where, body: 'Heavy rain now — expect flooding on low roads and slow traffic.' });
    if (c.code === 75) out.push({ type: 'heavy-snow', title: '❄️ Heavy snow in ' + where, body: 'Heavy snow now — avoid non-essential travel, watch for ice.' });
    if (c.temp >= 38 || (c.feelsLike || 0) >= 42) out.push({ type: 'heat', title: '🥵 Extreme heat in ' + where, body: Math.round(c.temp) + '°C (feels ' + Math.round(c.feelsLike) + '°C). Drink water often, rest in shade.' });
    if (c.temp <= -10) out.push({ type: 'cold', title: '🧊 Extreme cold in ' + where, body: Math.round(c.temp) + '°C — limit time outdoors, cover skin, watch for ice.' });
    if (c.humidity !== null && c.humidity >= 92 && c.temp >= 30) out.push({ type: 'humidity', title: '💦 Very humid in ' + where, body: 'Humidity ' + Math.round(c.humidity) + '% at ' + Math.round(c.temp) + '°C — take it easy outdoors, stay hydrated.' });
    if (c.windKph >= 50) out.push({ type: 'wind', title: '💨 Dangerous wind in ' + where, body: Math.round(c.windKph) + ' km/h wind — secure loose items, be careful on the road.' });
    if ((today.uvMax || 0) >= 11) out.push({ type: 'uv', title: '☀️ Extreme UV in ' + where, body: 'UV index ' + today.uvMax.toFixed(1) + ' today — sunscreen, cap and shade 11am–3pm.' });
    if (air && air.dust !== null && air.dust !== undefined && air.dust >= 150) out.push({ type: 'dust', title: '🌫️ Heavy dust in ' + where, body: 'Dust level ' + Math.round(air.dust) + ' µg/m³ — mask up, protect eyes, drive slowly.' });
    else if (air && air.pm10 !== null && air.pm10 !== undefined && air.pm10 >= 250) out.push({ type: 'dust', title: '🌫️ Poor air in ' + where, body: 'PM10 ' + Math.round(air.pm10) + ' µg/m³ — limit long outdoor exercise.' });
    return out;
  }
  function morningSummary(f) {
    var c = f.current, today = f.daily[0] || {}, d = describe(today.code, 1);
    var prep = advice(f).slice(0, 2).join(' ');
    return { title: '🌅 Good morning, ' + f.city.name + '!',
      body: d.icon + ' ' + d.label + ' today, ' + fmtTemp(today.min, 'C') + '–' + fmtTemp(today.max, 'C') +
        ', rain chance ' + (today.rainChance == null ? '—' : today.rainChance + '%') +
        '. Sunrise ' + (today.sunrise ? today.sunrise.slice(11, 16) : '—') +
        (f.timezone ? ' (' + f.timezone + ')' : '') + '. ' + prep };
  }
// 🌙 Good-night summary: overnight outlook + interactive preparation tips.
  // Cold -> cover up / heater; hot night -> AC or fan; rain/storm/dust/
  // humidity/wind -> practical home tips. Sent ~21:00 local (opt-in).
  function nightSummary(f, air) {
    var c = f.current || {}, today = f.daily[0] || {}, tomorrow = f.daily[1] || today;
    var night = (f.hourly || []).filter(function (h) {
      var hr = +String(h.time).slice(11, 13); return hr >= 21 || hr < 6;
    }).slice(0, 12);
    var temps = night.map(function (h) { return h.temp; })
      .filter(function (v) { return v !== null && v !== undefined && !isNaN(v); });
    var low = temps.length ? Math.min.apply(null, temps) : tomorrow.min;
    var chances = night.map(function (h) { return h.rainChance; })
      .filter(function (v) { return v !== null && v !== undefined && !isNaN(v); });
    var rain = chances.length ? Math.max.apply(null, chances) : tomorrow.rainChance;
    var codes = night.map(function (h) { return h.code; });
    var storm = codes.some(function (x) { return x >= 95; }) || c.code >= 95 || tomorrow.code >= 95;
    var snowy = codes.some(function (x) { return (x >= 71 && x <= 77) || x === 85 || x === 86; });
    var rainy = codes.some(isRainy) || isRainy(tomorrow.code || 0);
    var tips = [];
    if (storm) tips.push('⛈️ Thunderstorm tonight — stay indoors, unplug sensitive electronics, keep away from windows.');
    if (snowy || (low !== null && low !== undefined && low <= 5))
      tips.push('🥶 Very cold night (' + fmtTemp(low, 'C') + ') — cover up properly with warm clothing and a thick blanket, and use a heater if you have one. Keep windows shut against the cold.');
    else if (low !== null && low !== undefined && low <= 12)
      tips.push('🧥 Cold night (' + fmtTemp(low, 'C') + ') — cover up properly, warm clothing and blanket; a heater will help if you have one.');
    else if (low !== null && low !== undefined && low <= 18)
      tips.push('🧣 Cool night (' + fmtTemp(low, 'C') + ') — a blanket and light jacket for early morning will keep you comfortable.');
    if ((low !== null && low !== undefined && low >= 27) || c.temp >= 32)
      tips.push('🥵 Hot night ahead — switch on the AC or a fan to cool off, wear light clothing and keep drinking water before bed.');
    if (!storm && (rainy || (rain || 0) >= 60))
      tips.push('🌧️ Rain tonight (' + (rain == null ? '—' : rain + '%') + ' chance) — close windows, bring in or secure items outside, and keep an umbrella ready for the morning.');
    else if (!storm && (rain || 0) >= 30)
      tips.push('🌦️ Some rain possible overnight (' + rain + '%) — close windows just in case and keep an umbrella handy for morning.');
    if (air && ((air.dust != null && air.dust >= 150) || (air.pm10 != null && air.pm10 >= 250)))
      tips.push('🌫️ Dusty air tonight — keep windows closed, and mask up if you must go out early tomorrow.');
    if (c.humidity !== null && c.humidity !== undefined && c.humidity >= 85 && (c.temp >= 27 || (low || 0) >= 24))
      tips.push('💦 Humid night (' + Math.round(c.humidity) + '%) — a fan or AC on dry mode will help you sleep; light bedding is best.');
    if (c.windKph >= 40)
      tips.push('💨 Strong wind tonight (' + Math.round(c.windKph) + ' km/h) — secure loose items outside and shut windows firmly.');
    if (!tips.length)
      tips.push('😴 A calm, comfortable night ahead — open a window for fresh air if you like, and rest well.');
    return {
      title: '🌙 Good night, ' + f.city.name + '!',
      body: 'Overnight low ' + fmtTemp(low, 'C') + ', tomorrow up to ' + fmtTemp(tomorrow.max, 'C') +
        ', rain chance ' + (rain == null ? '—' : rain + '%') + '. ' +
        tips.slice(0, 3).join(' ') + ' Sleep well! 🌙'
    };
  }
  function nearestPlace(lat, lon) {
    var best = null, bestKm = Infinity;
    allCities().forEach(function (p) {
      if (typeof p.lat !== 'number' || typeof p.lon !== 'number') return;
      var d = haversineKm(lat, lon, p.lat, p.lon);
      if (d < bestKm) { bestKm = d; best = p; }
    });
    return best ? { place: best, distanceKm: bestKm } : null;
  }
  function haversineKm(lat1, lon1, lat2, lon2) {
    // Missing GPS coords must not silently become 0,0 (Gulf of Guinea):
    // nearestPlace(null, null) used to return a plausible wrong place.
    var ok = function (v, max) { return typeof v === 'number' && isFinite(v) && Math.abs(v) <= max; };
    if (!ok(lat1, 90) || !ok(lat2, 90) || !ok(lon1, 180) || !ok(lon2, 180)) return NaN;
    var R = 6371, p = Math.PI / 180;
    var a = Math.sin((lat2 - lat1) * p / 2) * Math.sin((lat2 - lat1) * p / 2) +
      Math.cos(lat1 * p) * Math.cos(lat2 * p) *
      Math.sin((lon2 - lon1) * p / 2) * Math.sin((lon2 - lon1) * p / 2);
    return 2 * R * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a))));
  }
  function quakeAlert(feature, place) {
    var pr = feature.properties || {}, g = (feature.geometry || {}).coordinates || [];
    if (pr.mag === null || pr.mag === undefined || g.length < 2) return null;
    var dist = haversineKm(place.lat, place.lon, g[1], g[0]);
    if (dist > 1000 && pr.mag < 7) return null;
    return { type: 'earthquake', id: feature.id || pr.code || pr.place,
      title: '🌍 Earthquake M' + pr.mag.toFixed(1) + ' — ' + pr.place,
      body: Math.round(dist) + ' km from ' + place.name + '. Source: USGS. Follow local safety guidance.' };
  }
  function gdacsAlert(ev, place) {
    if (ev.type !== 'TC' && ev.type !== 'VO') return null;
    var dist = (ev.lat === null || ev.lat === undefined) ? null
      : haversineKm(place.lat, place.lon, ev.lat, ev.lon);
    var major = ev.alertLevel === 'Orange' || ev.alertLevel === 'Red';
    if (!major && (dist === null || dist > 1500)) return null;
    var icon = ev.type === 'TC' ? '🌀' : '🌋';
    var kind = ev.type === 'TC' ? 'Tropical storm / hurricane / typhoon' : 'Volcano';
    return { type: ev.type === 'TC' ? 'storm' : 'volcano', id: ev.id || ev.title,
      title: icon + ' ' + kind + ' alert — ' + (ev.country || ''),
      body: ev.title + (dist === null ? '' : ' (' + Math.round(dist) + ' km from ' + place.name + ')') +
        '. Source: GDACS. Follow local safety guidance.' };
  }

  // ---- Live server sync policy (shared by full app + widget) ----
  // Open-Meteo is re-fetched on open/focus/restore/location change and
  // every 10 minutes while running. Cache is only a labelled fallback.
  var SYNC_INTERVAL_MS = 10 * 60 * 1000;
  var STALE_AFTER_MS = 15 * 60 * 1000;
  var MIN_SYNC_GAP_MS = 60 * 1000;
  function syncAgeMs(f, nowMs) {
    var t = f && f.fetchedAt ? Date.parse(f.fetchedAt) : NaN;
    return isNaN(t) ? null : Math.max(0, (nowMs || Date.now()) - t);
  }
  function syncState(f, opts) {
    opts = opts || {};
    var age = syncAgeMs(f, opts.nowMs);
    var stale = !!opts.failed || age === null || age > STALE_AFTER_MS;
    var fetched = f && f.fetchedAt ? String(f.fetchedAt) : '';
    var clock = fetched.length >= 16 ? fetched.slice(11, 16) : '';
    var label;
    if (opts.syncing) label = 'Syncing with server…';
    else if (stale) label = 'Stale saved data' + (clock ? ' · saved ' + clock : ' · save time unknown');
    else label = 'Synced' + (clock ? ' ' + clock : '') + ' · auto-sync every 10 min';
    return { fetchedAt: fetched, ageMs: age, stale: stale,
      syncing: !!opts.syncing, failed: !!opts.failed, label: label };
  }
  function shouldSync(lastSuccessMs, nowMs, reason) {
    nowMs = nowMs || Date.now();
    if (!lastSuccessMs) return true;
    var age = nowMs - lastSuccessMs;
    if (reason === 'manual' || reason === 'location' || reason === 'open' ||
        reason === 'online' || reason === 'retry') return true;
    if (reason === 'periodic') return age >= SYNC_INTERVAL_MS;
    // focus/show/tray-restore/widget: refresh promptly, but do not hammer
    // the API when the user alt-tabs repeatedly.
    return age >= MIN_SYNC_GAP_MS;
  }
  function syncBackoffMs(failures, retryAfterSec) {
    var steps = [60, 120, 300, 600];
    var base = steps[Math.min(Math.max((failures || 1) - 1, 0), steps.length - 1)] * 1000;
    var asked = Number(retryAfterSec) > 0 ? Number(retryAfterSec) * 1000 : 0;
    return Math.min(Math.max(base, asked), 30 * 60 * 1000);
  }

  // Compact summary for home-screen / desktop widgets.
  function widgetSummary(f, unit, meta) {
    if (!f || !f.current || !f.city) return { place: 'OCHAGWU World Weather', temp: '--', condition: 'Tap to open', hilo: '', icon: '\u{1F326}\uFE0F' };
    var c = f.current, d = describe(c.code, c.isDay), today = (f.daily || [])[0] || {};
    return { place: placeLabel(f.city), temp: fmtTemp(c.temp, unit), icon: d.icon,
      condition: d.label + ' \u00B7 feels ' + fmtTemp(c.feelsLike, unit),
      hilo: 'H ' + fmtTemp(today.max, unit) + '  L ' + fmtTemp(today.min, unit) +
        (today.rainChance == null ? '' : '  Rain ' + today.rainChance + '%'),
      hours: (f.hourly || []).slice(0, 5).map(function (h, i) {
        var hd = describe(h.code, h.isDay);
        return { t: i === 0 ? 'Now' : String(h.time || '').slice(11, 16), icon: hd.icon,
          temp: fmtTemp(h.temp, unit), rain: h.rainChance == null ? '—' : h.rainChance + '%' };
      }),
      updated: c.time || '', fetchedAt: f.fetchedAt || '',
      stale: !!(meta && meta.stale), syncing: !!(meta && meta.syncing),
      syncLabel: meta && meta.label ? meta.label : syncState(f).label };
  }
  // Responsive mode for phones, split-screen halves, foldables, tablets, desktop.
  function layoutMode(width, height) {
    var w = Number(width) || 0, h = Number(height) || 0;
    if (w > 0 && w <= 340) return 'mini';        // floating / PiP / narrow split half
    if (w <= 600) return 'phone';
    if (w <= 900) return h > w ? 'tablet-portrait' : 'foldable'; // unfolded flip/fold, small tablet
    if (w <= 1280) return 'tablet';
    return 'desktop';
  }

  // ---- Second source: MET Norway Locationforecast 2.0 compact ----
  // Free, no API key, CC BY 4.0. Terms: identifying User-Agent (set natively
  // in the Android WebView; browsers send their own), coordinates rounded to
  // at most 4 decimals, cache and do not poll before expiry, credit
  // "Data from MET Norway". Never use the Yr name/logo.
  var MET_USER_AGENT = 'OCHAGWUWorldWeather/1.5 (+https://github.com/OCHAGWU-001/ochagwu-world-weather)';
  function buildMetUrl(place) {
    var r4 = function (v) { return Math.round(v * 10000) / 10000; };
    return 'https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=' +
      r4(place.lat) + '&lon=' + r4(place.lon);
  }
  // Pick the timeseries entry nearest to now (entries are hourly, UTC).
  function parseMet(data, nowMs) {
    var props = data && data.properties;
    var series = props && props.timeseries;
    if (!series || !series.length) throw new Error('MET Norway: no forecast data');
    var now = typeof nowMs === 'number' ? nowMs : Date.now();
    var best = null, bestGap = Infinity;
    series.forEach(function (entry) {
      var t = Date.parse(entry.time);
      if (isNaN(t)) return;
      var gap = Math.abs(t - now);
      if (gap < bestGap) { bestGap = gap; best = entry; }
    });
    var details = best && best.data && best.data.instant && best.data.instant.details;
    if (!details || typeof details.air_temperature !== 'number') {
      throw new Error('MET Norway: no temperature in response');
    }
    var next1 = best.data.next_1_hours || {};
    return { source: 'MET Norway', temp: details.air_temperature,
      humidity: typeof details.relative_humidity === 'number' ? details.relative_humidity : null,
      windMs: typeof details.wind_speed === 'number' ? details.wind_speed : null,
      windDir: typeof details.wind_from_direction === 'number' ? details.wind_from_direction : null,
      pressure: typeof details.air_pressure_at_sea_level === 'number' ? details.air_pressure_at_sea_level : null,
      symbol: (next1.summary && next1.summary.symbol_code) || '',
      precipNextHourMm: next1.details && typeof next1.details.precipitation_amount === 'number'
        ? next1.details.precipitation_amount : null,
      validTime: best.time,
      updatedAt: (props.meta && props.meta.updated_at) || '' };
  }
  // Compare the two sources honestly: both temps, signed difference
  // (second minus first) and the average. Missing side -> nulls, no faking.
  function compareSources(firstTempC, secondTempC) {
    var ok = function (v) { return typeof v === 'number' && !isNaN(v); };
    if (!ok(firstTempC) || !ok(secondTempC)) {
      return { first: ok(firstTempC) ? firstTempC : null,
        second: ok(secondTempC) ? secondTempC : null, diff: null, average: null };
    }
    return { first: firstTempC, second: secondTempC,
      diff: secondTempC - firstTempC, average: (firstTempC + secondTempC) / 2 };
  }

  // ---- Moon phase (calculated, labelled as such in the UI) ----
  function moonPhase(date) {
    var synodic = 29.530588853;
    var knownNew = Date.UTC(2000, 0, 6, 18, 14); // new moon 6 Jan 2000
    var d = date instanceof Date ? date : (date == null ? new Date() : new Date(date));
    if (isNaN(d.getTime())) d = new Date(); // never return NaN age/illumination
    var days = (d.getTime() - knownNew) / 86400000;
    var age = ((days % synodic) + synodic) % synodic;
    var illum = (1 - Math.cos(2 * Math.PI * age / synodic)) / 2;
    var names = [[1.84566, 'New moon', '🌑'], [5.53699, 'Waxing crescent', '🌒'],
      [9.22831, 'First quarter', '🌓'], [12.91963, 'Waxing gibbous', '🌔'],
      [16.61096, 'Full moon', '🌕'], [20.30228, 'Waning gibbous', '🌖'],
      [23.99361, 'Last quarter', '🌗'], [27.68493, 'Waning crescent', '🌘'],
      [29.53059, 'New moon', '🌑']];
    var pick = names[names.length - 1];
    for (var i = 0; i < names.length; i++) { if (age < names[i][0]) { pick = names[i]; break; } }
    return { ageDays: age, illumination: illum, name: pick[1], icon: pick[2] };
  }

  // ---- Next-4-hours rain outlook from 15-minute precipitation ----
  function rainOutlook(minutely, nowIso) {
    var entries = (minutely || []).filter(function (m) { return !nowIso || m.time >= nowIso; })
      .slice(0, 16);
    if (!entries.length) return null;
    var total = 0, firstWet = -1, peak = 0;
    entries.forEach(function (m, i) {
      var v = typeof m.precipMm === 'number' ? m.precipMm : 0;
      total += v; if (v > peak) peak = v;
      if (firstWet === -1 && v >= 0.1) firstWet = i;
    });
    var text;
    if (firstWet === -1) text = 'No rain expected in the next 4 hours.';
    else if (firstWet === 0) text = 'Rain likely now / within 15 minutes.';
    else text = 'Rain possible from about ' + entries[firstWet].time.slice(11, 16) + '.';
    return { entries: entries, totalMm: total, peakMm: peak,
      firstWetIndex: firstWet, text: text };
  }

  // ---- Hourly temperature graph geometry (original SVG sparkline) ----
  function hourlyGraphPoints(hourly, width, height, pad) {
    var temps = (hourly || []).map(function (h) { return h.temp; })
      .filter(function (v) { return typeof v === 'number' && !isNaN(v); });
    if (temps.length < 2) return null;
    var min = Math.min.apply(null, temps), max = Math.max.apply(null, temps);
    var span = Math.max(max - min, 1);
    var stepX = (width - pad * 2) / (temps.length - 1);
    var pts = temps.map(function (v, i) {
      var x = pad + i * stepX;
      var y = pad + (1 - (v - min) / span) * (height - pad * 2);
      return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, temp: v };
    });
    return { points: pts, min: min, max: max,
      polyline: pts.map(function (p) { return p.x + ',' + p.y; }).join(' ') };
  }

  function visibilityLabel(m) {
    if (m === null || m === undefined || isNaN(m) || !isFinite(m) || m < 0) return '—';
    if (m >= 20000) return 'Excellent'; if (m >= 10000) return 'Good';
    if (m >= 4000) return 'Moderate'; if (m >= 1000) return 'Poor';
    return 'Very poor';
  }
  function dewPointLabel(dewC) {
    if (dewC === null || dewC === undefined || isNaN(dewC)) return '';
    if (dewC < 10) return 'dry air'; if (dewC < 16) return 'comfortable';
    if (dewC < 20) return 'slightly humid'; if (dewC < 24) return 'humid';
    return 'very humid / muggy';
  }

  // ---- Favourite places (saved on device) ----
  function favouriteKey(p) {
    return (p.name || '') + '|' + Number(p.lat).toFixed(3) + ',' + Number(p.lon).toFixed(3);
  }
  function isFavourite(list, place) {
    if (!place) return false;
    var k = favouriteKey(place);
    return (list || []).some(function (p) { return favouriteKey(p) === k; });
  }
  function toggleFavourite(list, place, max) {
    if (!place || !place.name) return (list || []).slice();
    var out = (list || []).slice();
    if (isFavourite(out, place)) {
      return out.filter(function (p) { return favouriteKey(p) !== favouriteKey(place); });
    }
    out.unshift(place);
    return out.slice(0, max || 12);
  }

  // ---- Christmas seasonal theme (Dec 1-27, auto-off Dec 28) ----
  // Pure + date-injected for tests. Uses the device's local calendar date:
  // active 1 Dec through 27 Dec inclusive (Christmas Day + 2 days), off from
  // 28 Dec (3 days after Christmas) and at every other time of year, every
  // year. Decoration only -- never touches forecast data, alerts or settings.
  function christmasTheme(date) {
    var d = date instanceof Date ? date : new Date(date);
    if (isNaN(d.getTime())) return { active: false, phase: 'off', daysToChristmas: null, message: '' };
    var day = d.getDate();
    if (d.getMonth() !== 11 || day > 27) {
      return { active: false, phase: 'off', daysToChristmas: null, message: '' };
    }
    var days = 25 - day, phase, message;
    if (day < 24) {
      phase = 'countdown';
      message = '🎄 ' + days + ' days to Christmas — season\'s greetings from Isaac Ochagwu Ijachi!';
    } else if (day === 24) {
      phase = 'christmas-eve';
      message = '🎄 Christmas Eve — 1 day to Christmas! Season\'s greetings!';
    } else if (day === 25) {
      phase = 'christmas-day';
      message = '🎄 Merry Christmas! Wishing you joy, peace and good weather today.';
    } else if (day === 26) {
      phase = 'boxing-day';
      message = '🎁 Happy Boxing Day! Season\'s greetings to you and your family.';
    } else {
      phase = 'season';
      message = '🎄 Season\'s greetings! Enjoy the festive season.';
    }
    return { active: true, phase: phase, daysToChristmas: days, message: message };
  }

  var api = { describe: describe, isRainy: isRainy, isSnowy: isSnowy, toUnit: toUnit,
    fmtTemp: fmtTemp, fmtTemp1: fmtTemp1, fmtDiff: fmtDiff, fmtDaylight: fmtDaylight,
    buildUrl: buildUrl, parseForecast: parseForecast, compass: compass,
    buildMetUrl: buildMetUrl, parseMet: parseMet, compareSources: compareSources,
    MET_USER_AGENT: MET_USER_AGENT, parseAir: parseAir,
    aqiLabelEU: aqiLabelEU, aqiLabelUS: aqiLabelUS, moonPhase: moonPhase,
    rainOutlook: rainOutlook, hourlyGraphPoints: hourlyGraphPoints,
    visibilityLabel: visibilityLabel, dewPointLabel: dewPointLabel,
    favouriteKey: favouriteKey, isFavourite: isFavourite, toggleFavourite: toggleFavourite,
    uvLabel: uvLabel, advice: advice, placesData: placesData, countries: countries,
    citiesOf: citiesOf, allCities: allCities, searchBundled: searchBundled,
    placeLabel: placeLabel, buildGeocodeUrl: buildGeocodeUrl, parseGeocode: parseGeocode,
    flagEmoji: flagEmoji, buildAirUrl: buildAirUrl, extremeAlerts: extremeAlerts,
    morningSummary: morningSummary, nightSummary: nightSummary, haversineKm: haversineKm, nearestPlace: nearestPlace, quakeAlert: quakeAlert,
    gdacsAlert: gdacsAlert, widgetSummary: widgetSummary, syncState: syncState,
    shouldSync: shouldSync, syncBackoffMs: syncBackoffMs, SYNC_INTERVAL_MS: SYNC_INTERVAL_MS,
    STALE_AFTER_MS: STALE_AFTER_MS, layoutMode: layoutMode, christmasTheme: christmasTheme };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.WeatherCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
